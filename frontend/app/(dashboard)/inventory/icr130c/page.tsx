"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Building2,
  Calendar,
  Layers,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

const PAGE_SIZE = 12

interface DailyMovementItem {
  status: string | null
  company_code: string
  branch_code: string
  doc_date: number
  doc_date_formatted: string
  mov_type: string
  mov_name: string
  doc_code: string
  doc_no: number
  seq_no: number
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  frame_no: string
  engine_no: string
  from_whs: string
  from_wh_name: string
  to_whs: string
  to_wh_name: string
  qty: number
  qty2: number
  unit: string
  cost: number
  total_amount: number
  description: string
}

const WAREHOUSE_OPTIONS = [
  { code: "ALL", name: "คลังทั้งหมด (All Warehouses)" },
  { code: "W00", name: "W00 — สำนักงานใหญ่ ระยอง" },
  { code: "EXP", name: "EXP — ค่าใช้จ่าย" },
  { code: "SVC", name: "SVC — ฝ่ายศูนย์บริการ" },
  { code: "CEN", name: "CEN — ส่วนกลาง" },
  { code: "SLS", name: "SLS — แผนกขาย" },
  { code: "GD1", name: "GD1 — โกดัง 1 (บจก.ยานสยามขนส่ง)" },
  { code: "GD2", name: "GD2 — โกดัง 2" },
]

const DOC_TYPE_OPTIONS = [
  { code: "ALL", name: "เอกสารทั้งหมด (All Documents)" },
  { code: "221", name: "221 — ใบโอนย้ายคลังสินค้า (Transfer W/h : Issue)" },
  { code: "220", name: "220 — ใบรับโอนย้ายคลังสินค้า (Transfer W/h : Rec.)" },
  { code: "115", name: "115 — ใบโอนย้ายคลังสินค้า (Warehouse Transfer)" },
  { code: "611", name: "611 — ใบรับสินค้าทั่วไป (Stock Receiving)" },
  { code: "000", name: "000 — ยอดยกมาต้นงวด (Opening Balance)" },
]

