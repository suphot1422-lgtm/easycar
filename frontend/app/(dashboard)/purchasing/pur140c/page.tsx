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
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { exportReportToPDF, exportReportToExcel } from "@/lib/report-exporter"

interface ReceiptItem {
  status: string
  company_code: string
  branch_code: string
  doc_code: string
  receipt_no: number
  seq: number
  receipt_date: string
  vendor_code: string
  vendor_name: string
  warehouse: string
  item_code: string
  item_name: string
  quantity: number
  unit_name: string
  unit_price: number
  total_amount: number
}

const PAGE_SIZE = 10

export default function PUR140CPage() {
  const router = useRouter()
  const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

  // Filter Parameters from AS/400 DSPF (PUR140S)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [fromVendor, setFromVendor] = useState("")
  const [toVendor, setToVendor] = useState("")
  const [fromWh, setFromWh] = useState("")
  const [toWh, setToWh] = useState("")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [docCode, setDocCode] = useState("")
  const [sortBy, setSortBy] = useState("1") // 1=Warehouse, 2=Vendor, 3=Summary
  const [searchQuery, setSearchQuery] = useState("")

  // Data & State
  const [items, setItems] = useState<ReceiptItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(0)

  // Fetch report data
  const fetchData = useCallback(async () => {
    try {
      setLoading(true)
      const q = new URLSearchParams()
      if (companyCode.trim()) q.set("company_code", companyCode.trim())
      if (branchCode.trim()) q.set("branch_code", branchCode.trim())
      if (fromVendor.trim()) q.set("from_vendor", fromVendor.trim())
      if (toVendor.trim()) q.set("to_vendor", toVendor.trim())
      if (fromWh.trim()) q.set("from_wh", fromWh.trim())
      if (toWh.trim()) q.set("to_wh", toWh.trim())
      if (fromDate.trim()) q.set("from_date", fromDate.trim())
      if (toDate.trim()) q.set("to_date", toDate.trim())
      if (docCode.trim()) q.set("doc_code", docCode.trim())
      q.set("sort_by", sortBy)
      if (searchQuery.trim()) q.set("search", searchQuery.trim())
      q.set("limit", "500")

      const res = await fetch(`${API_BASE}/api/purchasing/pur140c?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotalCount(data.total || 0)
        setTotalAmount(data.total_amount || 0)
      }
    } catch (err) {
      console.error("Failed to fetch PUR140C data:", err)
    } finally {
      setLoading(false)
    }
  }, [
    API_BASE,
    companyCode,
    branchCode,
    fromVendor,
    toVendor,
    fromWh,
    toWh,
    fromDate,
    toDate,
    docCode,
    sortBy,
    searchQuery,
  ])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Filter & Search
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items
    const q = searchQuery.toLowerCase()
    return items.filter(
      (it) =>
        String(it.receipt_no).toLowerCase().includes(q) ||
        it.doc_code.toLowerCase().includes(q) ||
        it.vendor_code.toLowerCase().includes(q) ||
        it.vendor_name.toLowerCase().includes(q) ||
        it.warehouse.toLowerCase().includes(q) ||
        it.item_code.toLowerCase().includes(q) ||
        it.item_name.toLowerCase().includes(q)
    )
  }, [items, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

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
      reportCode: "PUR140C",
      reportTitle: "รายงาน ตรวจสอบใบรับสินค้าประจำวัน (Listing Daily Receipt Transaction)",
      params: {
        "บริษัท": companyCode,
        "สาขา": branchCode || "ทั้งหมด",
        "ช่วงวันที่": `${fromDate || "-"} ถึง ${toDate || "-"}`,
        "ประเภทเอกสาร": docCode || "ทั้งหมด",
        "เรียงตาม": sortBy === "1" ? "คลังสินค้า" : sortBy === "2" ? "ผู้ขาย" : "สรุปยอด",
      },
      headers: [
        "สถานะ",
        "รหัสเอกสาร",
        "เลขที่ใบรับ",
        "ลำดับ",
        "วันที่รับ",
        "รหัสผู้ขาย",
        "ชื่อผู้จำหน่าย/เจ้าหนี้",
        "คลัง",
        "รหัสสินค้า",
        "ชื่อสินค้า/วัตถุดิบ",
        "จำนวน",
        "ราคา/หน่วย",
        "ยอดเงินรวม",
      ],
      rows: filteredItems.map((it) => [
        it.status,
        it.doc_code,
        String(it.receipt_no),
        String(it.seq),
        it.receipt_date,
        it.vendor_code,
        it.vendor_name,
        it.warehouse,
        it.item_code,
        it.item_name,
        it.quantity.toLocaleString(),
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
      reportCode: "PUR140C",
      reportTitle: "รายงาน ตรวจสอบใบรับสินค้าประจำวัน",
      params: {
        "บริษัท": companyCode,
        "สาขา": branchCode || "ทั้งหมด",
        "ช่วงวันที่": `${fromDate || "-"} ถึง ${toDate || "-"}`,
      },
      headers: [
        "สถานะ",
        "รหัสเอกสาร",
        "เลขที่ใบรับสินค้า",
        "ลำดับ",
        "วันที่รับ",
        "รหัสผู้ขาย",
        "ชื่อผู้จำหน่าย/เจ้าหนี้",
        "คลังสินค้า",
        "รหัสสินค้า",
        "ชื่อสินค้า/วัตถุดิบ",
        "จำนวน",
        "หน่วย",
        "ราคา/หน่วย",
        "ยอดเงินรวม",
      ],
      rows: filteredItems.map((it) => [
        it.status,
        it.doc_code,
        it.receipt_no,
        it.seq,
        it.receipt_date,
        it.vendor_code,
        it.vendor_name,
        it.warehouse,
        it.item_code,
        it.item_name,
        it.quantity,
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
          1. Header Section
          ───────────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-2.5 shadow-xs mb-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wide">
              ระบบจัดซื้อและรับสินค้า &gt; รายงานตรวจสอบประจำวัน &gt; PUR140C
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>รายงาน ตรวจสอบใบรับสินค้าประจำวัน</span>
              <Badge variant="outline" className="text-[10px] font-mono py-0 h-5 border-blue-200 text-blue-700 bg-blue-50 dark:bg-blue-950/50 dark:text-blue-300">
                PUR140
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
          2. Parameters & Summary Strip (AS/400 PUR140S)
          ───────────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2 shadow-xs mb-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Input Parameters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <span className="text-slate-500 font-medium">บริษัท:</span>
              <Input
                value={companyCode}
                onChange={(e) => setCompanyCode(e.target.value)}
                maxLength={2}
                className="h-7 w-12 text-center font-mono text-xs bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
              />
            </div>

            <div className="flex items-center gap-1">
              <span className="text-slate-500 font-medium">สาขา:</span>
              <Input
                value={branchCode}
                onChange={(e) => setBranchCode(e.target.value)}
                maxLength={2}
                className="h-7 w-12 text-center font-mono text-xs bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
              />
            </div>

            <div className="flex items-center gap-1">
              <span className="text-slate-500 font-medium">ผู้ขาย:</span>
              <Input
                value={fromVendor}
                onChange={(e) => setFromVendor(e.target.value)}
                placeholder="จาก"
                maxLength={5}
                className="h-7 w-16 text-center font-mono text-xs bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
              />
              <span className="text-slate-400">-</span>
              <Input
                value={toVendor}
                onChange={(e) => setToVendor(e.target.value)}
                placeholder="ถึง"
                maxLength={5}
                className="h-7 w-16 text-center font-mono text-xs bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
              />
            </div>

            <div className="flex items-center gap-1">
              <span className="text-slate-500 font-medium">คลัง:</span>
              <Input
                value={fromWh}
                onChange={(e) => setFromWh(e.target.value)}
                placeholder="จาก"
                maxLength={3}
                className="h-7 w-14 text-center font-mono text-xs bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
              />
              <span className="text-slate-400">-</span>
              <Input
                value={toWh}
                onChange={(e) => setToWh(e.target.value)}
                placeholder="ถึง"
                maxLength={3}
                className="h-7 w-14 text-center font-mono text-xs bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
              />
            </div>

            <div className="flex items-center gap-1">
              <span className="text-slate-500 font-medium">วันที่:</span>
              <div className="w-26">
                <AS400DatePicker
                  value={fromDate}
                  onChange={(val) => {
                    setFromDate(val)
                    setPage(1)
                  }}
                  className="h-7 text-xs font-mono"
                />
              </div>
              <span className="text-slate-400">-</span>
              <div className="w-26">
                <AS400DatePicker
                  value={toDate}
                  onChange={(val) => {
                    setToDate(val)
                    setPage(1)
                  }}
                  className="h-7 text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex items-center gap-1">
              <span className="text-slate-500 font-medium">รหัสเอกสาร:</span>
              <Input
                value={docCode}
                onChange={(e) => setDocCode(e.target.value)}
                maxLength={3}
                placeholder="ทั้งหมด"
                className="h-7 w-16 text-center font-mono text-xs bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
              />
            </div>

            <div className="flex items-center gap-1">
              <span className="text-slate-500 font-medium">จัดเรียง:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="h-7 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 rounded px-2"
              >
                <option value="1">1 - ตามคลัง</option>
                <option value="2">2 - ตามผู้ขาย</option>
                <option value="3">3 - สรุปยอด</option>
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
            placeholder="ค้นหาเลขที่, ผู้ขาย, คลัง, สินค้า..."
            className="h-7 pl-8 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
          />
        </div>
        <div className="text-xs text-slate-500">
          แสดงหน้า {page} จาก {totalPages} (10 รายการต่อหน้า)
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          4. Data Table (Rule 12: 10 rows per page)
          ───────────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs overflow-hidden flex flex-col">
        <div className="overflow-x-auto min-h-[360px]">
          <Table className="w-full text-xs">
            <TableHeader className="bg-slate-100 dark:bg-slate-800/80 sticky top-0 border-b border-slate-200 dark:border-slate-700">
              <TableRow className="h-8 hover:bg-transparent">
                <TableHead className="w-10 text-center py-1">สถานะ</TableHead>
                <TableHead className="text-center w-20 py-1">รหัสเอกสาร</TableHead>
                <TableHead className="text-center w-24 py-1">เลขที่ใบรับสินค้า</TableHead>
                <TableHead className="text-center w-12 py-1">ลำดับ</TableHead>
                <TableHead className="text-center w-24 py-1">วันที่รับสินค้า</TableHead>
                <TableHead className="w-24 py-1">รหัสผู้ขาย</TableHead>
                <TableHead className="min-w-[180px] py-1">ชื่อผู้จำหน่าย/เจ้าหนี้</TableHead>
                <TableHead className="text-center w-20 py-1">คลัง</TableHead>
                <TableHead className="w-24 py-1">รหัสสินค้า</TableHead>
                <TableHead className="min-w-[180px] py-1">ชื่อสินค้า/วัตถุดิบ</TableHead>
                <TableHead className="text-right w-16 py-1">จำนวน</TableHead>
                <TableHead className="text-center w-16 py-1">หน่วย</TableHead>
                <TableHead className="text-right w-24 py-1">ราคา/หน่วย</TableHead>
                <TableHead className="text-right w-28 py-1">ยอดเงินรวม</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={14} className="h-40 text-center text-slate-500">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
                      <span>กำลังโหลดข้อมูลจาก Schema iszdta...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={14} className="h-40 text-center text-slate-500">
                    ไม่พบข้อมูลใบรับสินค้าตามเงื่อนไขที่ระบุ
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((item, idx) => {
                  const globalIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedIdx === globalIdx

                  return (
                    <TableRow
                      key={`${item.doc_code}-${item.receipt_no}-${item.seq}`}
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
                      <TableCell className="text-center font-mono py-1.5">{item.doc_code}</TableCell>
                      <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1.5">
                        {item.receipt_no}
                      </TableCell>
                      <TableCell className="text-center font-mono py-1.5">{item.seq}</TableCell>
                      <TableCell className="text-center font-mono py-1.5">{item.receipt_date}</TableCell>
                      <TableCell className="font-mono py-1.5">{item.vendor_code}</TableCell>
                      <TableCell className="py-1.5 truncate max-w-[200px]" title={item.vendor_name}>
                        {item.vendor_name}
                      </TableCell>
                      <TableCell className="text-center font-mono font-medium py-1.5">{item.warehouse}</TableCell>
                      <TableCell className="font-mono font-medium py-1.5">{item.item_code}</TableCell>
                      <TableCell className="py-1.5 truncate max-w-[200px]" title={item.item_name}>
                        {item.item_name}
                      </TableCell>
                      <TableCell className="text-right font-mono py-1.5">
                        {item.quantity.toLocaleString()}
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

        {/* Pagination Bar */}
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
          5. Sticky Bottom Footer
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
