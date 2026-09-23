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
  ArrowUpDown,
} from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { exportReportToPDF, exportReportToExcel } from "@/lib/report-exporter"

interface POItem {
  status: string
  company_code: string
  branch_code: string
  doc_code: string
  order_no: number
  seq: number
  order_date: string
  ship_date: string
  vendor_code: string
  vendor_name: string
  item_code: string
  item_name: string
  frame_no: string
  order_qty: number
  unit_name: string
  unit_price: number
  total_amount: number
  warehouse: string
  dept_code: string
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

export default function PUR110CPage() {
  const router = useRouter()
  const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

  // Filter Parameters from AS/400 DSPF (PUR110S)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [transactionDate, setTransactionDate] = useState("")
  const [poType, setPoType] = useState("3") // 1=Car, 2=Other, 3=Both
  const [reportLang, setReportLang] = useState("1") // 1=Thai, 2=English, 3=Both
  const [sortBy, setSortBy] = useState("1") // 1=Order No, 2=Date
  const [searchQuery, setSearchQuery] = useState("")

  // Data & State
  const [items, setItems] = useState<POItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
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
      if (transactionDate.trim()) q.set("date", transactionDate.trim())
      q.set("order_type", poType)
      q.set("sort_by", sortBy)
      if (searchQuery.trim()) q.set("search", searchQuery.trim())
      q.set("limit", "500")

      const res = await fetch(`${API_BASE}/api/purchasing/pur110c?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotalCount(data.total || 0)
        setTotalAmount(data.total_amount || 0)
      }
    } catch (err) {
      console.error("Failed to fetch PUR110C data:", err)
    } finally {
      setLoading(false)
    }
  }, [API_BASE, companyCode, branchCode, transactionDate, poType, sortBy, searchQuery])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Filter & Sort
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items
    const q = searchQuery.toLowerCase()
    return items.filter(
      (it) =>
        String(it.order_no).toLowerCase().includes(q) ||
        it.vendor_code.toLowerCase().includes(q) ||
        it.vendor_name.toLowerCase().includes(q) ||
        it.item_code.toLowerCase().includes(q) ||
        it.item_name.toLowerCase().includes(q) ||
        it.frame_no.toLowerCase().includes(q)
    )
  }, [items, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  // Reset to page 1 on search change
  const handleSearchChange = (val: string) => {
    setSearchQuery(val)
    setPage(1)
  }

  // Keyboard Shortcuts (F1=Print, F5=Refresh, F3=Exit)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1" || (e.key === "Enter" && e.ctrlKey)) {
        e.preventDefault()
        handleExportPDF()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/purchasing")
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData])

  // Export handlers
  const handleExportPDF = () => {
    exportReportToPDF({
      reportCode: "PUR110C",
      reportTitle: "รายงาน ตรวจสอบใบสั่งซื้อวัตถุดิบประจำวัน (Listing Daily Purchase Order)",
      params: {
        "บริษัท": companyCode,
        "สาขา": branchCode || "ทั้งหมด",
        "วันที่": transactionDate || "ทั้งหมด",
        "ประเภท": poType === "1" ? "รถยนต์" : poType === "2" ? "อื่นๆ" : "ทั้งหมด",
      },
      headers: [
        "สถานะ",
        "เลขที่ใบสั่งซื้อ",
        "ลำดับ",
        "วันที่สั่งซื้อ",
        "รหัสผู้ขาย",
        "ชื่อผู้จำหน่าย/เจ้าหนี้",
        "รหัสสินค้า",
        "ชื่อสินค้า/วัตถุดิบ",
        "จำนวน",
        "ราคา/หน่วย",
        "ยอดเงินรวม",
      ],
      rows: filteredItems.map((it) => [
        it.status,
        String(it.order_no),
        String(it.seq),
        it.order_date,
        it.vendor_code,
        it.vendor_name,
        it.item_code,
        it.item_name,
        it.order_qty.toLocaleString(),
        it.unit_price.toLocaleString("en-US", { minimumFractionDigits: 2 }),
        it.total_amount.toLocaleString("en-US", { minimumFractionDigits: 2 }),
      ]),
      summary: {
        "จำนวนรายการทั้งสิ้น": `${filteredItems.length} รายการ`,
        "ยอดเงินรวมทั้งสิ้น": `฿${totalAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
      },
    })
  }

  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "PUR110C",
      reportTitle: "รายงาน ตรวจสอบใบสั่งซื้อวัตถุดิบประจำวัน",
      params: {
        "บริษัท": companyCode,
        "สาขา": branchCode || "ทั้งหมด",
        "วันที่": transactionDate || "ทั้งหมด",
      },
      headers: [
        "สถานะ",
        "ประเภทเอกสาร",
        "เลขที่ใบสั่งซื้อ",
        "ลำดับ",
        "วันที่สั่งซื้อ",
        "วันที่ส่ง",
        "รหัสผู้ขาย",
        "ชื่อผู้จำหน่าย/เจ้าหนี้",
        "รหัสสินค้า",
        "ชื่อสินค้า/วัตถุดิบ",
        "เลขคัสซี",
        "จำนวน",
        "หน่วย",
        "ราคาต่อหน่วย",
        "ยอดเงินรวม",
      ],
      rows: filteredItems.map((it) => [
        it.status,
        it.doc_code,
        it.order_no,
        it.seq,
        it.order_date,
        it.ship_date,
        it.vendor_code,
        it.vendor_name,
        it.item_code,
        it.item_name,
        it.frame_no,
        it.order_qty,
        it.unit_name,
        it.unit_price,
        it.total_amount,
      ]),
      summary: {
        "จำนวนรายการทั้งสิ้น": `${filteredItems.length} รายการ`,
        "ยอดเงินรวมทั้งสิ้น": totalAmount.toLocaleString("en-US", { minimumFractionDigits: 2 }),
      },
    })
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-slate-50 dark:bg-slate-950 font-sans text-slate-800 dark:text-slate-100 pb-20">
      {/* ─────────────────────────────────────────────────────────────
          1. Header Section: Sleek & Compact
          ───────────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-2.5 shadow-xs mb-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wide">
              ระบบจัดซื้อและรับสินค้า &gt; รายงานตรวจสอบประจำวัน &gt; PUR110C
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>รายงาน ตรวจสอบใบสั่งซื้อวัตถุดิบประจำวัน</span>
              <Badge variant="outline" className="text-[10px] font-mono py-0 h-5 border-blue-200 text-blue-700 bg-blue-50 dark:bg-blue-950/50 dark:text-blue-300">
                PUR110
              </Badge>
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchData}
              disabled={loading}
              className="h-7 px-2.5 text-xs border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`w-3 h-3 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              รีเฟรช (F5)
            </Button>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          2. Parameters & Summary Strip (AS/400 PUR110S)
          ───────────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2 shadow-xs mb-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Input Parameters */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">บริษัท:</span>
              <Input
                value={companyCode}
                onChange={(e) => setCompanyCode(e.target.value)}
                maxLength={2}
                className="h-7 w-12 text-center font-mono text-xs bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">สาขา:</span>
              <Input
                value={branchCode}
                onChange={(e) => setBranchCode(e.target.value)}
                maxLength={2}
                className="h-7 w-12 text-center font-mono text-xs bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">วันที่สั่งซื้อ:</span>
              <div className="w-28">
                <AS400DatePicker
                  value={transactionDate}
                  onChange={(val) => {
                    setTransactionDate(val)
                    setPage(1)
                  }}
                  className="h-7 text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">ประเภท:</span>
              <select
                value={poType}
                onChange={(e) => {
                  setPoType(e.target.value)
                  setPage(1)
                }}
                className="h-7 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 rounded px-2"
              >
                <option value="3">3 - ทั้งหมด</option>
                <option value="1">1 - รถยนต์</option>
                <option value="2">2 - อะไหล่/อื่นๆ</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">เรียงตาม:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="h-7 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 rounded px-2"
              >
                <option value="1">เลขที่ใบสั่งซื้อ</option>
                <option value="2">วันที่สั่งซื้อ</option>
              </select>
            </div>

            <Button
              size="sm"
              onClick={fetchData}
              className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Search className="w-3 h-3 mr-1" />
              ค้นหา
            </Button>
          </div>

          {/* Right: Summary Figures */}
          <div className="flex items-center gap-3">
            <span className="text-slate-600 dark:text-slate-400">
              จำนวน: <strong className="text-slate-900 dark:text-white font-mono">{filteredItems.length}</strong> รายการ
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="text-slate-600 dark:text-slate-400">
              ยอดเงินรวม: <strong className="text-red-700 dark:text-red-400 font-mono text-sm">฿{totalAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          3. Quick Search Bar
          ───────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-3 mb-2 px-1">
        <div className="relative w-72">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-slate-400" />
          <Input
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="ค้นหาเลขที่, รหัสผู้ขาย, สินค้า..."
            className="h-7 pl-8 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
          />
        </div>
        <div className="text-xs text-slate-500">
          แสดงหน้า {page} จาก {totalPages} (10 รายการต่อหน้า)
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          4. Data Table (Rule 12: 10 rows per page, bounded container)
          ───────────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs overflow-hidden flex flex-col">
        <div className="overflow-x-auto min-h-[360px]">
          <Table className="w-full text-xs">
            <TableHeader className="bg-slate-100 dark:bg-slate-800/80 sticky top-0 border-b border-slate-200 dark:border-slate-700">
              <TableRow className="h-8 hover:bg-transparent">
                <TableHead className="w-10 text-center py-1">สถานะ</TableHead>
                <TableHead className="text-center w-24 py-1">เลขที่ใบสั่งซื้อ</TableHead>
                <TableHead className="text-center w-12 py-1">ลำดับ</TableHead>
                <TableHead className="text-center w-24 py-1">วันที่สั่งซื้อ</TableHead>
                <TableHead className="w-24 py-1">รหัสผู้ขาย</TableHead>
                <TableHead className="min-w-[180px] py-1">ชื่อผู้จำหน่าย/เจ้าหนี้</TableHead>
                <TableHead className="w-24 py-1">รหัสสินค้า</TableHead>
                <TableHead className="min-w-[180px] py-1">ชื่อสินค้า/วัตถุดิบ</TableHead>
                <TableHead className="w-28 py-1">เลขคัสซี</TableHead>
                <TableHead className="text-right w-16 py-1">จำนวน</TableHead>
                <TableHead className="text-center w-16 py-1">หน่วย</TableHead>
                <TableHead className="text-right w-24 py-1">ราคา/หน่วย</TableHead>
                <TableHead className="text-right w-28 py-1">ยอดเงินรวม</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-40 text-center text-slate-500">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
                      <span>กำลังโหลดข้อมูลจาก Schema iszdta...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-40 text-center text-slate-500">
                    ไม่พบข้อมูลใบสั่งซื้อตามเงื่อนไขที่ระบุ
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((item, idx) => {
                  const globalIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedIdx === globalIdx

                  return (
                    <TableRow
                      key={`${item.doc_code}-${item.order_no}-${item.seq}`}
                      onClick={() => setSelectedIdx(globalIdx)}
                      className={`h-9 cursor-pointer transition-colors border-b border-slate-100 dark:border-slate-800 ${
                        isSelected
                          ? "bg-blue-50/80 dark:bg-blue-950/40 text-blue-950 dark:text-blue-200 font-medium"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      }`}
                    >
                      <TableCell className="text-center py-1.5">
                        <Badge
                          variant="outline"
                          className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[10px] px-1 py-0"
                        >
                          {item.status || "A"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1.5">
                        {item.order_no}
                      </TableCell>
                      <TableCell className="text-center font-mono py-1.5">{item.seq}</TableCell>
                      <TableCell className="text-center font-mono py-1.5">{item.order_date}</TableCell>
                      <TableCell className="font-mono py-1.5">{item.vendor_code}</TableCell>
                      <TableCell className="py-1.5 truncate max-w-[200px]" title={item.vendor_name}>
                        {item.vendor_name}
                      </TableCell>
                      <TableCell className="font-mono font-medium py-1.5">{item.item_code}</TableCell>
                      <TableCell className="py-1.5 truncate max-w-[200px]" title={item.item_name}>
                        {item.item_name}
                      </TableCell>
                      <TableCell className="font-mono text-slate-600 dark:text-slate-400 py-1.5">
                        {item.frame_no || "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono py-1.5">
                        {item.order_qty.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-center py-1.5 text-slate-500">{item.unit_name}</TableCell>
                      <TableCell className="text-right font-mono py-1.5">
                        {item.unit_price.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-red-700 dark:text-red-400 py-1.5">
                        ฿{item.total_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination Bar (Rule 12: 10 rows per page) */}
        <div className="flex items-center justify-between px-4 py-2 bg-slate-50 dark:bg-slate-850 border-t border-slate-200 dark:border-slate-800 text-xs">
          <div className="text-slate-600 dark:text-slate-400">
            แสดง {filteredItems.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง{" "}
            {Math.min(page * PAGE_SIZE, filteredItems.length)} จาก {filteredItems.length} รายการ
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="h-7 px-2 text-xs border-slate-300 dark:border-slate-700"
            >
              <ChevronLeft className="w-3.5 h-3.5 mr-0.5" />
              ก่อนหน้า
            </Button>
            <span className="font-mono px-2 py-0.5 font-medium">
              หน้า {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="h-7 px-2 text-xs border-slate-300 dark:border-slate-700"
            >
              ถัดไป
              <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          5. Sticky Bottom Footer (Rule 10: Exit F3 far right)
          ───────────────────────────────────────────────────────────── */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-t border-slate-200 dark:border-slate-800 py-2.5 px-6 shadow-md flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={handleExportPDF}
            className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs h-8"
          >
            <Printer className="w-3.5 h-3.5 mr-1.5" />
            พิมพ์ / บันทึก PDF (F1)
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs h-8"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
            ส่งออก Excel (.csv)
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            disabled={loading}
            className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs h-8"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            รีเฟรช (F5)
          </Button>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => router.push("/purchasing")}
          className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-semibold h-8"
        >
          ออก (F3)
        </Button>
      </div>
    </div>
  )
}
