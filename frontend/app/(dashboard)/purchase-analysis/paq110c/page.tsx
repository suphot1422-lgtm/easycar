"use client"

import React, { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ArrowLeft,
  ChevronLeft, ChevronRight,
  FileText, Printer, FileSpreadsheet,
  Building2, Package, Calendar, Car, Trophy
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

type TabType = "vendors" | "products" | "dates" | "chassis"

export default function PAQ110CPage() {
  const router = useRouter()

  // ── Tab & Filter States ──
  const [activeTab, setActiveTab] = useState<TabType>("vendors")
  const [searchQuery, setSearchQuery] = useState("")

  // ── Data States ──
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(0)
  const [page, setPage] = useState(1)

  // ── Fetch Data ──
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams()
      q.set("tab", activeTab)
      if (searchQuery.trim()) q.set("search", searchQuery.trim())
      q.set("limit", "500")

      const res = await fetch(`${API_BASE}/api/v1/rec/paq110?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotalCount(data.total || (data.items || []).length)
        setSelectedRowIndex(0)
      }
    } catch (err) {
      console.error("Failed to load PAQ110 data", err)
    } finally {
      setLoading(false)
    }
  }, [activeTab, searchQuery])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Filter & Pagination
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items
    const q = searchQuery.toLowerCase().trim()
    return items.filter(i => {
      if (activeTab === "vendors") {
        return (i.vendor_code || "").toLowerCase().includes(q) || (i.vendor_name || "").toLowerCase().includes(q)
      } else if (activeTab === "products") {
        return (i.item_code || "").toLowerCase().includes(q) || (i.item_name || "").toLowerCase().includes(q)
      } else if (activeTab === "chassis") {
        return (i.frame_no || "").toLowerCase().includes(q) || (i.item_code || "").toLowerCase().includes(q) || (i.vendor_name || "").toLowerCase().includes(q)
      } else {
        return (String(i.doc_no) || "").includes(q) || (i.vendor_name || "").toLowerCase().includes(q) || (i.item_name || "").toLowerCase().includes(q)
      }
    })
  }, [items, searchQuery, activeTab])

  const totalPages = Math.ceil(filteredItems.length / PAGE_SIZE) || 1
  const currentPageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  const handleTabChange = (t: TabType) => {
    setActiveTab(t)
    setPage(1)
    setSearchQuery("")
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
      } else if (e.key === "F1") {
        e.preventDefault()
        handleTabChange("vendors")
      } else if (e.key === "F2") {
        e.preventDefault()
        handleTabChange("products")
      } else if (e.key === "F4") {
        e.preventDefault()
        handleTabChange("chassis")
      } else if (e.key === "F6") {
        e.preventDefault()
        handleExportExcel()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData])

  // Total summary for footer
  const totalAmount = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (Number(cur.total_amount) || Number(cur.receipt_amount) || 0), 0)
  }, [filteredItems])

  const totalUnits = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (Number(cur.total_qty) || Number(cur.received_qty) || 0), 0)
  }, [filteredItems])

  // Export
  const handleExportExcel = () => {
    let headers: string[] = []
    let rows: (string | number | null | undefined)[][] = []
    let tabLabel = ""

    if (activeTab === "vendors") {
      tabLabel = "ตามเจ้าหนี้"
      headers = ["ลำดับ", "รหัสเจ้าหนี้", "ชื่อเจ้าหนี้การค้า", "จำนวนใบตรวจรับ", "จำนวนรับสะสม", "มูลค่ารับสะสม (บาท)", "ตรวจรับล่าสุด"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        r.vendor_code,
        r.vendor_name,
        r.receipt_count,
        r.total_qty,
        r.total_amount,
        r.last_receipt_date_formatted || "-",
      ])
    } else if (activeTab === "products") {
      tabLabel = "ตามสินค้า"
      headers = ["ลำดับ", "รหัสสินค้า", "รายละเอียดสินค้า", "หมวด", "จำนวนใบตรวจรับ", "จำนวนรับสะสม", "มูลค่ารับสะสม (บาท)", "ตรวจรับล่าสุด"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        r.item_code,
        r.item_name,
        r.item_class,
        r.receipt_count,
        r.total_qty,
        r.total_amount,
        r.last_receipt_date_formatted || "-",
      ])
    } else if (activeTab === "chassis") {
      tabLabel = "ตามคัสซี"
      headers = ["ลำดับ", "เลขคัสซี/ตัวถัง", "รหัสสินค้า", "รายละเอียดสินค้า", "สี", "รหัสผู้ขาย", "ชื่อเจ้าหนี้การค้า", "วันที่รับ", "ใบรับ", "มูลค่ารับ (บาท)"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        r.frame_no,
        r.item_code,
        r.item_name,
        r.color_code || "-",
        r.vendor_code,
        r.vendor_name,
        r.receipt_date_formatted || "-",
        r.doc_no,
        r.receipt_amount,
      ])
    } else {
      tabLabel = "ตามวันที่"
      headers = ["ลำดับ", "วันที่รับ", "เลขที่ใบรับ", "ผู้ขาย", "ชื่อเจ้าหนี้การค้า", "รหัสสินค้า", "รายละเอียดสินค้า", "จำนวน", "มูลค่ารวม (บาท)", "ใบกำกับภาษี"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        r.doc_date_formatted || "-",
        `${r.doc_code}/${r.doc_no}`,
        r.vendor_code,
        r.vendor_name,
        r.item_code,
        r.item_name,
        r.received_qty,
        r.total_amount,
        r.invoice_ref || "-",
      ])
    }

    exportReportToExcel({
      reportCode: "PAQ110C",
      reportTitle: `สอบถามข้อมูลระบบวิเคราะห์การรับสินค้า (${tabLabel})`,
      params: {
        "ประเภทการสอบถาม": tabLabel,
      },
      headers,
      rows,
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
              PAQ110C
            </span>
            <span className="text-sm font-bold text-slate-800">
              สอบถามข้อมูลระบบวิเคราะห์การรับสินค้า (Inquiry Receipt Analysis Information)
            </span>
            <Badge variant="outline" className="text-[10px] text-emerald-700 bg-emerald-50 border-emerald-200 font-mono">
              INQUIRY (Q)
            </Badge>
          </div>

          {/* Quick Filters */}
          <div className="flex items-center gap-2">
            <div className="relative w-52">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
                placeholder="ค้นหาข้อมูล..."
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

        {/* ── AS/400 Function Key Inquiry Tabs ── */}
        <div className="flex items-center gap-1.5 mt-2.5 pt-2 border-t border-slate-100">
          <Button
            variant={activeTab === "vendors" ? "default" : "outline"}
            size="sm"
            onClick={() => handleTabChange("vendors")}
            className={cn(
              "h-7 px-3 text-xs font-medium",
              activeTab === "vendors" ? "bg-blue-700 text-white" : "text-slate-600 border-slate-200"
            )}
          >
            <Building2 className="h-3.5 w-3.5 mr-1" />
            [F1] ค้นหาตามเจ้าหนี้
          </Button>

          <Button
            variant={activeTab === "products" ? "default" : "outline"}
            size="sm"
            onClick={() => handleTabChange("products")}
            className={cn(
              "h-7 px-3 text-xs font-medium",
              activeTab === "products" ? "bg-blue-700 text-white" : "text-slate-600 border-slate-200"
            )}
          >
            <Package className="h-3.5 w-3.5 mr-1" />
            [F2] ค้นหาตามสินค้า
          </Button>

          <Button
            variant={activeTab === "dates" ? "default" : "outline"}
            size="sm"
            onClick={() => handleTabChange("dates")}
            className={cn(
              "h-7 px-3 text-xs font-medium",
              activeTab === "dates" ? "bg-blue-700 text-white" : "text-slate-600 border-slate-200"
            )}
          >
            <Calendar className="h-3.5 w-3.5 mr-1" />
            [F3] ตรวจรับตามวันที่
          </Button>

          <Button
            variant={activeTab === "chassis" ? "default" : "outline"}
            size="sm"
            onClick={() => handleTabChange("chassis")}
            className={cn(
              "h-7 px-3 text-xs font-medium",
              activeTab === "chassis" ? "bg-blue-700 text-white" : "text-slate-600 border-slate-200"
            )}
          >
            <Car className="h-3.5 w-3.5 mr-1" />
            [F4] คัสซี / เครื่องยนต์
          </Button>
        </div>
      </div>

      {/* ── Main Data Table ── */}
      <div className="flex-1 p-3 overflow-auto">
        <div className="bg-white rounded border border-slate-200 shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-100/90 text-slate-700 sticky top-0 z-10 text-[11px]">
              {activeTab === "vendors" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-28 font-bold">รหัสเจ้าหนี้</TableHead>
                  <TableHead className="min-w-[240px] font-bold">ชื่อเจ้าหนี้การค้า</TableHead>
                  <TableHead className="w-28 text-center font-bold">จำนวนใบตรวจรับ</TableHead>
                  <TableHead className="w-28 text-right font-bold">จำนวนรับสะสม</TableHead>
                  <TableHead className="w-40 text-right font-bold">มูลค่ารับสะสม (บาท)</TableHead>
                  <TableHead className="w-32 text-center font-bold">ตรวจรับล่าสุด</TableHead>
                </TableRow>
              )}
              {activeTab === "products" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-28 font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="min-w-[240px] font-bold">รายละเอียดสินค้า</TableHead>
                  <TableHead className="w-20 text-center font-bold">หมวด</TableHead>
                  <TableHead className="w-28 text-center font-bold">จำนวนใบตรวจรับ</TableHead>
                  <TableHead className="w-28 text-right font-bold">จำนวนรับสะสม</TableHead>
                  <TableHead className="w-40 text-right font-bold">มูลค่ารับสะสม (บาท)</TableHead>
                  <TableHead className="w-32 text-center font-bold">ตรวจรับล่าสุด</TableHead>
                </TableRow>
              )}
              {activeTab === "chassis" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-44 font-bold">เลขคัสซี/ตัวถัง</TableHead>
                  <TableHead className="w-28 font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="min-w-[180px] font-bold">รายละเอียดสินค้า</TableHead>
                  <TableHead className="w-16 text-center font-bold">สี</TableHead>
                  <TableHead className="w-24 font-bold">รหัสผู้ขาย</TableHead>
                  <TableHead className="min-w-[180px] font-bold">ชื่อเจ้าหนี้การค้า</TableHead>
                  <TableHead className="w-24 font-bold">วันที่รับ</TableHead>
                  <TableHead className="w-20 text-center font-bold">ใบรับ</TableHead>
                  <TableHead className="w-36 text-right font-bold">มูลค่ารับ (บาท)</TableHead>
                </TableRow>
              )}
              {activeTab === "dates" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-24 font-bold">วันที่รับ</TableHead>
                  <TableHead className="w-24 font-bold">เลขที่ใบรับ</TableHead>
                  <TableHead className="w-20 font-bold">ผู้ขาย</TableHead>
                  <TableHead className="min-w-[180px] font-bold">ชื่อเจ้าหนี้การค้า</TableHead>
                  <TableHead className="w-24 font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="min-w-[180px] font-bold">รายละเอียดสินค้า</TableHead>
                  <TableHead className="w-20 text-right font-bold">จำนวน</TableHead>
                  <TableHead className="w-36 text-right font-bold">มูลค่ารวม (บาท)</TableHead>
                  <TableHead className="w-28 font-bold">ใบกำกับภาษี</TableHead>
                </TableRow>
              )}
            </TableHeader>
            <TableBody className="text-[12px] divide-y divide-slate-100">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-32 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-slate-400" />
                    กำลังดึงข้อมูลการสืบค้นจาก AS/400 (BIKMP3)...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-32 text-center text-slate-400">
                    ไม่พบข้อมูลการสืบค้นตามเงื่อนไข
                  </TableCell>
                </TableRow>
              ) : (
                currentPageItems.map((r, idx) => {
                  const actualIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === actualIdx
                  return (
                    <TableRow
                      key={`row-${idx}`}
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

                      {activeTab === "vendors" && (
                        <>
                          <TableCell className="font-mono text-[11px] font-medium text-blue-700 py-1">
                            {r.vendor_code}
                          </TableCell>
                          <TableCell className="py-1 font-medium text-slate-900 truncate max-w-[260px]" title={r.vendor_name}>
                            {r.vendor_name}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] py-1 text-slate-600">
                            {r.receipt_count?.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] py-1 text-slate-800">
                            {r.total_qty?.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                            {formatCurrency(r.total_amount)}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] text-slate-600 py-1">
                            {r.last_receipt_date_formatted || "-"}
                          </TableCell>
                        </>
                      )}

                      {activeTab === "products" && (
                        <>
                          <TableCell className="font-mono text-[11px] font-medium text-blue-700 py-1">
                            {r.item_code}
                          </TableCell>
                          <TableCell className="py-1 font-medium text-slate-900 truncate max-w-[260px]" title={r.item_name}>
                            {r.item_name}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] text-slate-600 py-1">
                            {r.item_class}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] py-1 text-slate-600">
                            {r.receipt_count?.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] py-1 text-slate-800">
                            {r.total_qty?.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                            {formatCurrency(r.total_amount)}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] text-slate-600 py-1">
                            {r.last_receipt_date_formatted || "-"}
                          </TableCell>
                        </>
                      )}

                      {activeTab === "chassis" && (
                        <>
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
                          <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                            {formatCurrency(r.receipt_amount)}
                          </TableCell>
                        </>
                      )}

                      {activeTab === "dates" && (
                        <>
                          <TableCell className="font-mono text-[11px] py-1 text-slate-800">
                            {r.doc_date_formatted || "-"}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] font-medium text-blue-700 py-1">
                            {r.doc_code}/{r.doc_no}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] py-1 text-slate-600">
                            {r.vendor_code}
                          </TableCell>
                          <TableCell className="py-1 text-slate-900 truncate max-w-[200px]" title={r.vendor_name}>
                            {r.vendor_name}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] font-medium text-slate-800 py-1">
                            {r.item_code}
                          </TableCell>
                          <TableCell className="py-1 text-slate-700 truncate max-w-[200px]" title={r.item_name}>
                            {r.item_name}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] py-1 text-slate-800">
                            {r.received_qty?.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                            {formatCurrency(r.total_amount)}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] py-1 text-slate-600 truncate max-w-[120px]">
                            {r.invoice_ref || "-"}
                          </TableCell>
                        </>
                      )}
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
            จำนวนข้อมูล: <strong className="text-slate-800 font-mono">{filteredItems.length.toLocaleString()}</strong> รายการ
          </span>
          {totalUnits > 0 && (
            <span className="text-slate-500">
              รวมจำนวน: <strong className="text-blue-700 font-mono">{totalUnits.toLocaleString()}</strong> หน่วย
            </span>
          )}
          <span className="text-slate-500">
            มูลค่ารวม: <strong className="text-rose-700 font-mono text-sm">{formatCurrency(totalAmount)}</strong> บาท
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
