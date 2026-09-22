"use client"

import React, { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Car,
  Search,
  Filter,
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
  FileSpreadsheet,
  AlertCircle,
  X,
  Check,
  Tag,
  Warehouse,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Wrench,
  Receipt,
  FileText,
} from "lucide-react"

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
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

// Helper for AS/400 natural collation
export function as400SortCompare(a: string, b: string): number {
  const cleanA = (a || "").trim()
  const cleanB = (b || "").trim()
  const aIsDigit = /^[0-9]/.test(cleanA)
  const bIsDigit = /^[0-9]/.test(cleanB)
  if (!aIsDigit && bIsDigit) return -1
  if (aIsDigit && !bIsDigit) return 1
  return cleanA.localeCompare(cleanB, undefined, { numeric: true, sensitivity: "base" })
}

function formatCurrency(amount: number): string {
  return amount.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function thaiBahtText(num: number): string {
  if (!num || isNaN(num)) return "ศูนย์บาทถ้วน"
  const textNum = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"]
  const textUnit = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน", "ล้าน"]

  const split = num.toFixed(2).split(".")
  let baht = split[0]
  let satang = split[1]

  let bahtStr = ""
  const len = baht.length
  for (let i = 0; i < len; i++) {
    const digit = parseInt(baht.charAt(i), 10)
    const unit = len - i - 1
    if (digit !== 0) {
      if (unit === 0 && digit === 1 && len > 1) {
        bahtStr += "เอ็ด"
      } else if (unit === 1 && digit === 2) {
        bahtStr += "ยี่"
      } else if (unit === 1 && digit === 1) {
        bahtStr += ""
      } else {
        bahtStr += textNum[digit]
      }
      bahtStr += textUnit[unit % 6]
    }
    if (unit % 6 === 0 && unit > 0) {
      bahtStr += "ล้าน"
    }
  }

  if (bahtStr === "") bahtStr = "ศูนย์"
  bahtStr += "บาท"

  if (satang === "00" || satang === "") {
    bahtStr += "ถ้วน"
  } else {
    let satangStr = ""
    const sLen = satang.length
    for (let i = 0; i < sLen; i++) {
      const digit = parseInt(satang.charAt(i), 10)
      const unit = sLen - i - 1
      if (digit !== 0) {
        if (unit === 0 && digit === 1 && sLen > 1) {
          satangStr += "เอ็ด"
        } else if (unit === 1 && digit === 2) {
          satangStr += "ยี่"
        } else if (unit === 1 && digit === 1) {
          satangStr += ""
        } else {
          satangStr += textNum[digit]
        }
        satangStr += textUnit[unit]
      }
    }
    bahtStr += satangStr + "สตางค์"
  }

  return bahtStr
}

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
  receipt_no?: number
  actual_receipt_date?: number
  receipt_date_formatted: string
  invoice_no?: string
  is_received: boolean
  expense_category: string
}