export default function ICR130CPage() {
  const router = useRouter()

  // AS/400 Parameter States (ICR13001 DSPF)
  const [companyCode] = useState("99")
  const [branchCode] = useState("00")
  const [docDate, setDocDate] = useState("10/01/26") // default recent date with movements
  const [fromWhFilter, setFromWhFilter] = useState("ALL")
  const [docCodeFilter, setDocCodeFilter] = useState("ALL")
  const [sortBy, setSortBy] = useState("1") // 1: By Warehouse, 2: By Document No
  const [searchQuery, setSearchQuery] = useState("")

  // Table & Pagination States
  const [items, setItems] = useState<DailyMovementItem[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // Print Modal State
  const [printModalOpen, setPrintModalOpen] = useState(false)

  // Fetch Daily Movements from Backend
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/inv/icr130", window.location.origin)
      url.searchParams.set("company_code", companyCode)
      if (branchCode) url.searchParams.set("branch_code", branchCode)

      // Convert DD/MM/YY to AS/400 YYMMDD
      if (docDate && docDate.trim()) {
        const parts = docDate.trim().split("/")
        if (parts.length === 3) {
          const d = parts[0].padStart(2, "0")
          const m = parts[1].padStart(2, "0")
          const y = parts[2].slice(-2)
          url.searchParams.set("doc_date", `${y}${m}${d}`)
        }
      }

      if (fromWhFilter !== "ALL") {
        url.searchParams.set("from_wh", fromWhFilter)
      }
      if (docCodeFilter !== "ALL") {
        url.searchParams.set("doc_code", docCodeFilter)
      }
      url.searchParams.set("sort_by", sortBy)
      if (searchQuery.trim()) {
        url.searchParams.set("search", searchQuery.trim())
      }
      url.searchParams.set("limit", "500")

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch daily movements")
      const data = await res.json()
      setItems(data.items || [])
      setSelectedRowIndex(null)
    } catch (err) {
      console.error(err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, docDate, fromWhFilter, docCodeFilter, sortBy, searchQuery])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Filtered Items (Client-side fast search)
  const filteredItems = useMemo(() => {
    let result = [...items]
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        (i) =>
          i.item_code?.toLowerCase().includes(q) ||
          i.item_name?.toLowerCase().includes(q) ||
          i.frame_no?.toLowerCase().includes(q) ||
          i.engine_no?.toLowerCase().includes(q) ||
          i.doc_no?.toString().includes(q) ||
          i.doc_code?.toLowerCase().includes(q) ||
          i.description?.toLowerCase().includes(q)
      )
    }
    return result
  }, [items, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const currentPageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages)
    }
  }, [page, totalPages])

  const totalQty = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.qty || 0), 0)
  }, [filteredItems])

  const totalAmount = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.total_amount || 0), 0)
  }, [filteredItems])

  // Isolated Hidden Iframe Printing (Rule 23)
  const printViaIsolatedIframe = (elementId: string, title: string) => {
    const printArea = document.getElementById(elementId)
    if (!printArea) {
      alert("ไม่พบส่วนที่ต้องการพิมพ์")
      return
    }

    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.left = "-9999px"
    iframe.style.top = "-9999px"
    iframe.style.width = "1123px"
    iframe.style.height = "794px"
    iframe.style.border = "0"
    document.body.appendChild(iframe)

    const doc = iframe.contentWindow?.document
    if (!doc) return

    doc.open()
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${title}</title>
          <style>
            @page {
              size: A4 landscape;
              margin: 8mm 10mm;
            }
            * {
              box-sizing: border-box;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            }
            body {
              margin: 0;
              padding: 0;
              background: #fff;
              color: #000;
              font-size: 10px;
            }
            #print-report-area {
              width: 100% !important;
              min-height: 185mm !important;
              padding: 0 !important;
              border: none !important;
              box-shadow: none !important;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
            }
            table {
              width: 100%;
              border-collapse: collapse;
            }
            th, td {
              border: 1px solid #475569;
              padding: 3px 5px;
            }
            th {
              background-color: #f1f5f9 !important;
              font-weight: bold;
              text-align: center;
            }
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            .text-left { text-align: left; }
            .font-mono { font-family: monospace, Courier, monospace; }
            .font-bold { font-weight: bold; }
            .border-b { border-bottom: 1px solid #475569; }
            .border-t-2 { border-top: 2px solid #0f172a; }
            .border-b-2 { border-bottom: 2px solid #0f172a; }
            .signatures { margin-top: 20px; page-break-inside: avoid; }
            .truncate { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
          </style>
        </head>
        <body>
          ${printArea.innerHTML}
        </body>
      </html>
    `)
    doc.close()

    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe)
        }
      }, 1500)
    }, 400)
  }

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (printModalOpen) {
          setPrintModalOpen(false)
        } else {
          router.push("/inventory")
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F6") {
        e.preventDefault()
        handleExportExcel()
      } else if (e.key === "F9") {
        e.preventDefault()
        setPrintModalOpen(true)
      } else if (e.key === "Enter" && !printModalOpen) {
        fetchData()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData, printModalOpen])

  // Export Excel
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "ICR130C",
      reportTitle: "รายงานตรวจสอบการเคลื่อนไหวประจำวันระบบสินค้า (Daily Movements Audit)",
      params: {
        "บริษัท": `${companyCode} — บ.ระยองอีซูซุเซลส์ จก.`,
        "สาขา": `${branchCode} — สำนักงานใหญ่`,
        "ประจำวันที่": docDate || "ทั้งหมด",
        "คลัง": fromWhFilter,
        "รหัสเอกสาร": docCodeFilter,
        "เรียงลำดับ": sortBy === "1" ? "ตามคลังสินค้า" : "ตามเลขที่เอกสาร",
      },
      headers: [
        "ลำดับ",
        "วันที่เอกสาร",
        "รหัสเอกสาร",
        "เลขที่เอกสาร",
        "ประเภทเคลื่อนไหว",
        "รหัสสินค้า",
        "ชื่อสินค้า",
        "สี",
        "เลขคัสซี / แชสซี",
        "เลขเครื่องยนต์",
        "คลังต้นทาง",
        "คลังปลายทาง",
        "จำนวน",
        "หน่วย",
        "ต้นทุน/หน่วย",
        "มูลค่ารวม (บาท)",
        "หมายเหตุ",
      ],
      rows: filteredItems.map((r, idx) => [
        idx + 1,
        r.doc_date_formatted,
        r.doc_code,
        r.doc_no,
        `${r.mov_type} (${r.mov_name})`,
        r.item_code,
        r.item_name || "-",
        r.color_name || r.color_code || "-",
        r.frame_no || "-",
        r.engine_no || "-",
        `${r.from_whs} (${r.from_wh_name})`,
        r.to_whs ? `${r.to_whs} (${r.to_wh_name})` : "-",
        r.qty,
        r.unit,
        r.cost,
        r.total_amount,
        r.description || "-",
      ]),
      summary: {
        "จำนวนรายการ": `${filteredItems.length} รายการ`,
        "รวมจำนวนเคลื่อนไหว": `${totalQty} หน่วย`,
        "มูลค่ารวมทั้งสิ้น": totalAmount,
      },
    })
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-slate-50/50 overflow-hidden select-none">
      {/* ──────────────────────────────────────────────────────────── */}
      {/* 1. AS/400 Parameter Header Bar (ICR13001 DSPF)                */}
      {/* ──────────────────────────────────────────────────────────── */}
      <div className="flex-none p-2.5 bg-white border-b border-slate-200 shadow-sm z-10 space-y-2">
        {/* Title Bar & Quick Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              ICR130C
            </span>
            <span className="text-sm font-bold text-slate-800">
              รายงานตรวจสอบการเคลื่อนไหวประจำวันระบบสินค้า (Listing Daily Stock Movement)
            </span>
            <span className="text-[11px] text-slate-500 font-mono hidden md:inline">
              [AS/400: BIKIM2 ⨝ ICR130PT]
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => setPrintModalOpen(true)}
              className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm"
              title="ดูตัวอย่างรายงานและสั่งพิมพ์ A4 (F9)"
            >
              <Printer className="h-3.5 w-3.5 mr-1.5" />
              พิมพ์รายงาน (F9)
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              className="h-7 px-2.5 text-xs text-slate-700 border-slate-300 hover:bg-slate-50"
              title="ส่งออกรายงานเป็นไฟล์ Excel (F6)"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
              ส่งออก Excel (F6)
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={fetchData}
              className="h-7 px-2.5 text-xs text-slate-600 border-slate-200 hover:bg-slate-50"
              title="รีเฟรชข้อมูล (F5)"
            >
              <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
              รีเฟรช (F5)
            </Button>
          </div>
        </div>

        {/* 2-Row Filter Bar matching DSPF ICR13001 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2 pt-1 border-t border-slate-100 text-xs items-center">
          {/* Company (CMP#) - Locked Red */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium whitespace-nowrap">บริษัท:</span>
            <div className="flex-1 font-bold text-red-700 dark:text-red-400 bg-slate-50 border border-slate-200 rounded px-2 py-1 text-xs truncate">
              99 — บ.ระยองอีซูซุเซลส์ จก.
            </div>
          </div>

          {/* Branch (BRN#) */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium whitespace-nowrap">สาขา:</span>
            <div className="flex-1 font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded px-2 py-1 text-xs truncate">
              00 — สำนักงานใหญ่
            </div>
          </div>

          {/* Date Picker (IDT# - DMY) */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium whitespace-nowrap">วันที่:</span>
            <div className="flex-1">
              <AS400DatePicker
                value={docDate}
                onChange={(val) => {
                  setDocDate(val)
                  setPage(1)
                }}
                className="h-7 text-xs bg-slate-50 border-slate-200 font-mono font-bold"
              />
            </div>
          </div>

          {/* Warehouse (FWH#) */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium whitespace-nowrap">คลัง:</span>
            <Select
              value={fromWhFilter}
              onValueChange={(val) => {
                setFromWhFilter(val)
                setPage(1)
              }}
            >
              <SelectTrigger className="h-7 text-xs bg-slate-50 border-slate-200">
                <SelectValue placeholder="คลังสินค้า" />
              </SelectTrigger>
              <SelectContent className="max-h-72 !bg-white dark:!bg-slate-900 border border-slate-300 shadow-2xl z-[9999]">
                {WAREHOUSE_OPTIONS.map((w) => (
                  <SelectItem key={w.code} value={w.code} className="text-xs">
                    {w.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Document Code (DOC#) */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium whitespace-nowrap">รหัสเอกสาร:</span>
            <Select
              value={docCodeFilter}
              onValueChange={(val) => {
                setDocCodeFilter(val)
                setPage(1)
              }}
            >
              <SelectTrigger className="h-7 text-xs bg-slate-50 border-slate-200">
                <SelectValue placeholder="ประเภทเอกสาร" />
              </SelectTrigger>
              <SelectContent className="max-h-72 !bg-white dark:!bg-slate-900 border border-slate-300 shadow-2xl z-[9999]">
                {DOC_TYPE_OPTIONS.map((dt) => (
                  <SelectItem key={dt.code} value={dt.code} className="text-xs">
                    {dt.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Sort By (SORT) */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium whitespace-nowrap">จัดเรียง:</span>
            <Select
              value={sortBy}
              onValueChange={(val) => {
                setSortBy(val)
                setPage(1)
              }}
            >
              <SelectTrigger className="h-7 text-xs bg-slate-50 border-slate-200">
                <SelectValue placeholder="การจัดเรียง" />
              </SelectTrigger>
              <SelectContent className="max-h-72 !bg-white dark:!bg-slate-900 border border-slate-300 shadow-2xl z-[9999]">
                <SelectItem value="1" className="text-xs">1 — ตามคลังสินค้า (By Warehouse)</SelectItem>
                <SelectItem value="2" className="text-xs">2 — ตามเลขที่เอกสาร (By Doc No.)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Search Bar Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-2 flex-1 max-w-md">
            <div className="relative w-full">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setPage(1)
                }}
                placeholder="ค้นหารหัสสินค้า, ชื่อสินค้า, แชสซี, เลขที่เอกสาร, หมายเหตุ..."
                className="h-7 pl-8 text-xs bg-slate-50 border-slate-200 w-full"
              />
            </div>
            {searchQuery && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSearchQuery("")}
                className="h-7 px-2 text-[11px] text-slate-500"
              >
                ล้าง
              </Button>
            )}
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-500 font-medium">
            <span>
              💡 <strong>ทางลัด:</strong> กด <strong>Enter</strong> เพื่อค้นหา / <strong>F6</strong> ส่งออก Excel / <strong>F9</strong> พิมพ์รายงาน
            </span>
          </div>
        </div>
      </div>

      {/* ──────────────────────────────────────────────────────────── */}
      {/* 2. Main Subfile Table (Screen-Fit, Monospace, Sticky Header)  */}
      {/* ──────────────────────────────────────────────────────────── */}
      <div className="flex-1 p-2.5 overflow-hidden flex flex-col min-h-0">
        <div className="flex-1 bg-white rounded border border-slate-200 shadow-sm overflow-auto">
          <Table>
            <TableHeader className="bg-slate-100/90 text-slate-700 sticky top-0 z-10 text-[11px] select-none">
              <TableRow className="h-8">
                <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                <TableHead className="w-20 font-bold">วันที่</TableHead>
                <TableHead className="w-24 font-bold">รหัส/เลขที่</TableHead>
                <TableHead className="w-28 font-bold">การเคลื่อนไหว</TableHead>
                <TableHead className="w-32 font-bold">รหัสสินค้า</TableHead>
                <TableHead className="min-w-[160px] font-bold">ชื่อสินค้า</TableHead>
                <TableHead className="w-20 font-bold">สี</TableHead>
                <TableHead className="w-36 font-bold">เลขคัสซี / แชสซี</TableHead>
                <TableHead className="w-40 font-bold">คลัง (ต้นทาง ➔ ปลายทาง)</TableHead>
                <TableHead className="w-20 text-center font-bold">จำนวน</TableHead>
                <TableHead className="w-28 text-right font-bold">ต้นทุน/หน่วย</TableHead>
                <TableHead className="w-32 text-right font-bold">มูลค่ารวม (บาท)</TableHead>
                <TableHead className="min-w-[140px] font-bold">หมายเหตุ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-[12px] divide-y divide-slate-100">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-48 text-center text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-slate-400" />
                    กำลังดึงข้อมูลการเคลื่อนไหวสต็อกประจำวัน จาก AS/400 (BIKIM2)...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-48 text-center text-slate-400">
                    ไม่พบข้อมูลการเคลื่อนไหวประจำวันตามเงื่อนไขที่ระบุ
                  </TableCell>
                </TableRow>
              ) : (
                currentPageItems.map((r, idx) => {
                  const actualIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === actualIdx

                  return (
                    <TableRow
                      key={`row-${r.company_code}-${r.branch_code}-${r.doc_code}-${r.doc_no}-${r.seq_no}-${actualIdx}`}
                      onClick={() => setSelectedRowIndex(actualIdx)}
                      className={cn(
                        "h-8 py-1 px-2 cursor-pointer transition-colors select-none",
                        isSelected
                          ? "bg-blue-50/80 text-blue-900 border-l-2 border-l-blue-600 font-semibold"
                          : "hover:bg-slate-50 text-slate-700"
                      )}
                    >
                      {/* No. */}
                      <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                        {actualIdx + 1}
                      </TableCell>

                      {/* Date */}
                      <TableCell className="font-mono text-[11px] text-slate-700 py-1">
                        {r.doc_date_formatted}
                      </TableCell>

                      {/* Doc Code & No */}
                      <TableCell className="py-1 font-mono text-[11px]">
                        <span className="font-bold text-blue-700">{r.doc_code}</span>
                        <span className="text-slate-400 mx-1">/</span>
                        <span className="font-semibold text-slate-900">{r.doc_no}</span>
                      </TableCell>

                      {/* Movement Code & Name */}
                      <TableCell className="py-1 text-[11px] truncate max-w-[120px]" title={`${r.mov_type} — ${r.mov_name}`}>
                        <Badge variant="outline" className="px-1 py-0 text-[10px] font-mono mr-1">
                          {r.mov_type}
                        </Badge>
                        <span className="text-slate-700">{r.mov_name}</span>
                      </TableCell>

                      {/* Item Code */}
                      <TableCell className="py-1 font-mono text-[11px] font-bold text-slate-900">
                        {r.item_code}
                      </TableCell>

                      {/* Item Name */}
                      <TableCell className="py-1 text-[11px] text-slate-700 truncate max-w-[180px]" title={r.item_name}>
                        {r.item_name || "-"}
                      </TableCell>

                      {/* Color */}
                      <TableCell className="py-1 text-[11px] text-slate-600 truncate max-w-[80px]">
                        {r.color_name || r.color_code || "-"}
                      </TableCell>

                      {/* Frame / Chassis */}
                      <TableCell className="py-1 font-mono text-[11px] text-blue-700 font-bold truncate max-w-[150px]" title={r.frame_no}>
                        {r.frame_no || "-"}
                      </TableCell>

                      {/* Warehouses */}
                      <TableCell className="py-1 text-[11px] text-slate-700 truncate max-w-[160px]">
                        <span className="font-semibold text-slate-900">{r.from_whs}</span>
                        {r.to_whs && (
                          <>
                            <ArrowRight className="inline-block h-3 w-3 mx-1 text-slate-400" />
                            <span className="font-semibold text-blue-700">{r.to_whs}</span>
                          </>
                        )}
                      </TableCell>

                      {/* Qty */}
                      <TableCell className="text-center py-1 font-mono text-[11px] font-bold text-slate-900">
                        {r.qty} {r.unit}
                      </TableCell>

                      {/* Unit Cost */}
                      <TableCell className="text-right py-1 font-mono text-[11px] text-slate-700">
                        {formatCurrency(r.cost)}
                      </TableCell>

                      {/* Total Amount */}
                      <TableCell className="text-right py-1 font-mono text-[11px] font-bold text-slate-900">
                        {formatCurrency(r.total_amount)}
                      </TableCell>

                      {/* Description */}
                      <TableCell className="py-1 text-[11px] text-slate-500 truncate max-w-[140px]" title={r.description}>
                        {r.description || "-"}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* ──────────────────────────────────────────────────────────── */}
        {/* 3. Subfile Control Footer (Summary, Count, Pagination)       */}
        {/* ──────────────────────────────────────────────────────────── */}
        <div className="flex-none pt-2 flex flex-wrap items-center justify-between gap-3 text-xs select-none">
          {/* Summary Badges */}
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-slate-600 font-medium">
              เอกสารทั้งหมด: <strong className="font-mono text-slate-900">{filteredItems.length}</strong> รายการ
            </span>
            <span className="text-slate-300">|</span>
            <span className="text-slate-600 font-medium">
              รวมจำนวน: <strong className="font-mono text-blue-700">{totalQty.toLocaleString()}</strong> คัน/ชิ้น
            </span>
            <span className="text-slate-300">|</span>
            <span className="text-slate-600 font-medium">
              มูลค่ารวมทั้งสิ้น: <strong className="font-mono text-emerald-700 font-bold">{formatCurrency(totalAmount)}</strong> บาท
            </span>
          </div>

          {/* Pagination Controls */}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => {
                setPage((p) => Math.max(1, p - 1))
                setSelectedRowIndex(null)
              }}
              className="h-7 w-7 p-0 text-slate-600"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>

            <span className="font-mono text-xs text-slate-700 font-semibold px-2">
              หน้า {page} / {totalPages}
            </span>

            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => {
                setPage((p) => Math.min(totalPages, p + 1))
                setSelectedRowIndex(null)
              }}
              className="h-7 w-7 p-0 text-slate-600"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>

            <Button
              variant="default"
              size="sm"
              onClick={() => router.push("/inventory")}
              className="h-7 px-3 text-xs bg-slate-800 hover:bg-slate-900 text-white font-medium ml-2"
              title="ออกจากโปรแกรม กลับสู่เมนูสินค้าคงคลัง (F3)"
            >
              <LogOut className="h-3.5 w-3.5 mr-1" />
              ออก (F3)
            </Button>
          </div>
        </div>
      </div>

      {/* ──────────────────────────────────────────────────────────── */}
      {/* 4. A4 Landscape Print Preview Modal (ICR130PT)              */}
      {/* ──────────────────────────────────────────────────────────── */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto !bg-white dark:!bg-slate-900 border border-slate-300 shadow-2xl">
          <DialogHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-200">
            <DialogTitle className="text-sm font-bold text-slate-800">
              ตัวอย่างรายงานตรวจสอบการเคลื่อนไหวประจำวันระบบสินค้า (ICR130PT - A4 Landscape)
            </DialogTitle>
            <Button
              size="sm"
              onClick={() => printViaIsolatedIframe("print-report-area", "รายงานการเคลื่อนไหวประจำวันระบบสินค้า_ICR130")}
              className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm mr-6"
            >
              <Printer className="h-3.5 w-3.5 mr-1.5" />
              พิมพ์ออกเครื่องพิมพ์ (Print)
            </Button>
          </DialogHeader>

          {/* Printable Report Content */}
          <div id="print-report-area" className="p-4 bg-white text-black font-sans text-xs">
            {/* Report Header matching ICR130PT */}
            <div className="flex justify-between items-start pb-2 border-b border-slate-800 mb-2">
              <div>
                <div className="text-[11px] font-mono text-slate-600">INVENT - ICR130</div>
                <div className="text-sm font-bold text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด</div>
                <div className="text-xs font-semibold text-slate-700">รายงาน ตรวจสอบการเคลื่อนไหวประจำวันระบบสินค้า (Listing Daily Stock Movement)</div>
              </div>
              <div className="text-right text-[11px] font-mono space-y-0.5">
                <div>วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}</div>
                <div>เวลา: {new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })}</div>
                <div>สาขา: 00 สำนักงานใหญ่</div>
                <div>ประจำวันที่: {docDate || "ทั้งหมด"}</div>
              </div>
            </div>

            {/* Filter Summary */}
            <div className="flex justify-between items-center text-[10px] text-slate-600 pb-2 mb-2 border-b border-slate-300">
              <div>คลัง: {fromWhFilter} | รหัสเอกสาร: {docCodeFilter} | การจัดเรียง: {sortBy === "1" ? "ตามคลังสินค้า" : "ตามเลขที่เอกสาร"}</div>
              <div>จำนวนรวม: {filteredItems.length} รายการ</div>
            </div>

            {/* Report Table */}
            <table className="w-full border-collapse text-[10px] mb-4">
              <thead>
                <tr className="bg-slate-100 border-y border-slate-800 text-slate-900 font-bold">
                  <th className="p-1 text-center w-8">ลำดับ</th>
                  <th className="p-1 text-center w-16">วันที่</th>
                  <th className="p-1 text-left w-20">รหัส/เลขที่</th>
                  <th className="p-1 text-left w-24">การเคลื่อนไหว</th>
                  <th className="p-1 text-left w-28">รหัสสินค้า</th>
                  <th className="p-1 text-left">ชื่อสินค้า</th>
                  <th className="p-1 text-left w-28">คัสซี / แชสซี</th>
                  <th className="p-1 text-center w-24">คลัง (ต้น ➔ ปลาย)</th>
                  <th className="p-1 text-center w-14">จำนวน</th>
                  <th className="p-1 text-right w-20">ต้นทุน/หน่วย</th>
                  <th className="p-1 text-right w-24">มูลค่ารวม</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredItems.map((r, idx) => (
                  <tr key={`print-row-${idx}`} className="hover:bg-slate-50">
                    <td className="p-1 text-center font-mono">{idx + 1}</td>
                    <td className="p-1 text-center font-mono">{r.doc_date_formatted}</td>
                    <td className="p-1 font-mono font-semibold">{r.doc_code}/{r.doc_no}</td>
                    <td className="p-1 truncate">{r.mov_type} {r.mov_name}</td>
                    <td className="p-1 font-mono font-bold">{r.item_code}</td>
                    <td className="p-1 truncate max-w-[180px]">{r.item_name}</td>
                    <td className="p-1 font-mono">{r.frame_no || "-"}</td>
                    <td className="p-1 text-center font-semibold">{r.from_whs} {r.to_whs ? `➔ ${r.to_whs}` : ""}</td>
                    <td className="p-1 text-center font-mono font-bold">{r.qty} {r.unit}</td>
                    <td className="p-1 text-right font-mono">{formatCurrency(r.cost)}</td>
                    <td className="p-1 text-right font-mono font-bold">{formatCurrency(r.total_amount)}</td>
                  </tr>
                ))}
                {/* Total Row */}
                <tr className="border-t-2 border-b-2 border-slate-900 bg-slate-100 font-bold text-[11px]">
                  <td colSpan={8} className="p-1.5 text-right">รวมทั้งสิ้น:</td>
                  <td className="p-1.5 text-center font-mono">{totalQty} คัน/ชิ้น</td>
                  <td className="p-1.5 text-right font-mono">-</td>
                  <td className="p-1.5 text-right font-mono text-emerald-800">{formatCurrency(totalAmount)}</td>
                </tr>
              </tbody>
            </table>

            {/* Signatures */}
            <div className="signatures grid grid-cols-3 gap-6 pt-6 text-center text-[10px] text-slate-700">
              <div className="space-y-8">
                <div>ลงชื่อ................................................... ผู้จัดทำ</div>
                <div>( ................................................... )</div>
              </div>
              <div className="space-y-8">
                <div>ลงชื่อ................................................... ผู้ตรวจสอบ</div>
                <div>( ................................................... )</div>
              </div>
              <div className="space-y-8">
                <div>ลงชื่อ................................................... ผู้มีอำนาจลงนาม</div>
                <div>( ................................................... )</div>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
