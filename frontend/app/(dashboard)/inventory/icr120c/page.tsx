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
  CheckCircle2,
  AlertTriangle,
  Scale,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const PAGE_SIZE = 12

interface ReconciliationItem {
  company_code: string
  item_code: string
  item_name: string
  warehouse: string
  warehouse_name: string
  master_qty: number
  master_cost: number
  movement_qty: number
  movement_cost: number
  diff_qty: number
  diff_cost: number
  audit_status: "BALANCED" | "VARIANCE"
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

export default function ICR120CPage() {
  const router = useRouter()

  // AS/400 Parameter States (ICR12001 DSPF)
  const [companyCode] = useState("99")
  const [branchCode] = useState("00")
  const [checkType, setCheckType] = useState("1") // 1: IM1/IM2, 2: IM3/IM4, 3: IM1/IM3, 4: IM2/IM4, ALL
  const [warehouseFilter, setWarehouseFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL") // ALL, VARIANCE, BALANCED
  const [searchQuery, setSearchQuery] = useState("")

  // Table & Pagination States
  const [items, setItems] = useState<ReconciliationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // Print Modal State
  const [printModalOpen, setPrintModalOpen] = useState(false)

  // Fetch Reconciliation Audit from Backend
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/inv/icr120", window.location.origin)
      url.searchParams.set("company_code", companyCode)
      if (branchCode) url.searchParams.set("branch_code", branchCode)
      url.searchParams.set("check_type", checkType)

      if (warehouseFilter !== "ALL") {
        url.searchParams.set("warehouse", warehouseFilter)
      }
      if (statusFilter !== "ALL") {
        url.searchParams.set("status_filter", statusFilter)
      }
      if (searchQuery.trim()) {
        url.searchParams.set("search", searchQuery.trim())
      }
      url.searchParams.set("limit", "500")

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch reconciliation audit")
      const data = await res.json()
      setItems(data.items || [])
      setSelectedRowIndex(null)
    } catch (err) {
      console.error(err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, checkType, warehouseFilter, statusFilter, searchQuery])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Filtered Items (Client-side search)
  const filteredItems = useMemo(() => {
    let result = [...items]
    if (warehouseFilter !== "ALL") {
      result = result.filter((i) => i.warehouse === warehouseFilter)
    }
    if (statusFilter !== "ALL") {
      result = result.filter((i) => i.audit_status === statusFilter)
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        (i) =>
          i.item_code?.toLowerCase().includes(q) ||
          i.item_name?.toLowerCase().includes(q) ||
          i.warehouse?.toLowerCase().includes(q)
      )
    }
    return result
  }, [items, warehouseFilter, statusFilter, searchQuery])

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

