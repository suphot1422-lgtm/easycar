"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Car, Search, RefreshCw,
  ChevronLeft, ChevronRight, Check,
  Printer, AlertTriangle, Eye, Plus, Download,
  FileText, Warehouse, CheckCircle2, ArrowLeft
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, thaiBahtText, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { useNavigationGuard } from "@/lib/navigation-guard"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

interface CarOrderItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  department_code: string
  po_no: number
  seq_no: number
  po_date: number
  po_date_formatted: string
  vendor_code: string
  vendor_name: string
  chassis_no: string
  engine_no: string
  model_code: string
  model_name: string
  color_code: string
  warehouse_code: string
  ordered_qty: number
  received_qty: number
  unit_cost: number
  invoice_ref: string
  receipt_no: number | null
  receipt_date_formatted: string
  is_received: boolean
  receipt_status_label: string
}

export default function APM135Page() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  // ─── STATE MANAGEMENT ───────────────────────────────────────────────
  const [viewMode, setViewMode] = useState<"list" | "detail">("list")
  const [loading, setLoading] = useState(false)
  const [carOrders, setCarOrders] = useState<CarOrderItem[]>([])
  const [totalCars, setTotalCars] = useState<number>(0)
  const [totalValue, setTotalValue] = useState<number>(0)
  const [pendingCars, setPendingCars] = useState<number>(0)
  const [receivedCars, setReceivedCars] = useState<number>(0)

  const [selectedPoNo, setSelectedPoNo] = useState<number | null>(null)
  const [selectedSeqNo, setSelectedSeqNo] = useState<number>(1)
  const [selectedCarItem, setSelectedCarItem] = useState<CarOrderItem | null>(null)

  // Filters (AS/400 Standard)
  const [filterWarehouse, setFilterWarehouse] = useState<string>("GD1")
  const [filterReceiptStatus, setFilterReceiptStatus] = useState<string>("ALL")
  const [filterCompany, setFilterCompany] = useState<string>("99")
  const [filterBranch, setFilterBranch] = useState<string>("00")
  const [filterDateFrom, setFilterDateFrom] = useState<string>(() => {
    const today = new Date()
    const m = String(today.getMonth() + 1).padStart(2, "0")
    const y = String(today.getFullYear()).slice(-2)
    return `01/${m}/${y}`
  })
  const [filterDateTo, setFilterDateTo] = useState<string>(() => {
    const today = new Date()
    const d = String(today.getDate()).padStart(2, "0")
    const m = String(today.getMonth() + 1).padStart(2, "0")
    const y = String(today.getFullYear()).slice(-2)
    return `${d}/${m}/${y}`
  })
  const [filterSearch, setFilterSearch] = useState<string>("")

  // Pagination (Rule 12 Standard: 10 rows per page)
  const [page, setPage] = useState<number>(1)
  const pageSize = 10

  // Form State (Screen 2: Detail / Receive Car into GD1)
  const [formReceiptDate, setFormReceiptDate] = useState("")
  const [formDeliveryNo, setFormDeliveryNo] = useState("")
  const [formDeliveryDate, setFormDeliveryDate] = useState("")
  const [formDeptCode, setFormDeptCode] = useState("01")
  const [formNotes, setFormNotes] = useState("")

  // Modals & Feedback
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false)
  const [lastReceiptVoucherNo, setLastReceiptVoucherNo] = useState<number | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "success" | "error"; text: string } | null>(null)

  // ─── EXIT F3 HANDLER (RULE 10 & RULE 34) ───────────────────────────
  const handleExitF3 = useCallback(() => {
    if (viewMode === "detail") {
      setViewMode("list")
      setFeedbackMsg(null)
    } else {
      clearGuard()
      router.push("/purchasing")
    }
  }, [viewMode, clearGuard, router])

  // ─── DATA FETCHING (BIKOT3 + BIKVM1 + BIKPM1 + BIKOM4) ────────────
  const fetchCarOrders = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (filterWarehouse !== "ALL") params.append("warehouse", filterWarehouse)
      if (filterReceiptStatus !== "ALL") params.append("receipt_status", filterReceiptStatus)
      if (filterCompany !== "ALL") params.append("company_code", filterCompany)
      if (filterBranch !== "ALL") params.append("branch_code", filterBranch)
      if (filterDateFrom) params.append("date_from", filterDateFrom)
      if (filterDateTo) params.append("date_to", filterDateTo)
      if (filterSearch) params.append("search", filterSearch)
      params.append("limit", "1000")

      const res = await fetch(`${API_BASE}/api/purchasing/apm135/car-orders?${params.toString()}`)
      if (res.ok) {
        const json = await res.json()
        if (json.success && Array.isArray(json.items)) {
          setCarOrders(json.items)
          setTotalCars(json.total_cars || json.items.length)
          setTotalValue(json.total_value || 0)
          setPendingCars(json.pending_cars || 0)
          setReceivedCars(json.received_cars || 0)

          if (json.items.length > 0) {
            setSelectedPoNo(json.items[0].po_no)
            setSelectedSeqNo(json.items[0].seq_no)
            setSelectedCarItem(json.items[0])
          }
        }
      }
    } catch (err) {
      console.error("Error fetching APM135 car orders:", err)
    } finally {
      setLoading(false)
    }
  }, [
    filterWarehouse, filterReceiptStatus, filterCompany,
    filterBranch, filterDateFrom, filterDateTo, filterSearch
  ])

  useEffect(() => {
    fetchCarOrders()
  }, [fetchCarOrders])

  // Pagination slice (10 rows per page per Rule 12)
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * pageSize
    return carOrders.slice(start, start + pageSize)
  }, [carOrders, page, pageSize])

  const totalPages = Math.max(1, Math.ceil(carOrders.length / pageSize))

  // ─── HANDLERS ───────────────────────────────────────────────────────
  const handleOpenDetail = useCallback((item: CarOrderItem) => {
    setSelectedPoNo(item.po_no)
    setSelectedSeqNo(item.seq_no)
    setSelectedCarItem(item)

    const today = new Date()
    const yy = String(today.getFullYear()).slice(-2)
    const mm = String(today.getMonth() + 1).padStart(2, "0")
    const dd = String(today.getDate()).padStart(2, "0")
    const todayStr = `${dd}/${mm}/${yy}`

    setFormReceiptDate(item.receipt_date_formatted !== "-" ? item.receipt_date_formatted : todayStr)
    setFormDeliveryNo(item.invoice_ref || "")
    setFormDeliveryDate(item.po_date_formatted || todayStr)
    setFormDeptCode(item.department_code || "01")
    setFormNotes("")
    setFeedbackMsg(null)
    setViewMode("detail")
  }, [])

  // Receive Car into GD1 (AS/400 APM135 SCRN03)
  const handleReceiveCar = useCallback(async () => {
    if (!selectedCarItem) return
    if (!formReceiptDate.trim()) {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุวันที่รับของเข้าคลัง GD1" })
      return
    }

    setSubmitting(true)
    setFeedbackMsg(null)

    try {
      const payload = {
        po_no: selectedCarItem.po_no,
        seq_no: selectedCarItem.seq_no,
        receipt_date: formReceiptDate.trim(),
        delivery_no: formDeliveryNo.trim(),
        delivery_date: formDeliveryDate.trim(),
        warehouse_code: "GD1",
        department_code: formDeptCode,
        notes: formNotes.trim(),
      }

      const res = await fetch(`${API_BASE}/api/purchasing/apm135/receive-car`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      const json = await res.json()
      if (res.ok && json.success) {
        setLastReceiptVoucherNo(json.receipt_no)
        setIsSuccessModalOpen(true)
        setFeedbackMsg({
          type: "success",
          text: `บันทึกตรวจรับรถยนต์เข้าคลัง GD1 สำเร็จ — เลขที่ใบรับ R.V. #${json.receipt_no}`
        })
        fetchCarOrders()
        // Update selected car state to received
        setSelectedCarItem(prev => prev ? {
          ...prev,
          is_received: true,
          receipt_no: json.receipt_no,
          receipt_date_formatted: formReceiptDate.trim(),
          receipt_status_label: "รับเข้า GD1 แล้ว"
        } : null)
      } else {
        setFeedbackMsg({ type: "error", text: json.detail || "เกิดข้อผิดพลาดในการบันทึกตรวจรับ" })
      }
    } catch (err: any) {
      setFeedbackMsg({ type: "error", text: err.message || "เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์" })
    } finally {
      setSubmitting(false)
    }
  }, [selectedCarItem, formReceiptDate, formDeliveryNo, formDeliveryDate, formDeptCode, formNotes, fetchCarOrders])

  // ─── KEYBOARD SHORTCUTS (AS/400 STANDARD) ─────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        if (selectedCarItem) handleOpenDetail(selectedCarItem)
      } else if (e.key === "F3") {
        e.preventDefault()
        handleExitF3()
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "list") {
          fetchCarOrders()
        } else if (selectedCarItem) {
          handleOpenDetail(selectedCarItem)
        }
      } else if (e.key === "F8") {
        e.preventDefault()
        if (selectedCarItem?.is_received) {
          setIsPrintModalOpen(true)
        }
      } else if (e.key === "F10") {
        e.preventDefault()
        if (viewMode === "detail" && !selectedCarItem?.is_received && !submitting) {
          handleReceiveCar()
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "detail") {
          setViewMode("list")
          setFeedbackMsg(null)
        }
      } else if (e.key === "Enter" && !e.ctrlKey) {
        if (isSuccessModalOpen) {
          e.preventDefault()
          setIsSuccessModalOpen(false)
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [viewMode, selectedCarItem, submitting, handleReceiveCar, fetchCarOrders, handleExitF3, handleOpenDetail, isSuccessModalOpen])

  // Export Excel
  const handleExportCsv = () => {
    const headers = [
      "สถานะการรับ",
      "เลขที่ PO",
      "ลำดับ",
      "วันที่สั่งซื้อ",
      "รหัสผู้ขาย",
      "ชื่อผู้จำหน่าย / เจ้าหนี้",
      "รหัสรุ่นสินค้า",
      "ชื่อรุ่นสินค้า / รายละเอียด",
      "เลขตัวถัง / แชสซี",
      "เลขเครื่องยนต์",
      "สี",
      "คลังรับ",
      "จำนวน",
      "ราคาทุน/คัน",
      "เลขที่ใบรับ (R.V.)",
      "วันที่รับเข้า GD1"
    ]

    const rows = carOrders.map(r => [
      r.receipt_status_label,
      r.po_no,
      r.seq_no,
      r.po_date_formatted,
      r.vendor_code,
      r.vendor_name,
      r.model_code,
      r.model_name,
      r.chassis_no,
      r.engine_no,
      r.color_code,
      r.warehouse_code,
      r.ordered_qty,
      r.unit_cost,
      r.receipt_no || "-",
      r.receipt_date_formatted || "-"
    ])

    exportReportToExcel({
      reportCode: "APM135",
      reportTitle: "ตรวจรับรถยนต์เข้าคลังสินค้า GD1 (iszdta.BIKOT3 & BIKOM4)",
      params: {
        "คลังรับ": filterWarehouse,
        "สถานะการรับ": filterReceiptStatus,
        "บริษัท": filterCompany,
        "สาขา": filterBranch,
      },
      headers,
      rows,
      summary: {
        "จำนวนรถทั้งหมด": `${carOrders.length} คัน`,
        "ค้างรับเข้า GD1": `${pendingCars} คัน`,
        "รับเข้าคลังแล้ว": `${receivedCars} คัน`,
        "มูลค่ารวมทั้งสิ้น": `${formatCurrency(totalValue)} บาท`,
      }
    })
  }

  // Common read-only locked style (Rule 5)
  const lockedInputClass = "h-7 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"

  return (
    <div className={`flex flex-col ${viewMode === "list" ? "h-full overflow-hidden" : "min-h-screen pb-16"} bg-slate-50 dark:bg-slate-950 font-sans`}>
      
      {/* ─────────────────────────────────────────────────────────────
          SCREEN 1: ผังรายการใบสั่งซื้อตรวจรับรถยนต์ (Rule 10 Header Clean & Rule 12 Bounded Viewport)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          
          {/* Top Title Bar (Rule 10: Pure Title & Context Only — NO ACTION BUTTONS) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-rose-600/10 text-rose-600 rounded">
                <Car className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground tracking-tight">
                    ตรวจรับรถยนต์เข้าคลังสินค้า GD1 (APM135 — Car Goods Receipt into GD1)
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] text-rose-600 bg-rose-500/10 border-rose-500/30">
                    APM135
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{totalCars.toLocaleString()}</strong> คัน · ค้างรับเข้า GD1 <strong className="font-mono text-amber-600 dark:text-amber-400">{pendingCars.toLocaleString()}</strong> คัน · รับเข้าคลังแล้ว <strong className="font-mono text-emerald-600 dark:text-emerald-400">{receivedCars.toLocaleString()}</strong> คัน · มูลค่ารวม <strong className="font-mono text-foreground">{formatCurrency(totalValue)}</strong> บาท
                </div>
              </div>
            </div>

            <div className="text-[11px] text-slate-500 font-mono hidden sm:block">
              IBM AS/400 PURSRC (APM135S / APM135)
            </div>
          </div>

          {/* Filter Panel (Rule 5: ERP Compact Standard h-7) */}
          <div className="bg-card border-b border-border p-2.5 text-xs shrink-0">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 mb-2">
              {/* คลังรับสินค้า */}
              <div className="flex items-center gap-2">
                <span className="w-20 font-medium text-muted-foreground text-right shrink-0">คลังรับ</span>
                <select
                  value={filterWarehouse}
                  onChange={(e) => { setFilterWarehouse(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 h-7 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500 font-semibold"
                >
                  <option value="GD1">GD1 — คลังรถยนต์ GD1</option>
                  <option value="ALL">ทุกคลังสินค้า (ALL)</option>
                </select>
              </div>

              {/* สถานะการรับ */}
              <div className="flex items-center gap-2">
                <span className="w-20 font-medium text-muted-foreground text-right shrink-0">สถานะการรับ</span>
                <select
                  value={filterReceiptStatus}
                  onChange={(e) => { setFilterReceiptStatus(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 h-7 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="PENDING">ค้างรับเข้า GD1 (Pending)</option>
                  <option value="RECEIVED">รับเข้าคลังแล้ว (Received)</option>
                </select>
              </div>

              {/* บริษัท */}
              <div className="flex items-center gap-2">
                <span className="w-12 font-medium text-muted-foreground text-right shrink-0">บริษัท</span>
                <select
                  value={filterCompany}
                  onChange={(e) => { setFilterCompany(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 h-7 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
                  <option value="88">88 — อีซูซุอันดามันเซลส์</option>
                  <option value="ALL">ทุกบริษัท (ALL)</option>
                </select>
              </div>

              {/* สาขา */}
              <div className="flex items-center gap-2">
                <span className="w-12 font-medium text-muted-foreground text-right shrink-0">สาขา</span>
                <select
                  value={filterBranch}
                  onChange={(e) => { setFilterBranch(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 h-7 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="00">00 — สำนักงานใหญ่</option>
                  <option value="01">01 — สาขา 1</option>
                  <option value="ALL">ทุกสาขา (ALL)</option>
                </select>
              </div>
            </div>

            {/* Row 2: วันที่สั่งซื้อ และ ค้นหา */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-border">
              <div className="md:col-span-6 flex items-center gap-2">
                <span className="w-20 font-medium text-muted-foreground text-right shrink-0">วันที่สั่งซื้อ</span>
                <div className="w-32">
                  <AS400DatePicker
                    value={filterDateFrom}
                    onChange={(v) => { setFilterDateFrom(v); setPage(1) }}
                    className="h-7 text-xs"
                  />
                </div>
                <span className="text-muted-foreground shrink-0">ถึง</span>
                <div className="w-32">
                  <AS400DatePicker
                    value={filterDateTo}
                    onChange={(v) => { setFilterDateTo(v); setPage(1) }}
                    className="h-7 text-xs"
                  />
                </div>
              </div>

              <div className="md:col-span-6 flex items-center gap-2">
                <span className="w-28 font-medium text-muted-foreground text-right shrink-0">ค้นหาในตาราง</span>
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={filterSearch}
                    onChange={(e) => { setFilterSearch(e.target.value); setPage(1) }}
                    className="pl-8 text-xs bg-background border-border h-7"
                  />
                </div>
                {(filterWarehouse !== "GD1" || filterReceiptStatus !== "ALL" || filterDateFrom || filterDateTo || filterSearch) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setFilterWarehouse("GD1")
                      setFilterReceiptStatus("ALL")
                      setFilterDateFrom("")
                      setFilterDateTo("")
                      setFilterSearch("")
                      setPage(1)
                    }}
                    className="h-7 text-xs text-rose-600 hover:text-rose-700 px-2"
                  >
                    ล้างตัวกรอง
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Main Data Table (Rule 12: flex-1 overflow-auto bounded container) */}
          <div className="flex-1 overflow-auto border-b border-border bg-card shadow-inner">
            <Table className="text-xs w-full border-collapse">
              <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 shadow-xs border-b border-border">
                <TableRow className="h-7 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-bold">#</TableHead>
                  <TableHead className="w-24 text-center font-bold">สถานะการรับ</TableHead>
                  <TableHead className="w-20 text-center font-bold font-mono">เลขที่ PO</TableHead>
                  <TableHead className="w-12 text-center font-bold font-mono">ลำดับ</TableHead>
                  <TableHead className="w-20 text-center font-bold font-mono">วันที่สั่งซื้อ</TableHead>
                  <TableHead className="w-20 text-center font-bold font-mono">รหัสผู้ขาย</TableHead>
                  <TableHead className="min-w-[170px] font-bold">ชื่อผู้จำหน่าย / เจ้าหนี้</TableHead>
                  <TableHead className="w-24 font-bold font-mono">รหัสรุ่นสินค้า</TableHead>
                  <TableHead className="min-w-[150px] font-bold">ชื่อรุ่นสินค้า / รายละเอียด</TableHead>
                  <TableHead className="w-32 font-bold font-mono">เลขตัวถัง / แชสซี</TableHead>
                  <TableHead className="w-24 font-mono">เลขเครื่องยนต์</TableHead>
                  <TableHead className="w-14 text-center font-mono">สี</TableHead>
                  <TableHead className="w-14 text-center font-bold font-mono">คลัง</TableHead>
                  <TableHead className="w-14 text-right font-bold font-mono">จำนวน</TableHead>
                  <TableHead className="w-24 text-right font-bold font-mono">ราคาทุน/คัน</TableHead>
                  <TableHead className="w-24 text-center font-bold font-mono text-blue-700 dark:text-blue-400">เลขที่ใบรับ (R.V.)</TableHead>
                  <TableHead className="w-24 text-center font-mono">วันที่รับเข้า GD1</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={17} className="text-center py-16 text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin text-rose-500" />
                        <span>กำลังดึงข้อมูลใบสั่งซื้อรถยนต์...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedOrders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={17} className="text-center py-12 text-muted-foreground">
                      ไม่พบข้อมูลใบสั่งซื้อรถยนต์ตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedOrders.map((item, idx) => {
                    const isSelected = selectedPoNo === item.po_no && selectedSeqNo === item.seq_no
                    return (
                      <TableRow
                        key={`ot3-${item.po_no}-${item.seq_no}`}
                        onClick={() => {
                          setSelectedPoNo(item.po_no)
                          setSelectedSeqNo(item.seq_no)
                          setSelectedCarItem(item)
                        }}
                        onDoubleClick={() => handleOpenDetail(item)}
                        title="ดับเบิลคลิกเพื่อตรวจรับ/ดูรายละเอียด (F1 / F5)"
                        className={`h-8 cursor-pointer transition-colors border-b border-border/50 ${
                          isSelected
                            ? "bg-blue-50/80 dark:bg-blue-950/40 border-l-4 border-l-blue-600"
                            : "hover:bg-muted/40"
                        }`}
                      >
                        {/* Row Number */}
                        <TableCell className="text-center text-muted-foreground font-mono py-1">
                          {isSelected ? <span className="text-blue-600 font-bold">▶</span> : (page - 1) * pageSize + idx + 1}
                        </TableCell>

                        {/* Receipt Status Badge */}
                        <TableCell className="text-center py-1">
                          <Badge
                            variant="outline"
                            className={`text-[10px] font-bold px-1.5 py-0 ${
                              item.is_received
                                ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300"
                                : "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300"
                            }`}
                          >
                            {item.is_received ? "รับเข้า GD1 แล้ว" : "ค้างรับเข้า GD1"}
                          </Badge>
                        </TableCell>

                        {/* PO No */}
                        <TableCell className="text-center font-mono font-bold text-foreground py-1">
                          {item.po_no}
                        </TableCell>

                        {/* Seq No */}
                        <TableCell className="text-center font-mono text-muted-foreground py-1">
                          {item.seq_no}
                        </TableCell>

                        {/* PO Date */}
                        <TableCell className="text-center font-mono py-1">
                          {item.po_date_formatted || "-"}
                        </TableCell>

                        {/* Vendor Code */}
                        <TableCell className="text-center font-mono text-muted-foreground py-1">
                          {item.vendor_code}
                        </TableCell>

                        {/* Vendor Name */}
                        <TableCell className="py-1 text-foreground truncate max-w-[170px]">
                          {item.vendor_name}
                        </TableCell>

                        {/* Model Code */}
                        <TableCell className="font-mono font-semibold text-foreground py-1">
                          {item.model_code}
                        </TableCell>

                        {/* Model Name */}
                        <TableCell className="py-1 text-muted-foreground truncate max-w-[150px]">
                          {item.model_name}
                        </TableCell>

                        {/* Chassis No */}
                        <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400 py-1 text-[11px] truncate max-w-[140px]">
                          {item.chassis_no}
                        </TableCell>

                        {/* Engine No */}
                        <TableCell className="font-mono text-muted-foreground py-1 text-[11px] truncate max-w-[100px]">
                          {item.engine_no || "-"}
                        </TableCell>

                        {/* Color */}
                        <TableCell className="text-center font-mono py-1">
                          {item.color_code || "-"}
                        </TableCell>

                        {/* Warehouse */}
                        <TableCell className="text-center font-mono py-1">
                          <span className="px-1.5 py-0.5 rounded bg-muted font-bold text-slate-800 dark:text-slate-200">
                            {item.warehouse_code || "GD1"}
                          </span>
                        </TableCell>

                        {/* Ordered Qty */}
                        <TableCell className="text-right font-mono py-1">
                          {item.ordered_qty}
                        </TableCell>

                        {/* Unit Cost */}
                        <TableCell className="text-right font-mono font-medium py-1">
                          {formatCurrency(item.unit_cost)}
                        </TableCell>

                        {/* Receipt Voucher No */}
                        <TableCell className="text-center font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1">
                          {item.receipt_no ? `#${item.receipt_no}` : "-"}
                        </TableCell>

                        {/* Actual Receipt Date */}
                        <TableCell className="text-center font-mono py-1 text-muted-foreground">
                          {item.receipt_date_formatted || "-"}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Sticky Footer Bar (Rule 10: Single Source of Actions & Exit F3 on Rightmost) */}
          <div className="border-t bg-card shrink-0">
            {/* Pagination Row */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">
                  ทั้งหมด: <strong className="text-foreground font-mono">{carOrders.length.toLocaleString()}</strong> คัน (หน้าละ {pageSize} แถว)
                  <span className="ml-2 text-muted-foreground">
                    · ค้างรับเข้า GD1 <strong className="text-amber-600 dark:text-amber-400 font-mono">{pendingCars.toLocaleString()}</strong> คัน
                  </span>
                  <span className="ml-2 text-muted-foreground">
                    · รับเข้าคลังแล้ว <strong className="text-emerald-600 dark:text-emerald-400 font-mono">{receivedCars.toLocaleString()}</strong> คัน
                  </span>
                  {totalValue > 0 && (
                    <span className="ml-2 text-muted-foreground font-mono">
                      · มูลค่ารวม <strong className="text-foreground">{formatCurrency(totalValue)}</strong> บาท
                    </span>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-muted-foreground font-mono">
                  หน้า {page} / {totalPages}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    className="h-6 w-6 p-0"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    className="h-6 w-6 p-0"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Function Keys Row (Rule 10 Blueprint) */}
            <div className="flex items-center gap-2 px-3 py-2">
              <Button
                size="sm"
                disabled={!selectedCarItem}
                onClick={() => selectedCarItem && handleOpenDetail(selectedCarItem)}
                className="h-7 text-xs px-3 bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs"
              >
                <Plus className="mr-1.5 h-3.5 w-3.5" /> + ตรวจรับรถยนต์ (F1)
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={!selectedCarItem}
                onClick={() => selectedCarItem && handleOpenDetail(selectedCarItem)}
                className="h-7 text-xs px-3"
              >
                <Eye className="mr-1.5 h-3.5 w-3.5 text-slate-500" /> แก้ไข/ดูรายละเอียด (F5)
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={!selectedCarItem?.is_received}
                onClick={() => setIsPrintModalOpen(true)}
                className="h-7 text-xs px-3 text-indigo-700 dark:text-indigo-400 border-indigo-200 hover:bg-indigo-50"
              >
                <Printer className="mr-1.5 h-3.5 w-3.5 text-indigo-500" /> พิมพ์ใบรับรถยนต์ (F8)
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                className="h-7 text-xs px-3 text-emerald-700 dark:text-emerald-400 border-emerald-200 hover:bg-emerald-50"
              >
                <Download className="mr-1.5 h-3.5 w-3.5" /> ส่งออก Excel (.csv)
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={fetchCarOrders}
                className="h-7 text-xs px-3"
              >
                <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> รีเฟรช (F5)
              </Button>

              <span className="text-[11px] text-muted-foreground ml-2 hidden lg:inline">
                (ดับเบิลคลิกแถวในตารางเพื่อดูรายละเอียด / ตรวจรับรถยนต์)
              </span>

              <div className="flex-1" />

              {/* F3 Exit Button (Rightmost standard per Rule 10) */}
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs px-3 font-semibold text-slate-700 dark:text-slate-300 hover:bg-red-50 hover:text-red-700 hover:border-red-200"
                onClick={handleExitF3}
              >
                ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}


      {/* ─────────────────────────────────────────────────────────────
          SCREEN 2: หน้าบันทึกตรวจรับรถยนต์เข้าคลัง GD1 (Rule 10 Header Clean & Sticky Footer)
      ───────────────────────────────────────────────────────────── */}
      {/* ─────────────────────────────────────────────────────────────
          SCREEN 2: หน้าบันทึกตรวจรับรถยนต์เข้าคลัง GD1 (Unified 2-Section ERP Standard matching APM110 & APM140)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "detail" && selectedCarItem && (
        <div className="flex flex-col flex-1 pb-16">
          <div className="flex-1 p-4 max-w-[1400px] w-full mx-auto space-y-4">
            
            {/* Header Title Bar with Breadcrumb / Action Bar */}
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-2.5 shadow-xs flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setViewMode("list")
                    setFeedbackMsg(null)
                  }}
                  className="h-8 text-xs gap-1.5"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  ย้อนกลับหน้ารายการ (F12)
                </Button>
                <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                    {selectedCarItem.is_received
                      ? `ใบรับรถยนต์เข้า GD1 #${selectedCarItem.receipt_no}`
                      : `บันทึกตรวจรับรถยนต์เข้าคลังสินค้า GD1 (PO #${selectedCarItem.po_no})`}
                  </span>
                  <Badge variant="outline" className="text-[10px] font-mono text-rose-600 bg-rose-500/10 border-rose-500/30">
                    APM135
                  </Badge>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className={`text-[10px] font-bold px-2.5 py-1 ${
                    selectedCarItem.is_received
                      ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40"
                      : "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40"
                  }`}
                >
                  {selectedCarItem.is_received ? "✓ รับเข้า GD1 เรียบร้อย" : "● รอดำเนินการรับเข้า GD1"}
                </Badge>

                {!selectedCarItem.is_received ? (
                  <Button
                    size="sm"
                    disabled={submitting}
                    onClick={handleReceiveCar}
                    className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs gap-1.5 shadow-sm"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {submitting ? "กำลังบันทึก..." : "บันทึกตรวจรับเข้าคลัง GD1 (Enter)"}
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsPrintModalOpen(true)}
                    className="h-8 text-xs gap-1.5 text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    พิมพ์ใบรับรถยนต์ (PDF)
                  </Button>
                )}
              </div>
            </div>

            {feedbackMsg && (
              <div className={`p-3 rounded-md text-xs flex items-center gap-2 ${
                feedbackMsg.type === "success"
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : "bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300"
              }`}>
                {feedbackMsg.type === "success" ? <Check className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />}
                <span>{feedbackMsg.text}</span>
              </div>
            )}

            {/* ─────────────────────────────────────────────────────────────
                SECTION 1: ข้อมูลหัวเอกสารและใบส่งของ / ใบกำกับภาษี (ERP Compact h-7 6-Col Grid)
            ───────────────────────────────────────────────────────────── */}
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3 text-xs">
              <div className="font-semibold text-slate-800 dark:text-slate-200 border-b pb-2 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-rose-600" />
                  <span>1. ข้อมูลหัวเอกสารและใบส่งของ / ใบกำกับภาษี (AS/400 Header)</span>
                </div>
              </div>

              {/* Row 1: Document / Company / Branch / Dept / Receipt No / Receipt Date (6 columns) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                {/* 1. รหัสเอกสารรับ */}
                <div>
                  <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                    รหัสเอกสารรับ <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    disabled
                    value="611 — ใบรับรถยนต์เข้าคลัง GD1"
                    className={lockedInputClass}
                  />
                </div>

                {/* 2. รหัสบริษัท */}
                <div>
                  <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                    รหัสบริษัท <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    disabled
                    value="99 — บ.ระยองอีซูซุเซลส์ จก."
                    className={lockedInputClass}
                  />
                </div>

                {/* 3. รหัสสาขา */}
                <div>
                  <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                    รหัสสาขา <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    disabled
                    value="00 — สำนักงานใหญ่"
                    className={lockedInputClass}
                  />
                </div>

                {/* 4. แผนกตรวจรับ */}
                <div>
                  <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                    แผนกตรวจรับ <span className="text-rose-500">*</span>
                  </label>
                  <select
                    disabled={selectedCarItem.is_received}
                    value={formDeptCode}
                    onChange={(e) => setFormDeptCode(e.target.value)}
                    className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500 cursor-pointer"
                  >
                    <option value="01">01 — แผนกจัดซื้อ/คลัง</option>
                    <option value="10">10 — แผนกขาย</option>
                    <option value="20">20 — แผนกบริการ</option>
                  </select>
                </div>

                {/* 5. เลขที่ใบรับของ */}
                <div>
                  <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                    เลขที่ใบรับของ
                  </label>
                  <Input
                    disabled
                    value={selectedCarItem.receipt_no ? String(selectedCarItem.receipt_no) : "(ออกให้อัตโนมัติ)"}
                    className={lockedInputClass}
                  />
                </div>

                {/* 6. วันที่ตรวจรับเข้า GD1 */}
                <div>
                  <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                    วันที่ตรวจรับเข้า GD1 <span className="text-rose-500">*</span>
                  </label>
                  <AS400DatePicker
                    disabled={selectedCarItem.is_received}
                    value={formReceiptDate}
                    onChange={setFormReceiptDate}
                    placeholder="DD/MM/YY"
                  />
                </div>
              </div>

              {/* Row 2: ผู้จำหน่าย / เลขที่ PO / วันที่ PO / เลขที่ใบส่งของ / วันที่ใบส่งของ / คลังรับสินค้า */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                {/* 7. ผู้จำหน่าย / เจ้าหนี้ */}
                <div className="sm:col-span-2 md:col-span-2 lg:col-span-2">
                  <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                    ผู้จำหน่าย / เจ้าหนี้ <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <Input
                      disabled
                      value={selectedCarItem.vendor_code}
                      className={`w-20 ${lockedInputClass}`}
                    />
                    <Input
                      disabled
                      value={selectedCarItem.vendor_name}
                      className={`flex-1 ${lockedInputClass}`}
                    />
                  </div>
                </div>

                {/* 8. เลขที่ใบสั่งซื้อ (P/O) */}
                <div>
                  <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                    เลขที่ใบสั่งซื้อ (P/O)
                  </label>
                  <Input
                    disabled
                    value={String(selectedCarItem.po_no)}
                    className={lockedInputClass}
                  />
                </div>

                {/* 9. วันที่สั่งซื้อ */}
                <div>
                  <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                    วันที่สั่งซื้อ
                  </label>
                  <Input
                    disabled
                    value={selectedCarItem.po_date_formatted || "-"}
                    className={lockedInputClass}
                  />
                </div>

                {/* 10. เลขที่ใบส่งของ / ใบกำกับภาษี */}
                <div>
                  <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                    เลขที่ใบส่งของ / ใบกำกับ <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    disabled={selectedCarItem.is_received}
                    maxLength={15}
                    value={formDeliveryNo}
                    onChange={(e) => setFormDeliveryNo(e.target.value)}
                    className="h-7 text-xs font-mono font-medium bg-white dark:bg-slate-800"
                  />
                </div>

                {/* 11. วันที่ใบส่งของ */}
                <div>
                  <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                    วันที่ใบส่งของ
                  </label>
                  <AS400DatePicker
                    disabled={selectedCarItem.is_received}
                    value={formDeliveryDate}
                    onChange={setFormDeliveryDate}
                    placeholder="DD/MM/YY"
                  />
                </div>
              </div>

              {/* Row 3: คลังสินค้าปลายทาง & บันทึกช่วยจำ */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                {/* 12. คลังสินค้าปลายทาง */}
                <div>
                  <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                    คลังสินค้าปลายทาง <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    disabled
                    value="GD1 — คลังรถยนต์ GD1"
                    className={lockedInputClass}
                  />
                </div>

                {/* 13. บันทึกช่วยจำ / หมายเหตุ */}
                <div className="sm:col-span-2 md:col-span-2 lg:col-span-5">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-slate-600 dark:text-slate-400 font-medium text-xs">
                      บันทึกช่วยจำ / หมายเหตุการตรวจรับ
                    </label>
                    <div className="flex items-center gap-1">
                      {["ตรวจรับรถสภาพสมบูรณ์", "เอกสารส่งมอบครบถ้วน", "ตรวจสอบเลขตัวถัง/เครื่องตรงตาม PO"].map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          disabled={selectedCarItem.is_received}
                          onClick={() => setFormNotes(chip)}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Input
                    disabled={selectedCarItem.is_received}
                    maxLength={50}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    className="h-7 text-xs bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
            </div>

            {/* ─────────────────────────────────────────────────────────────
                SECTION 2: รายการรถยนต์ในใบรับ (Vehicle Line Items Table & Summary)
            ───────────────────────────────────────────────────────────── */}
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden text-xs">
              <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
                <div className="flex items-center gap-2">
                  <Car className="h-4 w-4 text-blue-600" />
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    2. รายการรถยนต์ในใบรับ (Vehicle Line Items)
                  </span>
                  <Badge variant="secondary" className="text-[11px] font-mono">
                    1 รายการ
                  </Badge>
                </div>
              </div>

              <div className="overflow-x-auto">
                <Table className="text-xs border-collapse">
                  <TableHeader>
                    <TableRow className="bg-slate-100/75 dark:bg-slate-800/80 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      <TableHead className="w-10 text-center px-2 py-2">ลำดับ</TableHead>
                      <TableHead className="w-28 px-2 py-2">รหัสสินค้า</TableHead>
                      <TableHead className="min-w-[180px] px-2 py-2">ชื่อรุ่นสินค้า / รายละเอียด</TableHead>
                      <TableHead className="w-20 text-center px-2 py-2">รหัสสี</TableHead>
                      <TableHead className="min-w-[150px] px-2 py-2">คัสซี / เลขตัวถัง</TableHead>
                      <TableHead className="w-28 px-2 py-2">เลขเครื่องยนต์</TableHead>
                      <TableHead className="w-16 text-right px-2 py-2">จำนวนสั่ง</TableHead>
                      <TableHead className="w-16 text-right px-2 py-2">จำนวนรับ</TableHead>
                      <TableHead className="w-24 text-right px-2 py-2">ราคา/หน่วย</TableHead>
                      <TableHead className="w-28 text-right px-2 py-2 font-bold">จำนวนเงิน (บาท)</TableHead>
                      <TableHead className="w-16 text-center px-2 py-2">คลัง</TableHead>
                      <TableHead className="w-24 text-center px-2 py-2">สถานะ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                      <TableHead className="text-center font-mono text-slate-500 py-2">1</TableHead>
                      <TableCell className="font-mono font-bold text-red-700 dark:text-red-400 py-2">
                        {selectedCarItem.model_code}
                      </TableCell>
                      <TableCell className="font-medium text-slate-800 dark:text-slate-200 py-2">
                        {selectedCarItem.model_name}
                      </TableCell>
                      <TableCell className="text-center font-mono py-2">
                        {selectedCarItem.color_code || "-"}
                      </TableCell>
                      <TableCell className="font-mono font-bold text-blue-600 dark:text-blue-400 py-2">
                        {selectedCarItem.chassis_no}
                      </TableCell>
                      <TableCell className="font-mono text-slate-700 dark:text-slate-300 py-2">
                        {selectedCarItem.engine_no || "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono py-2">
                        1
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-emerald-600 py-2">
                        1
                      </TableCell>
                      <TableCell className="text-right font-mono py-2">
                        {formatCurrency(selectedCarItem.unit_cost)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100 py-2">
                        {formatCurrency(selectedCarItem.unit_cost)}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-indigo-600 py-2">
                        GD1
                      </TableCell>
                      <TableCell className="text-center py-2">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] font-bold px-2 py-0.5",
                            selectedCarItem.is_received
                              ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40"
                              : "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40"
                          )}
                        >
                          {selectedCarItem.is_received ? "ตรวจรับแล้ว" : "รอดำเนินการ"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              {/* Totals Summary Footer matching APM110 / APM140 */}
              <div className="bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 p-4">
                <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                  {/* Thai Baht text on Left */}
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-600 dark:text-slate-400 text-xs">จำนวนเงินตัวอักษร:</span>
                    <span className="font-bold text-blue-700 dark:text-blue-300 text-xs sm:text-sm">
                      ( {thaiBahtText(Math.round(selectedCarItem.unit_cost * 1.07 * 100) / 100)} )
                    </span>
                  </div>

                  {/* 4 Summary Boxes on Right */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full md:w-auto text-xs">
                    <div className="flex flex-col gap-0.5 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                      <span className="text-[10px] text-slate-500">
                        มูลค่าสินค้าก่อนภาษี
                      </span>
                      <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                        {formatCurrency(selectedCarItem.unit_cost)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                      <span className="text-[10px] text-slate-500">
                        ส่วนลด
                      </span>
                      <span className="font-mono font-bold text-xs text-slate-500">
                        0.00
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                      <span className="text-[10px] text-slate-500">
                        ภาษีมูลค่าเพิ่ม (7%)
                      </span>
                      <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                        {formatCurrency(Math.round(selectedCarItem.unit_cost * 0.07 * 100) / 100)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5 p-2 rounded bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-right">
                      <span className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold">
                        รวมเงินทั้งสิ้น
                      </span>
                      <span className="font-mono font-bold text-xs text-blue-700 dark:text-blue-300">
                        {formatCurrency(Math.round(selectedCarItem.unit_cost * 1.07 * 100) / 100)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* Sticky Footer Bar for Screen 2 */}
          <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between shadow-lg">
            <div className="flex items-center gap-4 text-xs">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setViewMode("list")
                  setFeedbackMsg(null)
                }}
                className="h-8 text-xs gap-1.5"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                กลับหน้าเดิม
              </Button>
              <span className="text-slate-500 font-mono text-[11px] hidden sm:inline">
                Entry User : Admin : {formReceiptDate || "15/10/26"} | Edit User : - - : -
              </span>
            </div>

            <div className="flex items-center gap-2">
              {!selectedCarItem.is_received ? (
                <Button
                  size="sm"
                  onClick={handleReceiveCar}
                  disabled={submitting}
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium gap-1.5 shadow-sm"
                >
                  <Check className="h-3.5 w-3.5" />
                  {submitting ? "กำลังบันทึก..." : "บันทึกตรวจรับเข้าคลัง GD1 (Enter)"}
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="h-8 text-xs gap-1.5 text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  พิมพ์ใบรับรถยนต์ (PDF)
                </Button>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setViewMode("list")
                  setFeedbackMsg(null)
                }}
                className="h-8 text-xs gap-1.5"
              >
                ยกเลิก
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={handleExitF3}
                className="h-8 text-xs text-slate-600 hover:text-rose-600 gap-1.5"
              >
                ออก (F3)
              </Button>
            </div>
          </footer>
        </div>
      )}


      {/* ─────────────────────────────────────────────────────────────
          MODAL: AS/400 SCRN03 Receipt Voucher Confirmation Dialog
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isSuccessModalOpen} onOpenChange={setIsSuccessModalOpen}>
        <DialogContent showClose={false} className="max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-xs text-slate-900 dark:text-slate-100">
          <DialogHeader className="border-b pb-3 mb-4">
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-5 h-5" />
              <span>ตรวจรับรถยนต์เข้าคลัง GD1 สำเร็จ (APM135 / SCRN03)</span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded text-center">
              <span className="text-[11px] text-emerald-700 dark:text-emerald-300 block mb-1">
                เลขที่ใบรับสินค้า (RECEIPT VOUCHER NO.)
              </span>
              <span className="font-mono text-2xl font-black text-emerald-800 dark:text-emerald-200">
                #{lastReceiptVoucherNo}
              </span>
              <span className="text-[11px] text-slate-500 block mt-1 font-mono">
                รหัสเอกสาร: 611 · คลังปลายทาง: GD1
              </span>
            </div>

            <div className="space-y-1.5 border border-slate-200 dark:border-slate-800 p-3 rounded bg-slate-50 dark:bg-slate-900/50 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">เลขตัวถัง / แชสซี:</span>
                <span className="font-mono font-bold text-blue-600 dark:text-blue-400">{selectedCarItem?.chassis_no}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">รุ่นสินค้า:</span>
                <span className="font-semibold">{selectedCarItem?.model_code} - {selectedCarItem?.model_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">วันที่ตรวจรับ:</span>
                <span className="font-mono">{formReceiptDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">ราคาทุนตามบัญชี:</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {selectedCarItem ? formatCurrency(selectedCarItem.unit_cost) : "0.00"} บาท
                </span>
              </div>
            </div>
          </div>

          <DialogFooter className="mt-4 flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setIsSuccessModalOpen(false)
                setIsPrintModalOpen(true)
              }}
              className="h-7 text-xs text-indigo-600 border-indigo-200 hover:bg-indigo-50"
            >
              <Printer className="mr-1.5 h-3.5 w-3.5" />
              พิมพ์ใบรับรถยนต์ (PDF)
            </Button>

            <Button
              size="sm"
              onClick={() => {
                setIsSuccessModalOpen(false)
                setViewMode("list")
              }}
              className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium"
            >
              ตกลง / กลับสู่หน้ารายการ (Enter)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* ─────────────────────────────────────────────────────────────
          MODAL: พิมพ์ใบรับรถยนต์เข้าคลัง GD1 (Print Preview Modal per Rule 9: showClose={false})
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent showClose={false} className="max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-xs text-slate-900 dark:text-slate-100">
          <DialogHeader className="border-b pb-3 mb-4 flex flex-row items-center justify-between">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Printer className="w-4 h-4 text-indigo-600" />
              <span>พิมพ์ใบตรวจรับรถยนต์เข้าคลังสินค้า GD1 (RECEIPT VOUCHER) — APM135</span>
            </DialogTitle>
          </DialogHeader>

          {selectedCarItem && (
            <div className="border border-slate-300 dark:border-slate-700 p-6 rounded bg-slate-50/50 dark:bg-slate-950/50 space-y-4">
              {/* Header */}
              <div className="flex items-start justify-between border-b pb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                  <p className="text-slate-500 text-[11px]">99 หมู่ 1 ถ.สุขุมวิท ต.เนินพระ อ.เมืองระยอง จ.ระยอง 21000</p>
                  <p className="text-slate-500 text-[11px]">เลขประจำตัวผู้เสียภาษี: 0105536000123</p>
                </div>
                <div className="text-right">
                  <span className="inline-block px-3 py-1 bg-slate-800 text-white font-bold rounded text-xs tracking-wider">
                    ใบรับรถยนต์ (RECEIPT VOUCHER)
                  </span>
                  <p className="text-slate-500 text-[11px] mt-1 font-mono">คลังสินค้า: GD1</p>
                </div>
              </div>

              {/* Info Grid */}
              <div className="grid grid-cols-2 gap-4 bg-white dark:bg-slate-900 p-3 rounded border border-slate-200 dark:border-slate-800 text-[11px]">
                <div>
                  <p><span className="text-slate-500">เลขที่ใบรับของ:</span> <strong className="font-mono text-blue-600">#{selectedCarItem.receipt_no || lastReceiptVoucherNo || "-"}</strong></p>
                  <p><span className="text-slate-500">วันที่รับเข้า GD1:</span> <strong className="font-mono">{formReceiptDate || selectedCarItem.receipt_date_formatted}</strong></p>
                  <p><span className="text-slate-500">ผู้จำหน่าย:</span> <strong>{selectedCarItem.vendor_code} — {selectedCarItem.vendor_name}</strong></p>
                </div>
                <div>
                  <p><span className="text-slate-500">เลขที่ใบสั่งซื้อ (P/O):</span> <strong className="font-mono">{selectedCarItem.po_no}</strong></p>
                  <p><span className="text-slate-500">เลขที่ใบส่งของ:</span> <strong className="font-mono">{formDeliveryNo || selectedCarItem.invoice_ref || "-"}</strong></p>
                  <p><span className="text-slate-500">แผนก:</span> <strong className="font-mono">{formDeptCode}</strong></p>
                </div>
              </div>

              {/* Vehicle Table */}
              <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-100 dark:bg-slate-800 font-bold border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-2 w-10 text-center">#</th>
                      <th className="p-2">รุ่นสินค้า / รายละเอียด</th>
                      <th className="p-2">เลขตัวถัง / แชสซี</th>
                      <th className="p-2">เลขเครื่องยนต์</th>
                      <th className="p-2 text-center">สี</th>
                      <th className="p-2 text-center">คลัง</th>
                      <th className="p-2 text-right">จำนวน</th>
                      <th className="p-2 text-right">ราคาทุนตามบัญชี</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-100 dark:border-slate-800">
                      <td className="p-2 text-center font-mono">1</td>
                      <td className="p-2">
                        <div className="font-bold text-slate-900 dark:text-slate-100 font-mono">{selectedCarItem.model_code}</div>
                        <div className="text-slate-500 text-[10px]">{selectedCarItem.model_name}</div>
                      </td>
                      <td className="p-2 font-mono font-bold text-blue-700 dark:text-blue-400">{selectedCarItem.chassis_no}</td>
                      <td className="p-2 font-mono text-muted-foreground">{selectedCarItem.engine_no || "-"}</td>
                      <td className="p-2 text-center font-mono">{selectedCarItem.color_code || "-"}</td>
                      <td className="p-2 text-center font-mono font-semibold">GD1</td>
                      <td className="p-2 text-right font-mono font-bold">1 คัน</td>
                      <td className="p-2 text-right font-mono font-bold text-slate-900 dark:text-slate-100">{formatCurrency(selectedCarItem.unit_cost)} บาท</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Total Summary */}
              <div className="flex justify-between items-center bg-white dark:bg-slate-900 p-3 rounded border border-slate-200 dark:border-slate-800 text-[11px]">
                <div>
                  <span className="text-slate-500">จำนวนเงินตัวอักษร:</span>
                  <span className="ml-2 font-bold text-slate-800 dark:text-slate-200">({selectedCarItem.unit_cost > 0 ? thaiBahtText(selectedCarItem.unit_cost) : "ศูนย์บาทถ้วน"})</span>
                </div>
                <div className="text-right">
                  <span className="text-slate-500">ราคาทุนรวมทั้งสิ้น:</span>
                  <span className="ml-2 font-mono font-bold text-sm text-slate-900 dark:text-slate-100">{formatCurrency(selectedCarItem.unit_cost)} บาท</span>
                </div>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-8 pt-6 text-center text-[11px] text-slate-600 dark:text-slate-400">
                <div>
                  <div className="border-b border-dotted border-slate-400 pb-8"></div>
                  <p className="mt-2">ลงชื่อ ............................................................</p>
                  <p className="text-[10px] text-slate-500">ผู้ตรวจรับรถยนต์เข้าคลัง GD1</p>
                </div>
                <div>
                  <div className="border-b border-dotted border-slate-400 pb-8"></div>
                  <p className="mt-2">ลงชื่อ ............................................................</p>
                  <p className="text-[10px] text-slate-500">ผู้มีอำนาจลงนาม / หัวหน้าแผนก</p>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="mt-4 flex items-center justify-between">
            <span className="text-[11px] text-slate-500">กด Ctrl+P เพื่อพิมพ์ออกเครื่องพิมพ์</span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsPrintModalOpen(false)}
                className="h-7 text-xs"
              >
                ปิดหน้าต่าง
              </Button>
              <Button
                size="sm"
                onClick={() => window.print()}
                className="h-7 text-xs gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                <Printer className="w-3.5 h-3.5" />
                สั่งพิมพ์ (Print)
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  )
}
