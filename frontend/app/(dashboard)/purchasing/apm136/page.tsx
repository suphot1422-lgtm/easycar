"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Wrench,
  Search,
  RefreshCw,
  Printer,
  Download,
  Plus,
  Eye,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Building2,
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Warehouse,
  Car,
  Sparkles,
  ShieldCheck
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

// ── Types ─────────────────────────────────────────────────────────────

interface ExpenseOrderItem {
  status: string
  company_code: string
  branch_code: string
  department_code: string
  po_doc_code: string
  po_no: number
  seq_no: number
  po_date: number
  po_date_formatted: string
  vendor_code: string
  vendor_name: string
  chassis_no: string
  product_code: string
  product_name: string
  engine_no: string
  warehouse_code: string
  ordered_qty: number
  received_qty: number
  unit_cost: number
  total_amount: number
  receipt_flag: string
  receipt_no?: number | null
  actual_receipt_date?: number | null
  receipt_date_formatted: string
  invoice_no?: string
  invoice_date?: number
  invoice_date_formatted?: string
  is_received: boolean
  expense_category: string
}

export default function APM136Page() {
  const router = useRouter()

  // ── View Mode: "list" (Screen 1) vs "detail" (Screen 2) ─────────────
  const [viewMode, setViewMode] = useState<"list" | "detail">("list")
  const [loading, setLoading] = useState(false)
  const [orders, setOrders] = useState<ExpenseOrderItem[]>([])
  const [totalCount, setTotalCount] = useState<number>(0)
  const [totalAmountSum, setTotalAmountSum] = useState<number>(0)
  const [pendingCount, setPendingCount] = useState<number>(0)
  const [receivedCount, setReceivedCount] = useState<number>(0)

  const [selectedPoNo, setSelectedPoNo] = useState<number | null>(null)
  const [selectedSeqNo, setSelectedSeqNo] = useState<number>(1)
  const [selectedItem, setSelectedItem] = useState<ExpenseOrderItem | null>(null)

  // Filters (AS/400 Standard)
  const [filterExpenseType, setFilterExpenseType] = useState<string>("ALL")
  const [filterReceiptStatus, setFilterReceiptStatus] = useState<string>("ALL")
  const [filterCompany, setFilterCompany] = useState<string>("99")
  const [filterBranch, setFilterBranch] = useState<string>("00")
  const [filterDateFrom, setFilterDateFrom] = useState<string>("")
  const [filterDateTo, setFilterDateTo] = useState<string>("")
  const [filterSearch, setFilterSearch] = useState<string>("")

  // Pagination (Rule 12 Standard: 10 rows per page)
  const [page, setPage] = useState<number>(1)
  const pageSize = 10

  // Form State (Screen 2: Detail / Receive Special Expense into GD1 / Voucher 614)
  const [formReceiptDate, setFormReceiptDate] = useState("")
  const [formDeliveryNo, setFormDeliveryNo] = useState("")
  const [formDeliveryDate, setFormDeliveryDate] = useState("")
  const [formDeptCode, setFormDeptCode] = useState("01")
  const [formNotes, setFormNotes] = useState("")

  // Modals & Feedback
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "success" | "error"; text: string } | null>(null)

  // ── DATA FETCHING (BIKOM3 + BIKOT3 + BIKVM1 + BIKOM4) ───────────────
  const fetchOrders = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (filterExpenseType !== "ALL") params.append("expense_type", filterExpenseType)
      if (filterReceiptStatus !== "ALL") params.append("receipt_status", filterReceiptStatus)
      if (filterCompany !== "ALL") params.append("company_code", filterCompany)
      if (filterBranch !== "ALL") params.append("branch_code", filterBranch)
      if (filterDateFrom) params.append("date_from", filterDateFrom)
      if (filterDateTo) params.append("date_to", filterDateTo)
      if (filterSearch) params.append("search", filterSearch)
      params.append("limit", "1000")

      const res = await fetch(`${API_BASE}/api/purchasing/apm136/orders?${params.toString()}`)
      if (res.ok) {
        const json = await res.json()
        if (json.success && Array.isArray(json.orders)) {
          setOrders(json.orders)
          setTotalCount(json.summary?.total_orders ?? json.total ?? json.orders.length)
          setTotalAmountSum(json.summary?.total_amount ?? 0)
          setPendingCount(json.summary?.pending_count ?? 0)
          setReceivedCount(json.summary?.received_count ?? 0)

          if (json.orders.length > 0) {
            setSelectedPoNo(json.orders[0].po_no)
            setSelectedSeqNo(json.orders[0].seq_no)
            setSelectedItem(json.orders[0])
          }
        }
      }
    } catch (err) {
      console.error("Error fetching APM136 orders:", err)
    } finally {
      setLoading(false)
    }
  }, [
    filterExpenseType,
    filterReceiptStatus,
    filterCompany,
    filterBranch,
    filterDateFrom,
    filterDateTo,
    filterSearch
  ])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  // Pagination slice (10 rows per page per Rule 12)
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * pageSize
    return orders.slice(start, start + pageSize)
  }, [orders, page, pageSize])

  const totalPages = Math.max(1, Math.ceil(orders.length / pageSize))

  // ── HANDLERS ────────────────────────────────────────────────────────
  const handleOpenDetail = (item: ExpenseOrderItem) => {
    setSelectedPoNo(item.po_no)
    setSelectedSeqNo(item.seq_no)
    setSelectedItem(item)

    const today = new Date()
    const yy = String(today.getFullYear()).slice(-2)
    const mm = String(today.getMonth() + 1).padStart(2, "0")
    const dd = String(today.getDate()).padStart(2, "0")
    const todayStr = `${dd}/${mm}/${yy}`

    setFormReceiptDate(item.receipt_date_formatted !== "-" ? item.receipt_date_formatted : todayStr)
    setFormDeliveryNo(item.invoice_no || "")
    setFormDeliveryDate(item.po_date_formatted || todayStr)
    setFormDeptCode(item.department_code || "01")
    setFormNotes("")
    setFeedbackMsg(null)
    setViewMode("detail")
  }

  // Receive Expense Order into GD1 (Doc Code 614)
  const handleReceiveExpense = useCallback(async () => {
    if (!selectedItem) return
    if (!formReceiptDate.trim()) {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุวันที่รับบริการเข้าคลัง GD1" })
      return
    }

    setSubmitting(true)
    setFeedbackMsg(null)

    try {
      const payload = {
        po_no: selectedItem.po_no,
        seq_no: selectedItem.seq_no,
        receipt_date: formReceiptDate.trim(),
        invoice_no: formDeliveryNo.trim(),
        invoice_date: formDeliveryDate.trim(),
        warehouse_code: "GD1",
        department_code: formDeptCode,
        notes: formNotes.trim(),
      }

      const res = await fetch(`${API_BASE}/api/purchasing/apm136/receive`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      const json = await res.json()
      if (res.ok && json.success) {
        setFeedbackMsg({
          type: "success",
          text: `บันทึกรับค่าบริการเข้าคลัง GD1 สำเร็จ — เลขที่ใบรับ R.V. #${json.receipt_no}`
        })
        fetchOrders()
        setSelectedItem(prev => prev ? {
          ...prev,
          is_received: true,
          receipt_no: json.receipt_no,
          receipt_date_formatted: formReceiptDate.trim(),
        } : null)
      } else {
        setFeedbackMsg({ type: "error", text: json.detail || "เกิดข้อผิดพลาดในการบันทึกตรวจรับ" })
      }
    } catch (err: any) {
      setFeedbackMsg({ type: "error", text: err.message || "เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์" })
    } finally {
      setSubmitting(false)
    }
  }, [selectedItem, formReceiptDate, formDeliveryNo, formDeliveryDate, formDeptCode, formNotes, fetchOrders])

  // ── KEYBOARD SHORTCUTS ──────────────────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        if (selectedItem) handleOpenDetail(selectedItem)
      } else if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "detail") {
          setViewMode("list")
        } else {
          router.push("/purchasing")
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "list") {
          fetchOrders()
        }
      } else if (e.key === "F10") {
        e.preventDefault()
        if (viewMode === "detail" && !selectedItem?.is_received && !submitting) {
          handleReceiveExpense()
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "detail") {
          setViewMode("list")
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [viewMode, selectedItem, submitting, handleReceiveExpense, fetchOrders, router])

  // Export Excel
  const handleExportCsv = () => {
    const headers = [
      "สถานะการรับ",
      "ประเภทบริการ",
      "เลขที่ PO",
      "ลำดับ",
      "วันที่สั่งซื้อ",
      "รหัสผู้ขาย",
      "ชื่อผู้จำหน่าย / เจ้าหนี้",
      "รหัสบริการ/สินค้า",
      "เลขตัวถัง / แชสซี",
      "เลขเครื่องยนต์",
      "จำนวน",
      "ราคาต่อหน่วย",
      "มูลค่ารวม",
      "เลขที่ใบรับ (R.V. 614)",
      "วันที่รับบริการ"
    ]

    const rows = orders.map(r => [
      r.is_received ? "รับเข้าคลังแล้ว" : "ค้างรับบริการ",
      r.expense_category,
      r.po_no,
      r.seq_no,
      r.po_date_formatted,
      r.vendor_code,
      r.vendor_name,
      r.product_code,
      r.chassis_no,
      r.engine_no || "-",
      r.ordered_qty,
      r.unit_cost,
      r.total_amount,
      r.receipt_no ? `#${r.receipt_no}` : "-",
      r.receipt_date_formatted || "-"
    ])

    exportReportToExcel({
      reportCode: "APM136",
      reportTitle: "ออกใบรับของค่าพ่นกันสนิม/ล้างรถ (iszdta.BIKOM3 & BIKOM4)",
      params: {
        "ประเภทบริการ": filterExpenseType,
        "สถานะการรับ": filterReceiptStatus,
        "บริษัท": filterCompany,
        "สาขา": filterBranch,
      },
      headers,
      rows,
      summary: {
        "จำนวนรายการทั้งหมด": `${orders.length} รายการ`,
        "ค้างรับบริการ": `${pendingCount} รายการ`,
        "รับเข้าคลังแล้ว": `${receivedCount} รายการ`,
        "มูลค่ารวมทั้งสิ้น": `${formatCurrency(totalAmountSum)} บาท`,
      }
    })
  }

  return (
    <div className={`flex flex-col ${viewMode === "list" ? "h-full overflow-hidden" : "min-h-screen pb-24"} bg-slate-50 dark:bg-slate-950 font-sans`}>
      
      {/* ─────────────────────────────────────────────────────────────
          SCREEN 1: ผังรายการใบสั่งซื้อค่าพ่นกันสนิม/ล้างรถ (Bounded Viewport & Locked Footer per Rule 12)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          
          {/* Top Title / Breadcrumb (shrink-0) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-amber-600/10 text-amber-600 rounded">
                <Wrench className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground tracking-tight">
                    เลือกใบสั่งซื้อ - ออกใบรับของค่าพ่นกันสนิม/ล้างรถ (APM136 — Issue R.V. Other)
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] text-amber-600 bg-amber-500/10 border-amber-500/30">
                    APM136
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{totalCount.toLocaleString()}</strong> รายการ · ค้างรับบริการ <strong className="font-mono text-amber-600 dark:text-amber-400">{pendingCount.toLocaleString()}</strong> รายการ · รับเข้าคลังแล้ว <strong className="font-mono text-emerald-600 dark:text-emerald-400">{receivedCount.toLocaleString()}</strong> รายการ · มูลค่ารวม <strong className="font-mono text-foreground">{formatCurrency(totalAmountSum)}</strong> บาท
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={() => selectedItem && handleOpenDetail(selectedItem)}
                disabled={!selectedItem}
                className="bg-blue-600 hover:bg-blue-700 text-white font-medium flex items-center gap-1.5 shadow-xs text-xs h-7"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ ตรวจรับค่าบริการ (F1)</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchOrders}
                disabled={loading}
                className="flex items-center gap-1 text-slate-600 dark:text-slate-300 text-xs h-7"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
                <span>รีเฟรช (F5)</span>
              </Button>
            </div>
          </div>

          {/* Filter Panel (shrink-0) */}
          <div className="bg-card border-b border-border p-2.5 text-xs shrink-0">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 mb-2">
              {/* ประเภทบริการ (AS/400 TYPE#) */}
              <div className="flex items-center gap-2">
                <span className="w-20 font-medium text-muted-foreground text-right shrink-0">ประเภทบริการ</span>
                <select
                  value={filterExpenseType}
                  onChange={(e) => { setFilterExpenseType(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-amber-500 font-semibold"
                >
                  <option value="ALL">ทุกประเภทบริการ (ALL)</option>
                  <option value="1">1 — ค่าพ่นกันสนิม (Rust Proofing)</option>
                  <option value="2">2 — ค่าล้างรถ (Car Wash)</option>
                  <option value="OTHER">OTHER — ค่าใช้จ่าย/อุปกรณ์พิเศษ</option>
                </select>
              </div>

              {/* สถานะการรับ */}
              <div className="flex items-center gap-2">
                <span className="w-20 font-medium text-muted-foreground text-right shrink-0">สถานะการรับ</span>
                <select
                  value={filterReceiptStatus}
                  onChange={(e) => { setFilterReceiptStatus(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-amber-500"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="PENDING">ค้างรับบริการ (Pending)</option>
                  <option value="RECEIVED">รับเข้าคลังแล้ว (Received)</option>
                </select>
              </div>

              {/* บริษัท (Rule 5: Thai name always) */}
              <div className="flex items-center gap-2">
                <span className="w-12 font-medium text-muted-foreground text-right shrink-0">บริษัท</span>
                <select
                  value={filterCompany}
                  onChange={(e) => { setFilterCompany(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-amber-500"
                >
                  <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
                  <option value="88">88 — อีซูซุอันดามันเซลส์</option>
                  <option value="ALL">ทุกบริษัท (ALL)</option>
                </select>
              </div>

              {/* สาขา (Rule 5: Thai name always) */}
              <div className="flex items-center gap-2">
                <span className="w-12 font-medium text-muted-foreground text-right shrink-0">สาขา</span>
                <select
                  value={filterBranch}
                  onChange={(e) => { setFilterBranch(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-amber-500"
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
                    placeholder="จาก วันที่"
                  />
                </div>
                <span className="text-muted-foreground shrink-0">ถึง</span>
                <div className="w-32">
                  <AS400DatePicker
                    value={filterDateTo}
                    onChange={(v) => { setFilterDateTo(v); setPage(1) }}
                    placeholder="ถึง วันที่"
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
                    placeholder="เลขที่ PO, แชสซี, รหัสบริการ, ผู้ขาย, เลขที่ใบรับ..."
                    className="pl-8 text-xs bg-background border-border h-7"
                  />
                </div>
                {(filterExpenseType !== "ALL" || filterReceiptStatus !== "ALL" || filterDateFrom || filterDateTo || filterSearch) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setFilterExpenseType("ALL")
                      setFilterReceiptStatus("ALL")
                      setFilterDateFrom("")
                      setFilterDateTo("")
                      setFilterSearch("")
                      setPage(1)
                    }}
                    className="h-7 text-xs text-amber-600 hover:text-amber-700 px-2"
                  >
                    ล้างตัวกรอง
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Main Data Table (flex-1 overflow-auto) */}
          <div className="flex-1 overflow-auto border-b border-border bg-card shadow-inner">
            <Table className="text-xs w-full border-collapse">
              <TableHeader className="sticky top-0 z-10 bg-muted/95 backdrop-blur shadow-xs border-b border-border">
                <TableRow className="h-7 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-bold">#</TableHead>
                  <TableHead className="w-24 text-center font-bold">สถานะการรับ</TableHead>
                  <TableHead className="w-32 font-bold">ประเภทบริการ</TableHead>
                  <TableHead className="w-20 text-center font-bold font-mono">เลขที่ PO</TableHead>
                  <TableHead className="w-12 text-center font-bold font-mono">ลำดับ</TableHead>
                  <TableHead className="w-20 text-center font-bold font-mono">วันที่สั่งซื้อ</TableHead>
                  <TableHead className="w-20 text-center font-bold font-mono">รหัสผู้ขาย</TableHead>
                  <TableHead className="min-w-[160px] font-bold">ชื่อผู้จำหน่าย / เจ้าหนี้</TableHead>
                  <TableHead className="w-28 font-bold font-mono">รหัสบริการ/สินค้า</TableHead>
                  <TableHead className="w-32 font-bold font-mono">เลขตัวถัง / แชสซี</TableHead>
                  <TableHead className="w-24 font-mono">เลขเครื่องยนต์</TableHead>
                  <TableHead className="w-14 text-right font-bold font-mono">จำนวน</TableHead>
                  <TableHead className="w-24 text-right font-bold font-mono">ราคาต่อหน่วย</TableHead>
                  <TableHead className="w-24 text-right font-bold font-mono text-foreground">มูลค่ารวม</TableHead>
                  <TableHead className="w-24 text-center font-bold font-mono text-blue-700 dark:text-blue-400">เลขที่ใบรับ (R.V.)</TableHead>
                  <TableHead className="w-24 text-center font-mono">วันที่รับบริการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={16} className="text-center py-16 text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin text-amber-500" />
                        <span>กำลังดึงข้อมูลใบสั่งซื้อค่าพ่นกันสนิม/ล้างรถ...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedOrders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={16} className="text-center py-12 text-muted-foreground">
                      ไม่พบข้อมูลใบสั่งซื้อค่าบริการตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedOrders.map((item, idx) => {
                    const isSelected = selectedPoNo === item.po_no && selectedSeqNo === item.seq_no
                    return (
                      <TableRow
                        key={`m3-${item.po_no}-${item.seq_no}`}
                        onClick={() => {
                          setSelectedPoNo(item.po_no)
                          setSelectedSeqNo(item.seq_no)
                          setSelectedItem(item)
                        }}
                        onDoubleClick={() => handleOpenDetail(item)}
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
                            {item.is_received ? "รับเข้าคลังแล้ว" : "ค้างรับบริการ"}
                          </Badge>
                        </TableCell>

                        {/* Expense Category */}
                        <TableCell className="py-1">
                          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${
                            item.expense_category.includes("พ่นกันสนิม")
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                              : item.expense_category.includes("ล้างรถ")
                              ? "bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300"
                              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          }`}>
                            {item.expense_category}
                          </span>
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
                        <TableCell className="py-1 text-foreground truncate max-w-[160px]">
                          {item.vendor_name || "-"}
                        </TableCell>

                        {/* Product Code */}
                        <TableCell className="font-mono font-semibold text-foreground py-1">
                          {item.product_code}
                        </TableCell>

                        {/* Chassis No */}
                        <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400 py-1 text-[11px] truncate max-w-[140px]">
                          {item.chassis_no}
                        </TableCell>

                        {/* Engine No */}
                        <TableCell className="font-mono text-muted-foreground py-1 text-[11px] truncate max-w-[100px]">
                          {item.engine_no || "-"}
                        </TableCell>

                        {/* Ordered Qty */}
                        <TableCell className="text-right font-mono py-1">
                          {item.ordered_qty}
                        </TableCell>

                        {/* Unit Cost */}
                        <TableCell className="text-right font-mono font-medium py-1">
                          {formatCurrency(item.unit_cost)}
                        </TableCell>

                        {/* Total Amount */}
                        <TableCell className="text-right font-mono font-bold py-1 text-foreground">
                          {formatCurrency(item.total_amount)}
                        </TableCell>

                        {/* Receipt Voucher No (614) */}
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

          {/* Footer — Pinned Action Bar & Pagination (shrink-0 per Rule 12) */}
          <div className="border-t bg-muted/5 shrink-0">
            {/* Pagination Row */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">
                  ทั้งหมด: <strong className="text-foreground font-mono">{orders.length.toLocaleString()}</strong> รายการ (แสดงหน้าละ {pageSize} แถว)
                  <span className="ml-2 text-muted-foreground">
                    · ค้างรับบริการ <strong className="text-amber-600 dark:text-amber-400 font-mono">{pendingCount.toLocaleString()}</strong> รายการ
                  </span>
                  <span className="ml-2 text-muted-foreground">
                    · รับเข้าคลังแล้ว <strong className="text-emerald-600 dark:text-emerald-400 font-mono">{receivedCount.toLocaleString()}</strong> รายการ
                  </span>
                  {totalAmountSum > 0 && (
                    <span className="ml-2 text-muted-foreground font-mono">
                      · มูลค่ารวม <strong className="text-foreground">{formatCurrency(totalAmountSum)}</strong> บาท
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

            {/* Function Keys Row */}
            <div className="flex items-center gap-2 px-3 py-2">
              <Button
                size="sm"
                disabled={!selectedItem}
                onClick={() => selectedItem && handleOpenDetail(selectedItem)}
                className="h-7 text-[11px] px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs"
              >
                <Plus className="mr-1 h-3.5 w-3.5" /> + ตรวจรับค่าบริการ (F1)
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={!selectedItem}
                onClick={() => selectedItem && handleOpenDetail(selectedItem)}
                className="h-7 text-[11px] px-2.5"
              >
                <Eye className="mr-1 h-3 w-3 text-slate-500" /> แก้ไข/ดูรายละเอียด (F5)
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={!selectedItem?.is_received}
                onClick={() => setIsPrintModalOpen(true)}
                className="h-7 text-[11px] px-2.5 text-indigo-700 dark:text-indigo-400 border-indigo-200 hover:bg-indigo-50"
              >
                <Printer className="mr-1 h-3 w-3 text-indigo-500" /> พิมพ์เอกสาร (PDF)
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                className="h-7 text-[11px] px-2.5 text-emerald-700 dark:text-emerald-400 border-emerald-200 hover:bg-emerald-50"
              >
                <Download className="mr-1 h-3 w-3" /> ส่งออก Excel (.csv)
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={fetchOrders}
                className="h-7 text-[11px] px-2.5"
              >
                <RefreshCw className={`mr-1 h-3 w-3 ${loading ? "animate-spin" : ""}`} /> รีเฟรช (F5)
              </Button>

              <span className="text-[11px] text-muted-foreground ml-2 hidden lg:inline">
                (ดับเบิลคลิกแถวในตารางเพื่อดูรายละเอียด / ตรวจรับค่าบริการ)
              </span>

              <div className="flex-1" />

              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => router.push("/purchasing")}
              >
                <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}


      {/* ─────────────────────────────────────────────────────────────
          SCREEN 2: หน้าบันทึกตรวจรับค่าบริการ/พ่นกันสนิม/ล้างรถ (Detail & Entry View)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "detail" && selectedItem && (
        <div className="flex-1 p-4 max-w-[1400px] w-full mx-auto space-y-4">
          
          {/* Top Bar with Return Action */}
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-8 text-xs gap-1.5"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                ย้อนกลับหน้ารายการ (F12)
              </Button>
              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                  {selectedItem.is_received
                    ? `รายละเอียดการรับค่าบริการ/พ่นกันสนิม #${selectedItem.receipt_no}`
                    : `บันทึกตรวจรับค่าบริการ/พ่นกันสนิม/ล้างรถ (PO #${selectedItem.po_no})`}
                </span>
                <Badge variant="outline" className="text-[11px] font-mono text-amber-600 bg-amber-500/10 border-amber-500/30">
                  APM136
                </Badge>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {selectedItem.is_received && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="h-8 text-xs gap-1.5 text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  พิมพ์ใบรับของ (PDF)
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

          {/* Form Box 1: Organization & Document Info */}
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-4 text-xs">
            <div className="font-semibold text-slate-800 dark:text-slate-200 border-b pb-2 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-amber-600" />
              ข้อมูลสังกัดและเอกสารรับบริการ (AS/400 Voucher 614)
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* Company */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">บริษัท:</label>
                <Input
                  disabled
                  value="99 — บ.ระยองอีซูซุเซลส์ จก."
                  className="h-8 text-xs bg-slate-50 dark:bg-slate-800/60 font-semibold"
                />
              </div>

              {/* Branch */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">สาขา:</label>
                <Input
                  disabled
                  value="00 — สำนักงานใหญ่"
                  className="h-8 text-xs bg-slate-50 dark:bg-slate-800/60 font-semibold"
                />
              </div>

              {/* Document Code */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">รหัสเอกสารการรับ:</label>
                <Input
                  disabled
                  value="614 — ใบรับของค่าพ่นกันสนิม/ล้างรถ"
                  className="h-8 text-xs bg-slate-50 dark:bg-slate-800/60 font-medium"
                />
              </div>

              {/* Expense Category / Type */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">ประเภทบริการ (AS/400 Type):</label>
                <Input
                  disabled
                  value={selectedItem.expense_category}
                  className="h-8 text-xs bg-slate-50 dark:bg-slate-800/60 font-bold text-amber-700 dark:text-amber-400"
                />
              </div>
            </div>
          </div>

          {/* Form Box 2: PO & Vehicle Details (Primary Keys locked in dark red bold) */}
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-4 text-xs">
            <div className="font-semibold text-slate-800 dark:text-slate-200 border-b pb-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Car className="h-4 w-4 text-blue-600" />
                <span>ข้อมูลใบสั่งซื้อและรายละเอียดบริการ/รถยนต์</span>
              </div>
              <Badge
                variant="outline"
                className={`text-[10px] font-bold px-2 py-0.5 ${
                  selectedItem.is_received
                    ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40"
                    : "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40"
                }`}
              >
                {selectedItem.is_received ? "รับเข้าคลังแล้ว" : "รอดำเนินการรับบริการ"}
              </Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* PO No */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">เลขที่ใบสั่งซื้อ (P/O):</label>
                <Input
                  disabled
                  value={String(selectedItem.po_no)}
                  className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/60 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>

              {/* PO Date */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">วันที่สั่งซื้อ:</label>
                <Input
                  disabled
                  value={selectedItem.po_date_formatted || "-"}
                  className="h-8 text-xs font-mono bg-slate-50 dark:bg-slate-800/60"
                />
              </div>

              {/* Vendor */}
              <div className="md:col-span-2">
                <label className="text-slate-500 font-medium block mb-1">ผู้จำหน่าย / เจ้าหนี้:</label>
                <Input
                  disabled
                  value={`${selectedItem.vendor_code} — ${selectedItem.vendor_name || "บจก. ผู้ให้บริการ"}`}
                  className="h-8 text-xs bg-slate-50 dark:bg-slate-800/60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* Chassis No (Primary Key) */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">เลขตัวถัง / แชสซี:</label>
                <Input
                  disabled
                  value={selectedItem.chassis_no}
                  className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/60 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>

              {/* Engine No */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">เลขเครื่องยนต์:</label>
                <Input
                  disabled
                  value={selectedItem.engine_no || "-"}
                  className="h-8 text-xs font-mono bg-slate-50 dark:bg-slate-800/60"
                />
              </div>

              {/* Service / Product Code */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">รหัสบริการ / สินค้า:</label>
                <Input
                  disabled
                  value={selectedItem.product_code}
                  className="h-8 text-xs font-mono font-semibold bg-slate-50 dark:bg-slate-800/60"
                />
              </div>

              {/* Warehouse */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">คลังสินค้า:</label>
                <Input
                  disabled
                  value={selectedItem.warehouse_code || "GD1"}
                  className="h-8 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-800/60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* Qty */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">จำนวน:</label>
                <Input
                  disabled
                  value={`${selectedItem.ordered_qty} รายการ`}
                  className="h-8 text-xs font-mono font-bold text-center bg-slate-50 dark:bg-slate-800/60 text-emerald-600"
                />
              </div>

              {/* Unit Cost */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">ราคาต่อหน่วย:</label>
                <Input
                  disabled
                  value={`${formatCurrency(selectedItem.unit_cost)} บาท`}
                  className="h-8 text-xs font-mono font-bold text-right bg-slate-50 dark:bg-slate-800/60"
                />
              </div>

              {/* Total Amount */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">ราคารวมทั้งสิ้น:</label>
                <Input
                  disabled
                  value={`${formatCurrency(selectedItem.total_amount)} บาท`}
                  className="h-8 text-xs font-mono font-bold text-right bg-slate-50 dark:bg-slate-800/60 text-slate-800 dark:text-slate-200"
                />
              </div>

              {/* Receipt Voucher No (614) */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">เลขที่ใบรับของ (R.V. 614):</label>
                <Input
                  disabled
                  value={selectedItem.receipt_no ? `#${selectedItem.receipt_no}` : "(ระบบจะออกให้อัตโนมัติ)"}
                  className="h-8 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 bg-slate-50 dark:bg-slate-800/60 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>
            </div>
          </div>

          {/* Form Box 3: Goods Receipt Entry into GD1 */}
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-4 text-xs">
            <div className="font-semibold text-slate-800 dark:text-slate-200 border-b pb-2 flex items-center gap-2">
              <FileText className="h-4 w-4 text-emerald-600" />
              บันทึกการตรวจรับค่าบริการเข้าคลัง GD1
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* Receipt Date */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">วันที่ตรวจรับเข้า GD1:</label>
                <AS400DatePicker
                  disabled={selectedItem.is_received}
                  value={formReceiptDate}
                  onChange={setFormReceiptDate}
                  placeholder="DD/MM/YY"
                />
              </div>

              {/* Delivery No / Invoice */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">เลขที่ใบส่งของ / ใบกำกับภาษี:</label>
                <Input
                  disabled={selectedItem.is_received}
                  maxLength={15}
                  value={formDeliveryNo}
                  onChange={(e) => setFormDeliveryNo(e.target.value)}
                  className="h-8 text-xs font-mono"
                />
              </div>

              {/* Delivery Date */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">วันที่ใบส่งของ:</label>
                <AS400DatePicker
                  disabled={selectedItem.is_received}
                  value={formDeliveryDate}
                  onChange={setFormDeliveryDate}
                  placeholder="DD/MM/YY"
                />
              </div>

              {/* Department */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">แผนกตรวจรับ:</label>
                <select
                  disabled={selectedItem.is_received}
                  value={formDeptCode}
                  onChange={(e) => setFormDeptCode(e.target.value)}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <option value="01">01 — แผนกจัดซื้อ / คลังพัสดุ</option>
                  <option value="11">11 — แผนกรถยนต์ใหม่ (GDI)</option>
                  <option value="10">10 — แผนกขายรถยนต์</option>
                  <option value="21">21 — แผนกบริการและอะไหล่</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-slate-500 font-medium block mb-1">บันทึกช่วยจำ / หมายเหตุ:</label>
              <Input
                disabled={selectedItem.is_received}
                maxLength={40}
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
          </div>

          {/* Bottom Action Bar */}
          <div className="flex items-center justify-between pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewMode("list")}
              className="h-8 text-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              ย้อนกลับ (F12)
            </Button>

            <div className="flex items-center gap-2">
              {!selectedItem.is_received ? (
                <Button
                  size="sm"
                  onClick={handleReceiveExpense}
                  disabled={submitting}
                  className="h-8 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
                >
                  <Check className="h-3.5 w-3.5" />
                  {submitting ? "กำลังบันทึก..." : "บันทึกตรวจรับบริการเข้าคลัง GD1 (F10)"}
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="h-8 text-xs gap-1.5 text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  พิมพ์ใบรับของ (PDF)
                </Button>
              )}
            </div>
          </div>
        </div>
      )}


      {/* ─────────────────────────────────────────────────────────────
          MODAL: พิมพ์ใบรับค่าบริการเข้าคลัง GD1 (Print Preview Modal per Rule 9: showClose={false})
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent showClose={false} className="max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-xs text-slate-900 dark:text-slate-100">
          <DialogHeader className="border-b pb-3 mb-4 flex flex-row items-center justify-between">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Printer className="w-4 h-4 text-indigo-600" />
              <span>พิมพ์ใบตรวจรับค่าบริการ/พ่นกันสนิม/ล้างรถ (RECEIPT VOUCHER 614) — APM136</span>
            </DialogTitle>
          </DialogHeader>

          {selectedItem && (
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
                    ใบรับของค่าบริการ (VOUCHER 614)
                  </span>
                  <p className="text-slate-500 text-[11px] mt-1 font-mono">ประเภท: {selectedItem.expense_category}</p>
                </div>
              </div>

              {/* Info Grid */}
              <div className="grid grid-cols-2 gap-4 bg-white dark:bg-slate-900 p-3 rounded border border-slate-200 dark:border-slate-800 text-[11px]">
                <div>
                  <p><span className="text-slate-500">เลขที่ใบรับของ:</span> <strong className="font-mono text-blue-600">#{selectedItem.receipt_no || "-"}</strong></p>
                  <p><span className="text-slate-500">วันที่รับบริการ:</span> <strong className="font-mono">{formReceiptDate || selectedItem.receipt_date_formatted}</strong></p>
                  <p><span className="text-slate-500">ผู้จำหน่าย:</span> <strong>{selectedItem.vendor_code} — {selectedItem.vendor_name}</strong></p>
                </div>
                <div>
                  <p><span className="text-slate-500">เลขที่ใบสั่งซื้อ (P/O):</span> <strong className="font-mono">{selectedItem.po_no}</strong></p>
                  <p><span className="text-slate-500">เลขที่ใบส่งของ/กำกับ:</span> <strong className="font-mono">{formDeliveryNo || selectedItem.invoice_no || "-"}</strong></p>
                  <p><span className="text-slate-500">แผนก:</span> <strong className="font-mono">{formDeptCode}</strong></p>
                </div>
              </div>

              {/* Expense Table */}
              <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-100 dark:bg-slate-800 font-bold border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-2 w-10 text-center">#</th>
                      <th className="p-2">รายการบริการ / สินค้า</th>
                      <th className="p-2">เลขตัวถัง / แชสซี</th>
                      <th className="p-2">เลขเครื่องยนต์</th>
                      <th className="p-2 text-center">คลัง</th>
                      <th className="p-2 text-right">จำนวน</th>
                      <th className="p-2 text-right">ราคาต่อหน่วย</th>
                      <th className="p-2 text-right">ราคารวม</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-100 dark:border-slate-800">
                      <td className="p-2 text-center font-mono">1</td>
                      <td className="p-2">
                        <div className="font-bold text-slate-900 dark:text-slate-100 font-mono">{selectedItem.product_code}</div>
                        <div className="text-slate-500 text-[10px]">{selectedItem.expense_category}</div>
                      </td>
                      <td className="p-2 font-mono font-bold text-blue-700 dark:text-blue-400">{selectedItem.chassis_no}</td>
                      <td className="p-2 font-mono text-muted-foreground">{selectedItem.engine_no || "-"}</td>
                      <td className="p-2 text-center font-mono font-semibold">{selectedItem.warehouse_code || "GD1"}</td>
                      <td className="p-2 text-right font-mono font-bold">{selectedItem.ordered_qty} รายการ</td>
                      <td className="p-2 text-right font-mono">{formatCurrency(selectedItem.unit_cost)} บาท</td>
                      <td className="p-2 text-right font-mono font-bold text-slate-900 dark:text-slate-100">{formatCurrency(selectedItem.total_amount)} บาท</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Total Summary */}
              <div className="flex justify-between items-center bg-white dark:bg-slate-900 p-3 rounded border border-slate-200 dark:border-slate-800 text-[11px]">
                <div>
                  <span className="text-slate-500">จำนวนเงินตัวอักษร:</span>
                  <span className="ml-2 font-bold text-slate-800 dark:text-slate-200">({selectedItem.total_amount > 0 ? thaiBahtText(selectedItem.total_amount) : "ศูนย์บาทถ้วน"})</span>
                </div>
                <div className="text-right">
                  <span className="text-slate-500">ราคารวมทั้งสิ้น:</span>
                  <span className="ml-2 font-mono font-bold text-sm text-slate-900 dark:text-slate-100">{formatCurrency(selectedItem.total_amount)} บาท</span>
                </div>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-8 pt-6 text-center text-[11px] text-slate-600 dark:text-slate-400">
                <div>
                  <div className="border-b border-dotted border-slate-400 pb-8"></div>
                  <p className="mt-2">ลงชื่อ ............................................................</p>
                  <p className="text-[10px] text-slate-500">ผู้ตรวจรับบริการเข้าคลัง GD1</p>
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
                className="h-8 text-xs"
              >
                ปิดหน้าต่าง
              </Button>
              <Button
                size="sm"
                onClick={() => window.print()}
                className="h-8 text-xs gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white"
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