  const totalMasterQty = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.master_qty || 0), 0)
  }, [filteredItems])

  const totalMovementQty = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.movement_qty || 0), 0)
  }, [filteredItems])

  const totalDiffQty = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.diff_qty || 0), 0)
  }, [filteredItems])

  const varianceCount = useMemo(() => {
    return filteredItems.filter((i) => i.audit_status === "VARIANCE").length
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
            .text-red-600 { color: #dc2626 !important; font-weight: bold; }
            .text-emerald-700 { color: #047857 !important; }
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
      reportCode: "ICR120C",
      reportTitle: "รายงานค่าเปรียบเทียบระหว่างแฟ้มต่างๆในระบบสินค้า (Day End Stock Cross-Check)",
      params: {
        "บริษัท": `${companyCode} — บ.ระยองอีซูซุเซลส์ จก.`,
        "สาขา": `${branchCode} — สำนักงานใหญ่`,
        "ประเภทการเปรียบเทียบ": checkType === "1" ? "1 - IM1/IM2 (ยอดคงเหลือ vs เคลื่อนไหว)" : checkType,
        "คลัง": warehouseFilter,
        "สถานะ": statusFilter,
      },
      headers: [
        "ลำดับ",
        "รหัสสินค้า",
        "ชื่อสินค้า",
        "คลัง",
        "ยอดคงเหลือหลัก (IM1)",
        "มูลค่าคงเหลือหลัก",
        "ยอดคำนวณเคลื่อนไหว (IM2)",
        "มูลค่าเคลื่อนไหว",
        "ผลต่างจำนวน",
        "ผลต่างมูลค่า",
        "สถานะการตรวจสอบ",
      ],
      rows: filteredItems.map((r, idx) => [
        idx + 1,
        r.item_code,
        r.item_name || "-",
        `${r.warehouse} (${r.warehouse_name})`,
        r.master_qty,
        r.master_cost,
        r.movement_qty,
        r.movement_cost,
        r.diff_qty,
        r.diff_cost,
        r.audit_status === "BALANCED" ? "ปกติ (BALANCED)" : "ผลต่าง (VARIANCE ***)",
      ]),
      summary: {
        "จำนวนรายการ": `${filteredItems.length} รายการ`,
        "รายการที่ไม่ตรง (VARIANCE)": `${varianceCount} รายการ`,
        "ผลต่างจำนวนรวม": `${totalDiffQty} หน่วย`,
      },
    })
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-slate-50/50 overflow-hidden select-none">
      {/* ──────────────────────────────────────────────────────────── */}
      {/* 1. AS/400 Parameter Header Bar (ICR12001 DSPF)                */}
      {/* ──────────────────────────────────────────────────────────── */}
      <div className="flex-none p-2.5 bg-white border-b border-slate-200 shadow-sm z-10 space-y-2">
        {/* Title Bar & Quick Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              ICR120C
            </span>
            <span className="text-sm font-bold text-slate-800">
              รายงานค่าเปรียบเทียบระหว่างแฟ้มต่างๆในระบบสินค้า (Day End Cross Check Stock)
            </span>
            <span className="text-[11px] text-slate-500 font-mono hidden md:inline">
              [AS/400: BIKIM1 ⨝ BIKIM2 ⨝ ICR120PT]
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

        {/* 2-Row Filter Bar matching DSPF ICR12001 */}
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

          {/* Cross Check Type (CROCHK) */}
          <div className="flex items-center gap-1.5 lg:col-span-2">
            <span className="text-slate-500 font-medium whitespace-nowrap">เปรียบเทียบ:</span>
            <Select
              value={checkType}
              onValueChange={(val) => {
                setCheckType(val)
                setPage(1)
              }}
            >
              <SelectTrigger className="h-7 text-xs bg-slate-50 border-slate-200">
                <SelectValue placeholder="ประเภทการเปรียบเทียบ" />
              </SelectTrigger>
              <SelectContent className="max-h-72 !bg-white dark:!bg-slate-900 border border-slate-300 shadow-2xl z-[9999]">
                <SelectItem value="1" className="text-xs">1 — ยอดคงเหลือหลัก vs เคลื่อนไหว (IM1 / IM2)</SelectItem>
                <SelectItem value="2" className="text-xs">2 — ยอดคงเหลือตามงาน vs เคลื่อนไหวงาน (IM3 / IM4)</SelectItem>
                <SelectItem value="3" className="text-xs">3 — ยอดคงเหลือคลัง vs ยอดคงเหลือตามงาน (IM1 / IM3)</SelectItem>
                <SelectItem value="4" className="text-xs">4 — ยอดเคลื่อนไหวคลัง vs ยอดเคลื่อนไหวงาน (IM2 / IM4)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Warehouse (WHS#) */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium whitespace-nowrap">คลัง:</span>
            <Select
              value={warehouseFilter}
              onValueChange={(val) => {
                setWarehouseFilter(val)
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

          {/* Status Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium whitespace-nowrap">สถานะ:</span>
            <Select
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val)
                setPage(1)
              }}
            >
              <SelectTrigger className="h-7 text-xs bg-slate-50 border-slate-200">
                <SelectValue placeholder="สถานะตรวจสอบ" />
              </SelectTrigger>
              <SelectContent className="max-h-72 !bg-white dark:!bg-slate-900 border border-slate-300 shadow-2xl z-[9999]">
                <SelectItem value="ALL" className="text-xs">ทั้งหมด (All Records)</SelectItem>
                <SelectItem value="VARIANCE" className="text-xs text-red-600 font-bold">⚠️ เฉพาะที่มีผลต่าง (Variance Only ***)</SelectItem>
                <SelectItem value="BALANCED" className="text-xs text-emerald-700">✓ เฉพาะที่ถูกต้อง (Balanced)</SelectItem>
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
                placeholder="ค้นหารหัสสินค้า, ชื่อสินค้า, คลังสินค้า..."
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
              💡 <strong>คำแนะนำ:</strong> ใน AS/400 รายการที่มีผลต่างยอดคงเหลือจะถูกกำกับด้วยเครื่องหมาย <strong className="text-red-600">***</strong>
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
                <TableHead className="w-32 font-bold">รหัสสินค้า</TableHead>
                <TableHead className="min-w-[180px] font-bold">ชื่อสินค้า</TableHead>
                <TableHead className="w-36 font-bold">คลังสินค้า</TableHead>
                {/* Master Balance Group */}
                <TableHead className="w-24 text-right font-bold bg-blue-50/50">คงเหลือหลัก (IM1)</TableHead>
                <TableHead className="w-32 text-right font-bold bg-blue-50/50">มูลค่าหลัก (บาท)</TableHead>
                {/* Movement Group */}
                <TableHead className="w-24 text-right font-bold bg-slate-50">เคลื่อนไหว (IM2)</TableHead>
                <TableHead className="w-32 text-right font-bold bg-slate-50">มูลค่าเคลื่อนไหว</TableHead>
                {/* Variance Group */}
                <TableHead className="w-24 text-right font-bold bg-amber-50/50">ผลต่างจำนวน</TableHead>
                <TableHead className="w-32 text-right font-bold bg-amber-50/50">ผลต่างมูลค่า</TableHead>
                <TableHead className="w-28 text-center font-bold">สถานะ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-[12px] divide-y divide-slate-100">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-48 text-center text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-slate-400" />
                    กำลังเปรียบเทียบยอดคงเหลือระหว่างแฟ้มต่างๆ จาก AS/400 (BIKIM1 ⨝ BIKIM2)...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-48 text-center text-slate-400">
                    ไม่พบข้อมูลความแตกต่างของยอดคงเหลือตามเงื่อนไขที่ระบุ
                  </TableCell>
                </TableRow>
              ) : (
                currentPageItems.map((r, idx) => {
                  const actualIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === actualIdx
                  const isVariance = r.audit_status === "VARIANCE"

                  return (
                    <TableRow
                      key={`row-${r.item_code}-${r.warehouse}-${actualIdx}`}
                      onClick={() => setSelectedRowIndex(actualIdx)}
                      className={cn(
                        "h-8 py-1 px-2 cursor-pointer transition-colors select-none",
                        isVariance
                          ? "bg-red-50/50 hover:bg-red-50/80"
                          : isSelected
                          ? "bg-blue-50/80 text-blue-900 border-l-2 border-l-blue-600 font-semibold"
                          : "hover:bg-slate-50 text-slate-700"
                      )}
                    >
                      {/* No. */}
                      <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                        {actualIdx + 1}
                      </TableCell>

                      {/* Item Code */}
                      <TableCell className="py-1 font-mono text-[11px] font-bold text-slate-900">
                        {r.item_code}
                      </TableCell>

                      {/* Item Name */}
                      <TableCell className="py-1 text-[11px] text-slate-700 truncate max-w-[200px]" title={r.item_name}>
                        {r.item_name || "-"}
                      </TableCell>

                      {/* Warehouse */}
                      <TableCell className="py-1 text-[11px] text-slate-700 truncate max-w-[150px]">
                        <span className="font-semibold text-slate-900">{r.warehouse}</span>
                        {r.warehouse_name ? ` (${r.warehouse_name})` : ""}
                      </TableCell>

                      {/* Master Qty (IM1) */}
                      <TableCell className="text-right py-1 font-mono text-[11px] font-bold text-slate-900 bg-blue-50/20">
                        {r.master_qty.toLocaleString()}
                      </TableCell>

                      {/* Master Cost (IM1) */}
                      <TableCell className="text-right py-1 font-mono text-[11px] text-slate-700 bg-blue-50/20">
                        {formatCurrency(r.master_cost)}
                      </TableCell>

                      {/* Movement Qty (IM2) */}
                      <TableCell className="text-right py-1 font-mono text-[11px] text-slate-900 bg-slate-50/40">
                        {r.movement_qty.toLocaleString()}
                      </TableCell>

                      {/* Movement Cost (IM2) */}
                      <TableCell className="text-right py-1 font-mono text-[11px] text-slate-700 bg-slate-50/40">
                        {formatCurrency(r.movement_cost)}
                      </TableCell>

                      {/* Diff Qty */}
                      <TableCell className={cn(
                        "text-right py-1 font-mono text-[11px] font-bold",
                        isVariance ? "text-red-700 font-extrabold" : "text-slate-700"
                      )}>
                        {r.diff_qty !== 0 ? (r.diff_qty > 0 ? `+${r.diff_qty}` : r.diff_qty) : "0"}
                      </TableCell>

                      {/* Diff Cost */}
                      <TableCell className={cn(
                        "text-right py-1 font-mono text-[11px] font-bold",
                        isVariance ? "text-red-700" : "text-slate-700"
                      )}>
                        {r.diff_cost !== 0 ? formatCurrency(r.diff_cost) : "0.00"}
                      </TableCell>

                      {/* Audit Status */}
                      <TableCell className="text-center py-1">
                        {isVariance ? (
                          <Badge variant="destructive" className="px-1.5 py-0 text-[10px] font-bold animate-pulse">
                            <AlertTriangle className="h-3 w-3 mr-1 inline" />
                            VARIANCE ***
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-medium bg-emerald-50 text-emerald-700 border-emerald-300">
                            <CheckCircle2 className="h-3 w-3 mr-1 inline" />
                            BALANCED
                          </Badge>
                        )}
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
              ตรวจสอบทั้งหมด: <strong className="font-mono text-slate-900">{filteredItems.length}</strong> รายการ
            </span>
            <span className="text-slate-300">|</span>
            <span className="text-slate-600 font-medium">
              ผลต่าง (VARIANCE): <strong className={cn("font-mono font-bold", varianceCount > 0 ? "text-red-600" : "text-emerald-700")}>{varianceCount}</strong> รายการ
            </span>
            <span className="text-slate-300">|</span>
            <span className="text-slate-600 font-medium">
              ผลต่างจำนวนรวม: <strong className={cn("font-mono font-bold", totalDiffQty !== 0 ? "text-red-600" : "text-slate-700")}>{totalDiffQty.toLocaleString()}</strong> หน่วย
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
      {/* 4. A4 Landscape Print Preview Modal (ICR120PT)              */}
      {/* ──────────────────────────────────────────────────────────── */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto !bg-white dark:!bg-slate-900 border border-slate-300 shadow-2xl">
          <DialogHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-200">
            <DialogTitle className="text-sm font-bold text-slate-800">
              ตัวอย่างรายงานค่าเปรียบเทียบระหว่างแฟ้มต่างๆในระบบสินค้า (ICR120PT - A4 Landscape)
            </DialogTitle>
            <Button
              size="sm"
              onClick={() => printViaIsolatedIframe("print-report-area", "รายงานเปรียบเทียบยอดคงเหลือ_ICR120")}
              className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm mr-6"
            >
              <Printer className="h-3.5 w-3.5 mr-1.5" />
              พิมพ์ออกเครื่องพิมพ์ (Print)
            </Button>
          </DialogHeader>

          {/* Printable Report Content */}
          <div id="print-report-area" className="p-4 bg-white text-black font-sans text-xs">
            {/* Report Header matching ICR120PT */}
            <div className="flex justify-between items-start pb-2 border-b border-slate-800 mb-2">
              <div>
                <div className="text-[11px] font-mono text-slate-600">INVENT - ICR120</div>
                <div className="text-sm font-bold text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด</div>
                <div className="text-xs font-semibold text-slate-700">รายงาน ค่าเปรียบเทียบระหว่างแฟ้มต่างๆในระบบสินค้า (Day End Cross Check Stock For Unequal Balance)</div>
              </div>
              <div className="text-right text-[11px] font-mono space-y-0.5">
                <div>วันที่พิมพ์: {new Date().toLocaleDateString("th-TH")}</div>
                <div>เวลา: {new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })}</div>
                <div>สาขา: 00 สำนักงานใหญ่</div>
                <div>การเปรียบเทียบ: {checkType === "1" ? "IM1 / IM2" : checkType}</div>
              </div>
            </div>

            {/* Filter Summary */}
            <div className="flex justify-between items-center text-[10px] text-slate-600 pb-2 mb-2 border-b border-slate-300">
              <div>คลังสินค้า: {warehouseFilter} | ตัวกรองสถานะ: {statusFilter}</div>
              <div>จำนวนรวม: {filteredItems.length} รายการ (ผลต่าง: {varianceCount} รายการ)</div>
            </div>

            {/* Report Table */}
            <table className="w-full border-collapse text-[10px] mb-4">
              <thead>
                <tr className="bg-slate-100 border-y border-slate-800 text-slate-900 font-bold">
                  <th className="p-1 text-center w-8">ลำดับ</th>
                  <th className="p-1 text-left w-24">รหัสสินค้า</th>
                  <th className="p-1 text-left">ชื่อสินค้า</th>
                  <th className="p-1 text-center w-16">คลัง</th>
                  <th className="p-1 text-right w-20">คงเหลือหลัก (IM1)</th>
                  <th className="p-1 text-right w-24">มูลค่าหลัก</th>
                  <th className="p-1 text-right w-20">เคลื่อนไหว (IM2)</th>
                  <th className="p-1 text-right w-24">มูลค่าเคลื่อนไหว</th>
                  <th className="p-1 text-right w-20">ผลต่างจำนวน</th>
                  <th className="p-1 text-right w-24">ผลต่างมูลค่า</th>
                  <th className="p-1 text-center w-16">FLAG</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredItems.map((r, idx) => (
                  <tr key={`print-row-${idx}`} className={r.audit_status === "VARIANCE" ? "bg-red-50/50" : ""}>
                    <td className="p-1 text-center font-mono">{idx + 1}</td>
                    <td className="p-1 font-mono font-bold">{r.item_code}</td>
                    <td className="p-1 truncate max-w-[200px]">{r.item_name}</td>
                    <td className="p-1 text-center font-semibold">{r.warehouse}</td>
                    <td className="p-1 text-right font-mono font-bold">{r.master_qty.toLocaleString()}</td>
                    <td className="p-1 text-right font-mono">{formatCurrency(r.master_cost)}</td>
                    <td className="p-1 text-right font-mono">{r.movement_qty.toLocaleString()}</td>
                    <td className="p-1 text-right font-mono">{formatCurrency(r.movement_cost)}</td>
                    <td className={cn("p-1 text-right font-mono font-bold", r.diff_qty !== 0 ? "text-red-600" : "")}>
                      {r.diff_qty !== 0 ? (r.diff_qty > 0 ? `+${r.diff_qty}` : r.diff_qty) : "0"}
                    </td>
                    <td className={cn("p-1 text-right font-mono font-bold", r.diff_cost !== 0 ? "text-red-600" : "")}>
                      {r.diff_cost !== 0 ? formatCurrency(r.diff_cost) : "0.00"}
                    </td>
                    <td className="p-1 text-center font-mono font-bold">
                      {r.audit_status === "VARIANCE" ? <span className="text-red-600">***</span> : "OK"}
                    </td>
                  </tr>
                ))}
                {/* Total Row */}
                <tr className="border-t-2 border-b-2 border-slate-900 bg-slate-100 font-bold text-[11px]">
                  <td colSpan={4} className="p-1.5 text-right">รวมทั้งสิ้น:</td>
                  <td className="p-1.5 text-right font-mono">{totalMasterQty.toLocaleString()}</td>
                  <td className="p-1.5 text-right font-mono">-</td>
                  <td className="p-1.5 text-right font-mono">{totalMovementQty.toLocaleString()}</td>
                  <td className="p-1.5 text-right font-mono">-</td>
                  <td className={cn("p-1.5 text-right font-mono", totalDiffQty !== 0 ? "text-red-600 font-bold" : "")}>
                    {totalDiffQty !== 0 ? (totalDiffQty > 0 ? `+${totalDiffQty}` : totalDiffQty) : "0"}
                  </td>
                  <td colSpan={2} className="p-1.5 text-center font-mono">
                    {varianceCount > 0 ? `${varianceCount} รายการไม่ตรง` : "ข้อมูลสมดุลครบถ้วน"}
                  </td>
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