export default function APM136Page() {
  const router = useRouter()

  // ─── VIEW MODE: list (Subfile SFL03) vs detail/receive (SCRN02/03) ───
  const [viewMode, setViewMode] = useState<"list" | "receive" | "detail">("list")
  const [selectedOrder, setSelectedOrder] = useState<ExpenseOrderItem | null>(null)

  // ─── LIST FILTERS (Screen 1) ────────────────────────────────────────
  const [filterExpenseType, setFilterExpenseType] = useState<string>("ALL")
  const [filterStatus, setFilterStatus] = useState<string>("ALL")
  const [filterVendor, setFilterVendor] = useState<string>("ALL")
  const [filterDateFrom, setFilterDateFrom] = useState<string>("")
  const [filterDateTo, setFilterDateTo] = useState<string>("")
  const [filterSearch, setFilterSearch] = useState<string>("")

  // ─── DATA STATE ─────────────────────────────────────────────────────
  const [orders, setOrders] = useState<ExpenseOrderItem[]>([])
  const [totalOrders, setTotalOrders] = useState<number>(0)
  const [totalValue, setTotalValue] = useState<number>(0)
  const [pendingOrders, setPendingOrders] = useState<number>(0)
  const [receivedOrders, setReceivedOrders] = useState<number>(0)
  const [loading, setLoading] = useState<boolean>(true)

  // ─── PAGINATION (Rule 12 Standard: 10 rows/page) ────────────────────
  const [page, setPage] = useState<number>(1)
  const pageSize = 10

  // ─── SCREEN 2 FORM STATE ────────────────────────────────────────────
  const [formReceiptDate, setFormReceiptDate] = useState<string>("")
  const [formInvoiceNo, setFormInvoiceNo] = useState<string>("")
  const [formInvoiceDate, setFormInvoiceDate] = useState<string>("")
  const [formInvoiceAmount, setFormInvoiceAmount] = useState<number>(0)
  const [formVatAmount, setFormVatAmount] = useState<number>(0)
  const [formDepartment, setFormDepartment] = useState<string>("01")
  const [formWarehouse, setFormWarehouse] = useState<string>("GD1")
  const [formNotes, setFormNotes] = useState<string>("")
  const [submitting, setSubmitting] = useState<boolean>(false)

  // ─── MODALS ─────────────────────────────────────────────────────────
  const [showPrintModal, setShowPrintModal] = useState<boolean>(false)
  const [printOrder, setPrintOrder] = useState<ExpenseOrderItem | null>(null)
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null)

  // Helper to get today's 2-digit date DD/MM/YY
  const getToday2Digit = () => {
    const d = new Date()
    const dd = String(d.getDate()).padStart(2, "0")
    const mm = String(d.getMonth() + 1).padStart(2, "0")
    const yy = String(d.getFullYear() % 100).padStart(2, "0")
    return `${dd}/${mm}/${yy}`
  }

  // ─── FETCH ORDERS FROM AS/400 API ──────────────────────────────────
  const fetchOrders = async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (filterExpenseType !== "ALL") q.set("expense_type", filterExpenseType)
      if (filterStatus !== "ALL") q.set("receipt_status", filterStatus)
      if (filterVendor !== "ALL") q.set("vendor_code", filterVendor)
      if (filterDateFrom) q.set("date_from", filterDateFrom)
      if (filterDateTo) q.set("date_to", filterDateTo)
      if (filterSearch) q.set("search", filterSearch)
      q.set("limit", "500")

      const res = await fetch(`${API_BASE}/api/purchasing/apm136/orders?${q.toString()}`)
      if (!res.ok) {
        throw new Error(`Failed to fetch APM136 orders: ${res.statusText}`)
      }
      const data = await res.json()
      if (data.success) {
        setOrders(data.orders || [])
        setTotalOrders(data.summary?.total_orders || 0)
        setTotalValue(data.summary?.total_amount || 0)
        setPendingOrders(data.summary?.pending_count || 0)
        setReceivedOrders(data.summary?.received_count || 0)
      }
    } catch (err) {
      console.error("Error loading APM136 orders:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchOrders()
  }, [filterExpenseType, filterStatus, filterVendor, filterDateFrom, filterDateTo])

  // Extract unique vendor list for filter dropdown
  const vendorOptions = useMemo(() => {
    const map = new Map<string, string>()
    orders.forEach((o) => {
      if (o.vendor_code) {
        map.set(o.vendor_code, o.vendor_name ? `${o.vendor_code} - ${o.vendor_name}` : o.vendor_code)
      }
    })
    return Array.from(map.entries()).sort((a, b) => as400SortCompare(a[0], b[0]))
  }, [orders])

  // Client-side search and filtering
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (filterSearch.trim()) {
        const s = filterSearch.toLowerCase().trim()
        const matchPo = String(o.po_no).includes(s)
        const matchSer = (o.chassis_no || "").toLowerCase().includes(s)
        const matchEng = (o.engine_no || "").toLowerCase().includes(s)
        const matchPrd = (o.product_code || "").toLowerCase().includes(s)
        const matchPrdNm = (o.product_name || "").toLowerCase().includes(s)
        const matchVno = (o.vendor_code || "").toLowerCase().includes(s)
        const matchVnm = (o.vendor_name || "").toLowerCase().includes(s)
        const matchRc = o.receipt_no ? String(o.receipt_no).includes(s) : false
        const matchInv = (o.invoice_no || "").toLowerCase().includes(s)
        if (!matchPo && !matchSer && !matchEng && !matchPrd && !matchPrdNm && !matchVno && !matchVnm && !matchRc && !matchInv) {
          return false
        }
      }
      return true
    })
  }, [orders, filterSearch])

  // Reset pagination when search changes
  useEffect(() => {
    setPage(1)
  }, [filterSearch, filterExpenseType, filterStatus, filterVendor, filterDateFrom, filterDateTo])

  // Pagination slicing
  const totalPages = Math.ceil(filteredOrders.length / pageSize) || 1
  const displayedOrders = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredOrders.slice(start, start + pageSize)
  }, [filteredOrders, page, pageSize])

  // Maintain selected order in current page if possible
  useEffect(() => {
    if (displayedOrders.length > 0 && !selectedOrder) {
      setSelectedOrder(displayedOrders[0])
    }
  }, [displayedOrders, selectedOrder])

  // ─── ACTION HANDLERS ────────────────────────────────────────────────
  const handleOpenReceiveForm = (order: ExpenseOrderItem) => {
    setSelectedOrder(order)
    setFormReceiptDate(getToday2Digit())
    setFormInvoiceNo(order.invoice_no || `INV-${order.po_no}`)
    setFormInvoiceDate(order.po_date_formatted || getToday2Digit())
    const amount = order.unit_cost || 0
    setFormInvoiceAmount(amount)
    setFormVatAmount(Math.round(amount * 0.07 * 100) / 100)
    setFormDepartment(order.department_code || "01")
    setFormWarehouse(order.warehouse_code || "GD1")
    setFormNotes("")
    setViewMode("receive")
  }

  const handleOpenDetail = (order: ExpenseOrderItem) => {
    setSelectedOrder(order)
    setViewMode("detail")
  }

  const handleAutoCalcVat = (invAmount: number) => {
    setFormInvoiceAmount(invAmount)
    const vat = Math.round(invAmount * 0.07 * 100) / 100
    setFormVatAmount(vat)
  }

  const handleSaveReceipt = async () => {
    if (!selectedOrder) return
    setSubmitting(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm136/receive`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          po_no: selectedOrder.po_no,
          seq_no: selectedOrder.seq_no,
          receipt_date: formReceiptDate || getToday2Digit(),
          invoice_no: formInvoiceNo,
          invoice_date: formInvoiceDate,
          invoice_amount: formInvoiceAmount,
          vat_amount: formVatAmount,
          warehouse_code: formWarehouse,
          department_code: formDepartment,
          company_code: selectedOrder.company_code || "99",
          branch_code: selectedOrder.branch_code || "00",
          notes: formNotes,
        }),
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || "บันทึกข้อมูลไม่สำเร็จ")
      }

      const resData = await res.json()
      setActionSuccessMsg(resData.message || "บันทึกตัดรับค่าบริการเข้าสู่ระบบเรียบร้อยแล้ว")
      setViewMode("list")
      fetchOrders()
    } catch (err: any) {
      alert(`ข้อผิดพลาด: ${err.message}`)
    } finally {
      setSubmitting(false)
    }
  }

  // Export to Excel with UTF-8 BOM
  const handleExportCsv = () => {
    if (filteredOrders.length === 0) return
    const headers = [
      "สถานะ",
      "ประเภทค่าใช้จ่าย",
      "เลขที่ใบสั่งซื้อ",
      "ลำดับ",
      "วันที่สั่งซื้อ",
      "รหัสผู้ขาย",
      "ชื่อผู้จำหน่าย/เจ้าหนี้",
      "รหัสบริการ",
      "ชื่อบริการ/รายละเอียด",
      "เลขตัวถัง/แชสซี",
      "เลขเครื่องยนต์",
      "คลัง",
      "จำนวนสั่ง",
      "รับแล้ว",
      "ราคาต่อหน่วย",
      "ยอดเงินรวม",
      "เลขที่ใบรับของ",
      "วันที่รับของ",
    ]

    const rows = filteredOrders.map((o) => [
      o.status,
      o.expense_category,
      o.po_no,
      o.seq_no,
      o.po_date_formatted,
      o.vendor_code,
      `"${(o.vendor_name || "").replace(/"/g, '""')}"`,
      o.product_code,
      `"${(o.product_name || "").replace(/"/g, '""')}"`,
      o.chassis_no,
      o.engine_no,
      o.warehouse_code,
      o.ordered_qty,
      o.received_qty,
      o.unit_cost,
      o.total_amount,
      o.receipt_no || "-",
      o.receipt_date_formatted || "-",
    ])

    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n")
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `APM136_Expense_Orders_${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // RENDER: SCREEN 2 (FORM / DETAIL)
  // ─────────────────────────────────────────────────────────────────────────────
  if (viewMode === "receive" || viewMode === "detail") {
    const isEdit = viewMode === "receive"
    const order = selectedOrder
    if (!order) return null

    const costAmount = order.unit_cost || 0
    const balanceLeft = formInvoiceAmount - costAmount

    return (
      <div className="flex flex-col min-h-[calc(100vh-60px)] pb-16 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        {/* Header Breadcrumb */}
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-3 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewMode("list")}
              className="gap-1 border-slate-300 text-slate-700 dark:text-slate-200 hover:bg-slate-100"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>ย้อนกลับ (F12)</span>
            </Button>
            <div className="h-5 w-px bg-slate-300 dark:bg-slate-700" />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60 px-2 py-0.5 rounded border border-sky-200 dark:border-sky-800">
                  APM136
                </span>
                <h1 className="text-base font-bold">
                  {isEdit ? "บันทึกตัดรับค่าพ่นกันสนิม/ล้างรถ อ้างอิงใบสั่งซื้อ" : "รายละเอียดใบสั่งซื้อและประวัติการรับบริการ"}
                </h1>
                <Badge variant="outline" className="text-xs font-mono bg-amber-50 text-amber-700 border-amber-300">
                  DSPF: APM136S / SCRN02
                </Badge>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                รหัสเอกสารรับ: 614 (Process For Other - Rust Proofing & Car Wash) อ้างถึงใบสั่งซื้อ #{order.po_no} ลำดับ {order.seq_no}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {order.is_received && (
              <Badge className="bg-emerald-600 text-white gap-1 px-2.5 py-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                รับของแล้ว (ใบรับ #{order.receipt_no})
              </Badge>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setPrintOrder(order)
                setShowPrintModal(true)
              }}
              className="gap-1.5 border-slate-300 hover:bg-slate-100 text-slate-700 dark:text-slate-200"
            >
              <Printer className="w-4 h-4 text-slate-500" />
              <span>พิมพ์ใบรับ (PDF)</span>
            </Button>
          </div>
        </div>

        {/* Content Body */}
        <div className="max-w-6xl w-full mx-auto p-6 space-y-6">
          {/* Card 1: Selected Order Details (From AS/400 BIKOM3 / BIKOT3) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm overflow-hidden">
            <div className="bg-slate-100 dark:bg-slate-800/80 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-600" />
                <span className="font-semibold text-sm">ข้อมูลรายการสั่งซื้อค่าใช้จ่ายพิเศษ (Purchase Order Lines)</span>
                <span className="text-xs text-slate-500 font-mono">DCD: 502</span>
              </div>
              <Badge variant="outline" className="text-xs bg-slate-50 text-slate-700 border-slate-300">
                {order.expense_category}
              </Badge>
            </div>

            <div className="p-4 grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
              <div>
                <span className="text-xs text-slate-500 block mb-1">เลขที่ใบสั่งซื้อ</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 text-base font-mono">
                  {order.po_no} <span className="text-xs text-slate-500 font-normal">ลำดับ {order.seq_no}</span>
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block mb-1">วันที่สั่งซื้อ</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono">
                  {order.po_date_formatted || "-"}
                </span>
              </div>
              <div className="md:col-span-2">
                <span className="text-xs text-slate-500 block mb-1">ผู้จำหน่าย / ผู้ให้บริการ</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {order.vendor_code} — {order.vendor_name || "ไม่ระบุชื่อ"}
                </span>
              </div>

              <div>
                <span className="text-xs text-slate-500 block mb-1">รหัสบริการ / สินค้า</span>
                <span className="font-bold text-sky-700 dark:text-sky-400 font-mono">
                  {order.product_code || "-"}
                </span>
              </div>
              <div className="md:col-span-2">
                <span className="text-xs text-slate-500 block mb-1">รายละเอียดบริการ</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {order.product_name || "-"}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block mb-1">คลังเป้าหมาย</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono">
                  {order.warehouse_code || "GD1"}
                </span>
              </div>

              <div className="md:col-span-2">
                <span className="text-xs text-slate-500 block mb-1">เลขตัวถัง / แชสซี</span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 inline-block">
                  {order.chassis_no || "-"}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block mb-1">เลขเครื่องยนต์</span>
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                  {order.engine_no || "-"}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block mb-1">ราคาต่อหน่วย (ต้นทุน)</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400 text-base">
                  {formatCurrency(costAmount)} <span className="text-xs text-slate-500 font-normal">บาท</span>
                </span>
              </div>
            </div>
          </div>

          {/* Card 2: Receipt Form (SCRN02 / SCRN03) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm overflow-hidden">
            <div className="bg-slate-100 dark:bg-slate-800/80 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-sky-600" />
                <span className="font-semibold text-sm">ข้อมูลใบส่งของ/ใบกำกับภาษี และการออกใบรับของ R.V.</span>
                <span className="text-xs text-slate-500 font-mono">DSPF: SCRN02</span>
              </div>
              <span className="text-xs text-red-600 dark:text-red-400 font-semibold">
                * ฟิลด์ที่ล็อกแสดงผลด้วยสีแดงเข้มตามมาตรฐาน AS/400
              </span>
            </div>

            <div className="p-6 space-y-6">
              {/* Row 1: Header codes */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1.5">
                    รหัสเอกสารรับ
                  </label>
                  <Input
                    value="614 — รับค่าใช้จ่าย/อุปกรณ์พิเศษ"
                    disabled
                    className="font-bold text-red-700 dark:text-red-400 bg-red-50/50 dark:bg-red-950/20 border-red-200 dark:border-red-900/40 cursor-not-allowed [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1.5">
                    ประเภทรายการ
                  </label>
                  <Input
                    value={order.expense_category}
                    disabled
                    className="font-bold text-red-700 dark:text-red-400 bg-red-50/50 dark:bg-red-950/20 border-red-200 dark:border-red-900/40 cursor-not-allowed [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1.5">
                    เลขที่ใบรับของ R.V.
                  </label>
                  <Input
                    value={order.receipt_no ? String(order.receipt_no) : "(ระบบออกเลขอัตโนมัติ)"}
                    disabled
                    className="font-mono font-bold text-red-700 dark:text-red-400 bg-red-50/50 dark:bg-red-950/20 border-red-200 dark:border-red-900/40 cursor-not-allowed [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1.5">
                    วันที่รับของ (DD/MM/YY) <span className="text-red-500">*</span>
                  </label>
                  <AS400DatePicker
                    value={formReceiptDate}
                    onChange={(val) => setFormReceiptDate(val)}
                    disabled={!isEdit}
                    className="w-full"
                  />
                </div>
              </div>

              {/* Row 2: Invoice Info */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1.5">
                    เลขที่ใบส่งของ / ใบกำกับภาษี <span className="text-red-500">*</span>
                  </label>
                  <Input
                    value={formInvoiceNo}
                    onChange={(e) => setFormInvoiceNo(e.target.value)}
                    disabled={!isEdit}
                    maxLength={15}
                    className="font-mono font-semibold"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1.5">
                    วันที่ใบส่งของ / ใบกำกับ <span className="text-red-500">*</span>
                  </label>
                  <AS400DatePicker
                    value={formInvoiceDate}
                    onChange={(val) => setFormInvoiceDate(val)}
                    disabled={!isEdit}
                    className="w-full"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1.5">
                    ยอดเงินตามใบส่งของ (บาท) <span className="text-red-500">*</span>
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formInvoiceAmount}
                    onChange={(e) => handleAutoCalcVat(parseFloat(e.target.value) || 0)}
                    onFocus={(e) => e.target.select()}
                    disabled={!isEdit}
                    className="text-right font-mono font-bold text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1.5">
                    ภาษีมูลค่าเพิ่ม VAT 7% (บาท)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formVatAmount}
                    onChange={(e) => setFormVatAmount(parseFloat(e.target.value) || 0)}
                    onFocus={(e) => e.target.select()}
                    disabled={!isEdit}
                    className="text-right font-mono font-semibold text-slate-800 dark:text-slate-200"
                  />
                </div>
              </div>

              {/* Row 3: Department, Warehouse, Notes */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1.5">
                    แผนกบัญชี
                  </label>
                  <Input
                    value={formDepartment}
                    onChange={(e) => setFormDepartment(e.target.value)}
                    disabled={!isEdit}
                    maxLength={2}
                    className="font-mono uppercase font-semibold"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1.5">
                    คลังสินค้า
                  </label>
                  <Input
                    value={formWarehouse}
                    onChange={(e) => setFormWarehouse(e.target.value)}
                    disabled={!isEdit}
                    maxLength={3}
                    className="font-mono uppercase font-semibold"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1.5">
                    หมายเหตุเพิ่มเติม
                  </label>
                  <Input
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    disabled={!isEdit}
                    maxLength={60}
                  />
                </div>
              </div>

              {/* Calculation Summary Box (SCRN03) */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-lg border border-slate-200 dark:border-slate-700 flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
                    ตัวหนังสือแสดงยอดเงินรวม
                  </span>
                  <p className="text-sm font-bold text-sky-800 dark:text-sky-300">
                    ({thaiBahtText(formInvoiceAmount + formVatAmount)})
                  </p>
                </div>

                <div className="flex items-center gap-6 text-sm">
                  <div className="text-right">
                    <span className="text-xs text-slate-500 block">ยอดเงินใบรับ (R.V. Amount)</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">
                      {formatCurrency(formInvoiceAmount)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-slate-500 block">ยอดต้นทุน PO (Cost Amount)</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">
                      {formatCurrency(costAmount)}
                    </span>
                  </div>
                  <div className="text-right border-l border-slate-300 dark:border-slate-700 pl-6">
                    <span className="text-xs text-slate-500 block">ผลต่างคงเหลือ (Balance Left)</span>
                    <span
                      className={`font-bold font-mono text-base ${
                        balanceLeft < 0
                          ? "text-pink-600 dark:text-pink-400 font-extrabold"
                          : balanceLeft === 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {formatCurrency(balanceLeft)} {balanceLeft < 0 ? "-" : ""}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Form Actions Footer */}
            <div className="bg-slate-100 dark:bg-slate-800 px-6 py-4 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <Button
                variant="outline"
                onClick={() => setViewMode("list")}
                className="gap-1 border-slate-300 text-slate-700 dark:text-slate-200 hover:bg-slate-200"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>ย้อนกลับหน้ารายการ (F12)</span>
              </Button>

              {isEdit && (
                <div className="flex items-center gap-3">
                  <Button
                    onClick={handleSaveReceipt}
                    disabled={submitting || !formInvoiceNo.trim()}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2 font-semibold px-6 shadow"
                  >
                    <Check className="w-4 h-4" />
                    <span>{submitting ? "กำลังบันทึก..." : "บันทึกตัดรับเข้าสู่ระบบ (F10 / Enter)"}</span>
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // RENDER: SCREEN 1 (MAIN SUBFILE LIST)
  // ─────────────────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col min-h-[calc(100vh-60px)] pb-16 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Header Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-3 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60 px-2 py-0.5 rounded border border-sky-200 dark:border-sky-800">
                APM136
              </span>
              <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
                เลือกใบสั่งซื้อประเภทค่าพ่นกันสนิม/ค่าล้างรถ
              </h1>
              <Badge variant="outline" className="text-xs font-mono bg-slate-50 text-slate-700 border-slate-300">
                iszdta.BIKOM3 (502) & BIKOM4 (614)
              </Badge>
              <Badge variant="outline" className="text-xs font-mono bg-blue-50 text-blue-700 border-blue-300">
                DSPF: APM136S
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              ระบบรับสินค้า/บริการพิเศษ (Process Delivery Note / Issue R.V. Other) — จับคู่ใบสั่งซื้อกับข้อมูลเลขตัวถังและออกใบรับของ 614
            </p>
          </div>

          {/* Quick Summary Badges */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-1.5 rounded-lg text-xs">
              <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span className="text-slate-600 dark:text-slate-300">ค้างรับ:</span>
              <span className="font-bold text-amber-700 dark:text-amber-400">{pendingOrders} รายการ</span>
            </div>
            <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 rounded-lg text-xs">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-600 dark:text-slate-300">รับแล้ว:</span>
              <span className="font-bold text-emerald-700 dark:text-emerald-400">{receivedOrders} รายการ</span>
            </div>
            <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-lg text-xs font-mono">
              <span className="text-slate-600 dark:text-slate-300">มูลค่ารวม:</span>
              <span className="font-bold text-slate-900 dark:text-slate-100">{formatCurrency(totalValue)} บาท</span>
            </div>
          </div>
        </div>
      </div>

      {/* Success Notification Alert */}
      {actionSuccessMsg && (
        <div className="mx-6 mt-3 bg-emerald-50 border border-emerald-300 text-emerald-800 px-4 py-2.5 rounded-md flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span className="font-semibold">{actionSuccessMsg}</span>
          </div>
          <button onClick={() => setActionSuccessMsg(null)} className="text-emerald-600 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="px-6 py-3 bg-slate-100/80 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {/* Filter Expense Type */}
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700">
              <Sparkles className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-slate-600 dark:text-slate-400">ประเภท:</span>
              <select
                value={filterExpenseType}
                onChange={(e) => setFilterExpenseType(e.target.value)}
                className="bg-transparent font-semibold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="ALL">ทั้งหมด (All Types)</option>
                <option value="1">1 — ค่าพ่นกันสนิม (Rust Proofing)</option>
                <option value="2">2 — ค่าล้างรถ (Car Wash)</option>
                <option value="OTHER">อื่นๆ (Other Expenses)</option>
              </select>
            </div>

            {/* Filter Status */}
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700">
              <Filter className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-slate-600 dark:text-slate-400">สถานะการรับ:</span>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="bg-transparent font-semibold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="PENDING">ค้างรับบริการ</option>
                <option value="RECEIVED">ออกใบรับแล้ว (614)</option>
              </select>
            </div>

            {/* Filter Vendor */}
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700">
              <Building2 className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-slate-600 dark:text-slate-400">ผู้จำหน่าย:</span>
              <select
                value={filterVendor}
                onChange={(e) => setFilterVendor(e.target.value)}
                className="bg-transparent font-semibold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer max-w-[200px]"
              >
                <option value="ALL">ทุกผู้จำหน่าย</option>
                {vendorOptions.map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            {/* Filter Date From - To */}
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-slate-600 dark:text-slate-400">สั่งซื้อ:</span>
              <AS400DatePicker
                value={filterDateFrom}
                onChange={(v) => setFilterDateFrom(v)}
                className="w-24 text-xs h-7 border-none shadow-none p-0 focus:ring-0"
              />
              <span className="text-slate-400">-</span>
              <AS400DatePicker
                value={filterDateTo}
                onChange={(v) => setFilterDateTo(v)}
                className="w-24 text-xs h-7 border-none shadow-none p-0 focus:ring-0"
              />
            </div>
          </div>

          {/* Search Box */}
          <div className="flex items-center gap-2">
            <div className="relative w-72">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="ค้นหา PO, แชสซี, เครื่อง, สินค้า, ผู้ขาย..."
                value={filterSearch}
                onChange={(e) => setFilterSearch(e.target.value)}
                className="h-8 pl-8 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
              />
              {filterSearch && (
                <button
                  onClick={() => setFilterSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={fetchOrders}
              className="h-8 gap-1 text-xs border-slate-300 hover:bg-slate-200"
              title="รีเฟรชข้อมูล (F5)"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-sky-600" : ""}`} />
            </Button>
          </div>
        </div>
      </div>

      {/* Main Table Container (Rule 12 Standard: Viewport bounded + 10-row pagination) */}
      <div className="flex-1 px-6 pt-3 pb-2 flex flex-col">
        <div className="flex-1 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 shadow-sm flex flex-col overflow-hidden max-h-[calc(100vh-390px)] min-h-[260px]">
          <div className="overflow-auto flex-1 scrollbar-thin">
            <Table>
              <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800/90 z-10 border-b border-slate-200 dark:border-slate-700 shadow-sm text-xs">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-10 text-center font-bold text-slate-700 dark:text-slate-200">#</TableHead>
                  <TableHead className="w-16 text-center font-bold text-slate-700 dark:text-slate-200">สถานะ</TableHead>
                  <TableHead className="w-24 text-center font-bold text-slate-700 dark:text-slate-200">ประเภท</TableHead>
                  <TableHead className="w-24 font-bold text-slate-700 dark:text-slate-200">เลขที่ใบสั่งซื้อ</TableHead>
                  <TableHead className="w-14 text-center font-bold text-slate-700 dark:text-slate-200">ลำดับ</TableHead>
                  <TableHead className="w-24 text-center font-bold text-slate-700 dark:text-slate-200">วันที่สั่งซื้อ</TableHead>
                  <TableHead className="w-20 font-bold text-slate-700 dark:text-slate-200">รหัสผู้ขาย</TableHead>
                  <TableHead className="w-48 font-bold text-slate-700 dark:text-slate-200">ชื่อผู้จำหน่าย/เจ้าหนี้</TableHead>
                  <TableHead className="w-24 font-bold text-slate-700 dark:text-slate-200">รหัสบริการ</TableHead>
                  <TableHead className="w-48 font-bold text-slate-700 dark:text-slate-200">ชื่อบริการ / รายละเอียด</TableHead>
                  <TableHead className="w-44 font-bold text-slate-700 dark:text-slate-200">เลขตัวถัง / แชสซี</TableHead>
                  <TableHead className="w-28 font-bold text-slate-700 dark:text-slate-200">เลขเครื่องยนต์</TableHead>
                  <TableHead className="w-16 text-center font-bold text-slate-700 dark:text-slate-200">คลัง</TableHead>
                  <TableHead className="w-16 text-right font-bold text-slate-700 dark:text-slate-200">สั่ง</TableHead>
                  <TableHead className="w-16 text-right font-bold text-slate-700 dark:text-slate-200">รับแล้ว</TableHead>
                  <TableHead className="w-28 text-right font-bold text-slate-700 dark:text-slate-200">ราคา/หน่วย</TableHead>
                  <TableHead className="w-28 text-right font-bold text-slate-700 dark:text-slate-200">ยอดเงินรวม</TableHead>
                  <TableHead className="w-28 text-center font-bold text-slate-700 dark:text-slate-200">สถานะการรับ</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody className="text-xs divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={18} className="h-32 text-center text-slate-500">
                      <div className="flex items-center justify-center gap-2">
                        <RefreshCw className="w-4 h-4 animate-spin text-sky-600" />
                        <span>กำลังโหลดข้อมูลใบสั่งซื้อค่าใช้จ่ายพิเศษจาก AS/400 (iszdta.BIKOM3)...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : displayedOrders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={18} className="h-32 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-1.5">
                        <AlertCircle className="w-5 h-5 text-slate-400" />
                        <span>ไม่พบข้อมูลรายการสั่งซื้อค่าพ่นกันสนิม/ล้างรถ ตามเงื่อนไขที่เลือก</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  displayedOrders.map((item, idx) => {
                    const rowNumber = (page - 1) * pageSize + idx + 1
                    const isSelected = selectedOrder?.po_no === item.po_no && selectedOrder?.seq_no === item.seq_no

                    return (
                      <TableRow
                        key={`${item.po_no}-${item.seq_no}-${idx}`}
                        onClick={() => setSelectedOrder(item)}
                        onDoubleClick={() => handleOpenReceiveForm(item)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-sky-50/90 dark:bg-sky-950/50 hover:bg-sky-100/80 dark:hover:bg-sky-900/60 ring-1 ring-inset ring-sky-300 dark:ring-sky-700"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        }`}
                      >
                        <TableCell className="text-center font-mono text-slate-500">{rowNumber}</TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={`text-[10px] px-1.5 py-0 font-mono ${
                              item.status === "A"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400"
                                : "bg-red-50 text-red-700 border-red-300"
                            }`}
                          >
                            {item.status === "A" ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={`text-[10px] px-1.5 py-0 font-medium ${
                              item.expense_category === "ค่าพ่นกันสนิม"
                                ? "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-400"
                                : item.expense_category === "ค่าล้างรถ"
                                ? "bg-cyan-50 text-cyan-700 border-cyan-300 dark:bg-cyan-950/40 dark:text-cyan-400"
                                : "bg-slate-50 text-slate-700 border-slate-300"
                            }`}
                          >
                            {item.expense_category}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono font-bold text-sky-700 dark:text-sky-400">
                          {item.po_no}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400">
                          {item.seq_no}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300">
                          {item.po_date_formatted || "-"}
                        </TableCell>
                        <TableCell className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {item.vendor_code}
                        </TableCell>
                        <TableCell className="truncate max-w-[200px] text-slate-800 dark:text-slate-200 font-medium">
                          {item.vendor_name || "-"}
                        </TableCell>
                        <TableCell className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {item.product_code || "-"}
                        </TableCell>
                        <TableCell className="truncate max-w-[200px] text-slate-700 dark:text-slate-300">
                          {item.product_name || "-"}
                        </TableCell>
                        <TableCell className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {item.chassis_no || "-"}
                        </TableCell>
                        <TableCell className="font-mono text-slate-700 dark:text-slate-300">
                          {item.engine_no || "-"}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400">
                          {item.warehouse_code || "GD1"}
                        </TableCell>
                        <TableCell className="text-right font-mono text-slate-700 dark:text-slate-300">
                          {item.ordered_qty}
                        </TableCell>
                        <TableCell className="text-right font-mono text-slate-700 dark:text-slate-300">
                          {item.received_qty}
                        </TableCell>
                        <TableCell className="text-right font-mono font-medium text-slate-800 dark:text-slate-200">
                          {formatCurrency(item.unit_cost)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                          {formatCurrency(item.total_amount)}
                        </TableCell>
                        <TableCell className="text-center">
                          {item.is_received ? (
                            <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300 border-none text-[10px]">
                              รับแล้ว {item.receipt_no ? `(#${item.receipt_no})` : ""}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-300 text-[10px]">
                              ค้างรับ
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
        </div>

        {/* Rule 12 Pagination Controls: Clearly visible above the bottom sticky footer bar */}
        <div className="flex items-center justify-between mt-2 px-1 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span>
              แสดง {displayedOrders.length > 0 ? (page - 1) * pageSize + 1 : 0} ถึง{" "}
              {Math.min(page * pageSize, filteredOrders.length)} จากทั้งหมด {filteredOrders.length} รายการ
            </span>
            {filteredOrders.length !== totalOrders && (
              <span className="text-slate-400">(กรองจาก {totalOrders} รายการ)</span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="h-7 px-2.5 text-xs gap-1 border-slate-300 hover:bg-slate-100"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>ก่อนหน้า</span>
            </Button>

            <span className="px-2 font-mono font-semibold text-slate-800 dark:text-slate-200">
              หน้า {page} / {totalPages}
            </span>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="h-7 px-2.5 text-xs gap-1 border-slate-300 hover:bg-slate-100"
            >
              <span>ถัดไป</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Rule 10 Standard: Sticky Bottom Footer Command Bar with Exit (F3) pinned to far right */}
      <footer className="fixed bottom-0 left-0 right-0 h-12 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-6 flex items-center justify-between shadow-lg z-40">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-mono">
          <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
          <span>AS/400 APM136 • ค้างรับ: {pendingOrders} รายการ | รับแล้ว: {receivedOrders} รายการ</span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => selectedOrder && handleOpenReceiveForm(selectedOrder)}
            disabled={!selectedOrder}
            className="h-8 gap-1.5 text-xs bg-sky-700 hover:bg-sky-800 text-white font-semibold shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ บันทึกรับค่าพ่นกันสนิม/ล้างรถ (F1)</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => selectedOrder && handleOpenDetail(selectedOrder)}
            disabled={!selectedOrder}
            className="h-8 gap-1.5 text-xs border-slate-300 hover:bg-slate-100 text-slate-700 dark:text-slate-200"
          >
            <Eye className="w-3.5 h-3.5 text-slate-500" />
            <span>แก้ไข/ดูรายละเอียด (F5)</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (selectedOrder) {
                setPrintOrder(selectedOrder)
                setShowPrintModal(true)
              }
            }}
            disabled={!selectedOrder}
            className="h-8 gap-1.5 text-xs border-slate-300 hover:bg-slate-100 text-slate-700 dark:text-slate-200"
          >
            <Printer className="w-3.5 h-3.5 text-slate-500" />
            <span>พิมพ์เอกสาร (PDF)</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            className="h-8 gap-1.5 text-xs border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>ส่งออก Excel (.csv)</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchOrders}
            className="h-8 gap-1.5 text-xs border-slate-300 hover:bg-slate-100 text-slate-700 dark:text-slate-200"
          >
            <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
            <span>รีเฟรช (F5)</span>
          </Button>
        </div>

        {/* Exit (F3) button pinned to the far right per Rule 10 */}
        <Button
          variant="outline"
          size="sm"
          onClick={() => router.push("/purchasing")}
          className="h-8 gap-1 text-xs border-slate-300 text-slate-700 dark:text-slate-200 hover:bg-red-50 hover:text-red-700 hover:border-red-300 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>ออก (F3)</span>
        </Button>
      </footer>

      {/* ─────────────────────────────────────────────────────────────────────────────
          PRINT PREVIEW MODAL (APM136P)
      ───────────────────────────────────────────────────────────────────────────── */}
      {showPrintModal && printOrder && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-2xl max-w-3xl w-full overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-slate-100 dark:bg-slate-800 px-6 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-sky-600" />
                <h3 className="font-bold text-sm">ตัวอย่างพิมพ์ใบรับของ R.V. ค่าพ่นกันสนิม/ค่าล้างรถ (APM136P)</h3>
              </div>
              <button
                onClick={() => setShowPrintModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-8 overflow-y-auto space-y-6 text-xs text-slate-800 dark:text-slate-200 font-sans">
              {/* Document Header */}
              <div className="border-b border-slate-300 pb-4 text-center space-y-1">
                <h2 className="text-base font-bold">บริษัท โอเพ่นซอฟท์ จำกัด (สำนักงานใหญ่)</h2>
                <p className="text-xs text-slate-600">
                  ใบรับของค่าใช้จ่ายพิเศษ / ค่าพ่นกันสนิม / ค่าล้างรถ (RECEIPT VOUCHER - OTHER)
                </p>
                <div className="flex justify-between items-center text-[11px] text-slate-500 pt-2 font-mono">
                  <span>เลขที่เอกสาร R.V.: {printOrder.receipt_no ? `#${printOrder.receipt_no}` : "614-DRAFT"}</span>
                  <span>วันที่รับของ: {printOrder.receipt_date_formatted || getToday2Digit()}</span>
                  <span>รหัสแบบฟอร์ม: APM136P</span>
                </div>
              </div>

              {/* Vendor & PO Details */}
              <div className="grid grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-800/50 p-3 rounded border border-slate-200 dark:border-slate-700">
                <div>
                  <span className="text-[10px] text-slate-500 block">ผู้จำหน่าย / ผู้ให้บริการ:</span>
                  <span className="font-bold text-sm">
                    {printOrder.vendor_code} — {printOrder.vendor_name}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 block">อ้างถึงใบสั่งซื้อ:</span>
                  <span className="font-bold font-mono">
                    PO #{printOrder.po_no} (วันที่ {printOrder.po_date_formatted})
                  </span>
                </div>
              </div>

              {/* Items Table */}
              <div className="border border-slate-300 rounded overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 font-semibold border-b border-slate-300">
                    <tr>
                      <th className="py-2 px-3 text-center">#</th>
                      <th className="py-2 px-3">รหัสบริการ</th>
                      <th className="py-2 px-3">รายละเอียดบริการ</th>
                      <th className="py-2 px-3">เลขตัวถัง / แชสซี</th>
                      <th className="py-2 px-3">เลขเครื่อง</th>
                      <th className="py-2 px-3 text-right">จำนวน</th>
                      <th className="py-2 px-3 text-right">ราคา/หน่วย</th>
                      <th className="py-2 px-3 text-right">จำนวนเงิน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-mono">
                    <tr>
                      <td className="py-2 px-3 text-center">1</td>
                      <td className="py-2 px-3 font-semibold text-sky-700">{printOrder.product_code}</td>
                      <td className="py-2 px-3 font-sans">{printOrder.product_name}</td>
                      <td className="py-2 px-3 font-bold">{printOrder.chassis_no}</td>
                      <td className="py-2 px-3">{printOrder.engine_no || "-"}</td>
                      <td className="py-2 px-3 text-right">{printOrder.ordered_qty}</td>
                      <td className="py-2 px-3 text-right">{formatCurrency(printOrder.unit_cost)}</td>
                      <td className="py-2 px-3 text-right font-bold">{formatCurrency(printOrder.total_amount)}</td>
                    </tr>
                  </tbody>
                  <tfoot className="bg-slate-50 font-semibold border-t border-slate-300">
                    <tr>
                      <td colSpan={7} className="py-2 px-3 text-right">ยอดรวมทั้งสิ้น (Total Amount):</td>
                      <td className="py-2 px-3 text-right font-bold font-mono text-sm text-sky-800">
                        {formatCurrency(printOrder.total_amount)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Thai Baht text */}
              <div className="p-2 bg-slate-50 rounded border border-slate-200 text-center font-semibold text-slate-700">
                ({thaiBahtText(printOrder.total_amount)})
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-3 gap-6 pt-6 text-center text-xs">
                <div className="space-y-10">
                  <span className="text-slate-500">ผู้ส่งมอบงาน / ผู้ขาย</span>
                  <div className="border-b border-slate-300 mx-4" />
                  <span className="text-[11px] text-slate-400">(...................................................)</span>
                </div>
                <div className="space-y-10">
                  <span className="text-slate-500">ผู้ตรวจสอบ / ช่างเทคนิค</span>
                  <div className="border-b border-slate-300 mx-4" />
                  <span className="text-[11px] text-slate-400">(...................................................)</span>
                </div>
                <div className="space-y-10">
                  <span className="text-slate-500">ผู้รับมอบ / แผนกจัดซื้อ</span>
                  <div className="border-b border-slate-300 mx-4" />
                  <span className="text-[11px] text-slate-400">(...................................................)</span>
                </div>
              </div>
            </div>

            <div className="bg-slate-100 dark:bg-slate-800 px-6 py-3 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowPrintModal(false)}
                className="border-slate-300 text-xs"
              >
                ปิดหน้าต่าง
              </Button>
              <Button
                size="sm"
                onClick={() => window.print()}
                className="bg-sky-700 hover:bg-sky-800 text-white gap-1.5 text-xs font-semibold"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>สั่งพิมพ์เอกสาร</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
