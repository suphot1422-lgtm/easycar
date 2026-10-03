"use client"

import { useState, useEffect, useMemo, useCallback, useRef } from "react"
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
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
  AlertCircle,
  XCircle,
  Clock,
  Car,
  FileText,
  DollarSign,
  Package,
  ShieldCheck,
  User,
  Building2,
  Calendar,
  Layers,
  ChevronDown,
  Info,
  ExternalLink,
  Sparkles,
  Unlock,
  AlertTriangle,
  Eye,
  X,
} from "lucide-react"
import { formatCurrency, cn, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

const PAGE_SIZE = 12

// Standard quick chips for AS/400 CRM290 release remarks (NAR#1, NAR#2, NAR#3)
const RELEASE_REMARK_CHIPS = [
  "ลูกค้าขอยกเลิกการซื้อ",
  "ขอเปลี่ยนเงื่อนไขสัญญา / ไฟแนนซ์",
  "ขอเปลี่ยนรุ่นรถ / สี / เลขคัสซี",
  "แก้ไขจำนวนเงินดาวน์และยอดผ่อน",
  "แก้ไขรายการของแถมและประกันภัย",
  "เอกสารสินเชื่อไม่ผ่านการอนุมัติ",
]

const APPROVE_REMARK_CHIPS = [
  "เอกสารครบถ้วน สมบูรณ์",
  "ผ่านการตรวจสอบสินเชื่อแล้ว",
  "รับชำระเงินดาวน์ครบถ้วน",
  "ส่งมอบรถยนต์ตามกำหนด",
  "อนุมัติการขายเงื่อนไขพิเศษ",
  "ไฟแนนซ์ผ่านการอนุมัติแล้ว",
]

interface CarOrder {
  order_no: number
  order_date: number
  order_date_formatted: string
  company_code: string
  branch_code: string
  department_code: string
  customer_code: string
  customer_name: string
  model_code: string
  model_name: string
  color_code: string
  color_name: string
  chassis_no: string
  engine_no: string
  unit_price: number
  discount_pct: number
  discount_amount: number
  net_amount: number
  tax_amount: number
  down_payment: number
  sale_type: string
  finance_code: string
  finance_name: string
  terms_months: number
  interest_rate: number
  monthly_payment: number
  other_expenses: number
  red_plate_deposit: number
  reg_fee: number
  booking_deposit: number
  insurance_fee: number
  salesman_code: number
  salesman_name: string
  delivery_date: number
  delivery_date_formatted: string
  is_approved: boolean
  approved_date: number
  approved_date_formatted: string
  approved_by: string
  approval_no: number
  print_status: string | null
  is_printed: boolean
  note1: string | null
  note2: string | null
  accessories_count: number
}

interface OrderDetail extends CarOrder {
  customer_address1: string
  customer_address2: string
  customer_phone: string
  customer_tax_id: string
  warehouse: string
  warehouse_name: string
  finance_amount: number
  note3: string | null
  note4: string | null
  accessories: Array<{
    seq_no: number
    item_name: string
    quantity: number
    unit_price: number
    total_amount: number
    is_free: boolean
    warehouse: string
  }>
  deposits: Array<{
    deposit_doc_no: number
    deposit_date_formatted: string
    deposit_amount: number
    payment_type: string
    bank_code: string
    cheque_no: string
    narration: string
  }>
  expenses: Array<{
    code: string
    name: string
    amount: number
  }>
}

export default function CRM290CPage() {
  const router = useRouter()

  // Primary list state
  const [orders, setOrders] = useState<CarOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  // In CRM290 (ปล่อยอนุมัติขาย), default focus is on approved orders ("Y") to release them
  const [statusFilter, setStatusFilter] = useState("Y")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [page, setPage] = useState(1)

  // Selection states
  const [selectedOrderNo, setSelectedOrderNo] = useState<number | null>(null)
  const [selectedMulti, setSelectedMulti] = useState<Set<number>>(new Set())

  // Modal states
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false)
  const [detailOrder, setDetailOrder] = useState<OrderDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [activeDetailTab, setActiveDetailTab] = useState<"general" | "pricing" | "accessories" | "deposits">("general")

  // Release Approval Modal (AS/400 CRM290 F4 / SCRN04 / SCRN07)
  const [isReleaseModalOpen, setIsReleaseModalOpen] = useState(false)
  const [releaseTargetOrders, setReleaseTargetOrders] = useState<CarOrder[]>([])
  const [releaseDate, setReleaseDate] = useState("")
  const [releaseNote1, setReleaseNote1] = useState("")
  const [releaseNote2, setReleaseNote2] = useState("")
  const [releaseNote3, setReleaseNote3] = useState("")
  const [submittingRelease, setSubmittingRelease] = useState(false)

  // Approve Modal (AS/400 CRM290 F1 / SCRN04)
  const [isApproveModalOpen, setIsApproveModalOpen] = useState(false)
  const [approveTargetOrders, setApproveTargetOrders] = useState<CarOrder[]>([])
  const [approveDate, setApproveDate] = useState("")
  const [approveNote1, setApproveNote1] = useState("")
  const [approveNote2, setApproveNote2] = useState("")
  const [approveNote3, setApproveNote3] = useState("")
  const [submittingApprove, setSubmittingApprove] = useState(false)

  // Print Preview Modal
  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [printDetail, setPrintDetail] = useState<OrderDetail | null>(null)
  const [isPrinting, setIsPrinting] = useState(false)

  // Fetch orders from API
  const fetchOrders = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/car/orders", window.location.origin)
      url.searchParams.set("limit", "500")
      url.searchParams.set("company_code", "99")
      url.searchParams.set("branch_code", "00")

      if (statusFilter !== "ALL") {
        url.searchParams.set("approval_status", statusFilter)
      }
      if (searchQuery.trim()) {
        url.searchParams.set("search", searchQuery.trim())
      }
      if (dateFrom) {
        url.searchParams.set("date_from", dateFrom)
      }
      if (dateTo) {
        url.searchParams.set("date_to", dateTo)
      }

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch car sales orders")
      const data = await res.json()
      setOrders(data.items || [])
    } catch (err) {
      console.error(err)
      setOrders([])
    } finally {
      setLoading(false)
    }
  }, [searchQuery, statusFilter, dateFrom, dateTo])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  // Pagination calculation
  const totalPages = Math.ceil(orders.length / PAGE_SIZE) || 1
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return orders.slice(start, start + PAGE_SIZE)
  }, [orders, page])

  // Summary statistics
  const summaryStats = useMemo(() => {
    const totalCount = orders.length
    const totalAmount = orders.reduce((sum, item) => sum + (Number(item.net_amount) || 0), 0)
    const approvedCount = orders.filter((o) => o.is_approved).length
    const pendingCount = totalCount - approvedCount
    return { totalCount, totalAmount, approvedCount, pendingCount }
  }, [orders])

  // Multi-selection handler
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      const allIds = new Set(paginatedOrders.map((o) => o.order_no))
      setSelectedMulti(allIds)
    } else {
      setSelectedMulti(new Set())
    }
  }

  const handleToggleRowSelect = (orderNo: number) => {
    setSelectedOrderNo(orderNo)
    setSelectedMulti((prev) => {
      const next = new Set(prev)
      if (next.has(orderNo)) {
        next.delete(orderNo)
      } else {
        next.add(orderNo)
      }
      return next
    })
  }

  // Fetch full details of an order
  const fetchOrderDetail = async (orderNo: number) => {
    setLoadingDetail(true)
    try {
      const res = await fetch(`/api/v1/car/orders/${orderNo}`)
      if (!res.ok) throw new Error("Failed to load car order detail")
      const data: OrderDetail = await res.json()
      setDetailOrder(data)
      return data
    } catch (err: any) {
      alert(`ไม่สามารถดึงข้อมูลรายละเอียด: ${err.message}`)
      return null
    } finally {
      setLoadingDetail(false)
    }
  }

  // Open Full Detail Modal (F5 / Double click)
  const handleOpenDetailModal = async (order: CarOrder) => {
    setSelectedOrderNo(order.order_no)
    const data = await fetchOrderDetail(order.order_no)
    if (data) {
      setActiveDetailTab("general")
      setIsDetailModalOpen(true)
    }
  }

  // Open Release Modal (AS/400 CRM290 F4)
  const handleOpenReleaseModal = (targetOrder?: CarOrder) => {
    let targets: CarOrder[] = []
    if (targetOrder) {
      targets = [targetOrder]
    } else if (selectedMulti.size > 0) {
      targets = orders.filter((o) => selectedMulti.has(o.order_no))
    } else if (selectedOrderNo) {
      const found = orders.find((o) => o.order_no === selectedOrderNo)
      if (found) targets = [found]
    }

    if (targets.length === 0) {
      alert("กรุณาเลือกใบขอซื้อรถยนต์ที่ต้องการปล่อยอนุมัติอย่างน้อย 1 รายการ")
      return
    }

    // Set today as default date in DD/MM/YY format
    const today = new Date()
    const dd = String(today.getDate()).padStart(2, "0")
    const mm = String(today.getMonth() + 1).padStart(2, "0")
    const yy = String(today.getFullYear()).slice(-2)
    setReleaseDate(`${dd}/${mm}/${yy}`)

    setReleaseTargetOrders(targets)
    setReleaseNote1("")
    setReleaseNote2("")
    setReleaseNote3("")
    setIsReleaseModalOpen(true)
  }

  // Submit Release Approval
  const handleSubmitRelease = async () => {
    if (releaseTargetOrders.length === 0) return
    setSubmittingRelease(true)
    try {
      if (releaseTargetOrders.length === 1) {
        const orderNo = releaseTargetOrders[0].order_no
        const res = await fetch(`/api/v1/car/orders/${orderNo}/cancel-approval`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cancelled_by: "Admin",
            note1: releaseNote1,
            note2: releaseNote2,
            note3: releaseNote3,
            notes: [releaseNote1, releaseNote2, releaseNote3].filter(Boolean).join(" | "),
          }),
        })
        if (!res.ok) {
          const errData = await res.json()
          throw new Error(errData.detail || "Release approval failed")
        }
      } else {
        const orderNos = releaseTargetOrders.map((o) => o.order_no)
        const res = await fetch(`/api/v1/car/orders/batch-cancel-approval`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            order_nos: orderNos,
            cancelled_by: "Admin",
            note1: releaseNote1,
            note2: releaseNote2,
            note3: releaseNote3,
            notes: [releaseNote1, releaseNote2, releaseNote3].filter(Boolean).join(" | "),
          }),
        })
        if (!res.ok) {
          const errData = await res.json()
          throw new Error(errData.detail || "Batch release failed")
        }
      }

      alert(`ปล่อยการอนุมัติใบสั่งจองรถยนต์ ${releaseTargetOrders.length} รายการ เรียบร้อยแล้ว (สามารถนำกลับไปแก้ไขข้อมูลได้)`)
      setIsReleaseModalOpen(false)
      setIsDetailModalOpen(false)
      setSelectedMulti(new Set())
      fetchOrders()
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาดในการปล่อยอนุมัติ: ${err.message}`)
    } finally {
      setSubmittingRelease(false)
    }
  }

  // Open Approve Modal (AS/400 CRM290 F1)
  const handleOpenApproveModal = (targetOrder?: CarOrder) => {
    let targets: CarOrder[] = []
    if (targetOrder) {
      targets = [targetOrder]
    } else if (selectedMulti.size > 0) {
      targets = orders.filter((o) => selectedMulti.has(o.order_no))
    } else if (selectedOrderNo) {
      const found = orders.find((o) => o.order_no === selectedOrderNo)
      if (found) targets = [found]
    }

    if (targets.length === 0) {
      alert("กรุณาเลือกใบขอซื้อรถยนต์ที่ต้องการอนุมัติอย่างน้อย 1 รายการ")
      return
    }

    const today = new Date()
    const dd = String(today.getDate()).padStart(2, "0")
    const mm = String(today.getMonth() + 1).padStart(2, "0")
    const yy = String(today.getFullYear()).slice(-2)
    setApproveDate(`${dd}/${mm}/${yy}`)

    setApproveTargetOrders(targets)
    setApproveNote1("")
    setApproveNote2("")
    setApproveNote3("")
    setIsApproveModalOpen(true)
  }

  // Submit Approval
  const handleSubmitApprove = async () => {
    if (approveTargetOrders.length === 0) return
    setSubmittingApprove(true)
    try {
      if (approveTargetOrders.length === 1) {
        const orderNo = approveTargetOrders[0].order_no
        const res = await fetch(`/api/v1/car/orders/${orderNo}/approve`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            approved_by: "Admin",
            note1: approveNote1,
            note2: approveNote2,
            notes: [approveNote1, approveNote2, approveNote3].filter(Boolean).join(" | "),
          }),
        })
        if (!res.ok) {
          const errData = await res.json()
          throw new Error(errData.detail || "Approval failed")
        }
      } else {
        const orderNos = approveTargetOrders.map((o) => o.order_no)
        const res = await fetch(`/api/v1/car/orders/batch-approve`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            order_nos: orderNos,
            approved_by: "Admin",
            notes: [approveNote1, approveNote2, approveNote3].filter(Boolean).join(" | "),
          }),
        })
        if (!res.ok) {
          const errData = await res.json()
          throw new Error(errData.detail || "Batch approve failed")
        }
      }

      alert(`อนุมัติใบสั่งจองรถยนต์ ${approveTargetOrders.length} รายการ เรียบร้อยแล้ว`)
      setIsApproveModalOpen(false)
      setIsDetailModalOpen(false)
      setSelectedMulti(new Set())
      fetchOrders()
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาดในการอนุมัติ: ${err.message}`)
    } finally {
      setSubmittingApprove(false)
    }
  }

  // Open Voucher Print Preview
  const handleOpenPrintPreview = async (order: CarOrder) => {
    try {
      const res = await fetch(`/api/v1/car/orders/${order.order_no}`)
      if (!res.ok) throw new Error("Failed to load details for printing")
      const data: OrderDetail = await res.json()
      setPrintDetail(data)
      setPrintModalOpen(true)
    } catch (err: any) {
      alert(`ไม่สามารถเปิดหน้าต่างพิมพ์ได้: ${err.message}`)
    }
  }

  // Isolated Iframe Print Engine
  const triggerIframePrint = () => {
    setIsPrinting(true)
    const printContent = document.getElementById("printable-crm290-voucher-content")
    if (!printContent) {
      window.print()
      setIsPrinting(false)
      return
    }

    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.right = "0"
    iframe.style.bottom = "0"
    iframe.style.width = "0"
    iframe.style.height = "0"
    iframe.style.border = "0"
    document.body.appendChild(iframe)

    const doc = iframe.contentWindow?.document
    if (!doc) {
      window.print()
      setIsPrinting(false)
      return
    }

    doc.open()
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>ใบปล่อยอนุมัติขายรถยนต์ - CRM290</title>
          <style>
            @page { size: A4 portrait; margin: 15mm 15mm 15mm 15mm; }
            body { font-family: 'Sarabun', 'Inter', -apple-system, sans-serif; font-size: 13px; color: #1e293b; margin: 0; padding: 0; line-height: 1.4; }
            .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
            .company { font-size: 16px; font-weight: bold; }
            .title { font-size: 18px; font-weight: bold; margin-top: 4px; }
            .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px; font-size: 12px; }
            .section-title { font-size: 13px; font-weight: bold; background: #f1f5f9; padding: 4px 8px; border-left: 4px solid #0284c7; margin: 8px 0 4px 0; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
            th, td { border: 1px solid #cbd5e1; padding: 4px 6px; font-size: 12px; }
            th { background: #f8fafc; font-weight: bold; text-align: left; }
            .text-right { text-align: right; }
            .text-center { text-align: center; }
            .signatures { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; margin-top: 24px; text-align: center; font-size: 11px; }
            .sig-line { border-top: 1px solid #94a3b8; margin-top: 40px; padding-top: 4px; }
          </style>
        </head>
        <body>
          ${printContent.innerHTML}
        </body>
      </html>
    `)
    doc.close()

    iframe.onload = () => {
      setTimeout(() => {
        iframe.contentWindow?.focus()
        iframe.contentWindow?.print()
        setTimeout(() => {
          document.body.removeChild(iframe)
          setIsPrinting(false)
        }, 1000)
      }, 500)
    }
  }

  // Export to Excel
  const handleExportExcel = () => {
    if (orders.length === 0) {
      alert("ไม่มีข้อมูลสำหรับส่งออก Excel")
      return
    }
    exportReportToExcel({
      reportCode: "CRM290C",
      reportTitle: "รายงานการปล่อยอนุมัติขายรถยนต์ (Car Sales Release / Approval - BIKOM5, BIKOT5)",
      params: {
        "บริษัท": "99 — บ.ระยองอีซูซุเซลส์ จก.",
        "สาขา": "00 — สำนักงานใหญ่",
        "สถานะ": statusFilter === "ALL" ? "ทั้งหมด" : statusFilter === "Y" ? "อนุมัติแล้ว" : "รอการอนุมัติ / ปล่อยอนุมัติ",
        "คำค้นหา": searchQuery || "ทั้งหมด",
      },
      headers: [
        "ลำดับ",
        "เลขที่ใบขอซื้อ",
        "วันที่ขอซื้อ",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "รุ่นรถยนต์",
        "ชื่อรุ่น",
        "เลขคัสซี",
        "เลขเครื่องยนต์",
        "พนักงานขาย",
        "ประเภทการขาย",
        "บริษัทไฟแนนซ์",
        "ราคาสุทธิ",
        "เงินดาวน์",
        "สถานะอนุมัติ",
        "วันที่อนุมัติ",
        "หมายเหตุ 1",
      ],
      rows: orders.map((o, idx) => [
        idx + 1,
        o.order_no,
        o.order_date_formatted || o.order_date,
        o.customer_code,
        o.customer_name,
        o.model_code,
        o.model_name || "",
        o.chassis_no,
        o.engine_no,
        o.salesman_name,
        o.sale_type === "S" ? "เงินสด" : "จัดไฟแนนซ์",
        o.finance_name || "",
        o.net_amount,
        o.down_payment,
        o.is_approved ? "อนุมัติแล้ว" : "รออนุมัติ",
        o.approved_date_formatted || "",
        o.note1 || "",
      ]),
      summary: {
        "รวมทั้งสิ้น (รายการ)": summaryStats.totalCount,
        "ยอดเงินรวม (บาท)": summaryStats.totalAmount,
      },
    })
  }

  // Keyboard shortcut listener (F1, F2, F3, F4, F5, F8, F10, Esc)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept when user is inside input/textarea unless it's a Function key
      const isFunctionKey = e.key.startsWith("F")
      if (!isFunctionKey && (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        return
      }

      if (e.key === "F1") {
        e.preventDefault()
        handleOpenApproveModal()
      } else if (e.key === "F2" || e.key === "F8") {
        e.preventDefault()
        if (selectedOrderNo) {
          const item = orders.find((o) => o.order_no === selectedOrderNo)
          if (item) handleOpenPrintPreview(item)
        } else if (paginatedOrders.length > 0) {
          handleOpenPrintPreview(paginatedOrders[0])
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/car-sales")
      } else if (e.key === "F4") {
        e.preventDefault()
        handleOpenReleaseModal()
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedOrderNo) {
          const item = orders.find((o) => o.order_no === selectedOrderNo)
          if (item) handleOpenDetailModal(item)
        } else if (paginatedOrders.length > 0) {
          handleOpenDetailModal(paginatedOrders[0])
        }
      } else if (e.key === "F10") {
        e.preventDefault()
        fetchOrders()
      } else if (e.key === "ArrowDown") {
        if (!isDetailModalOpen && !isReleaseModalOpen && !isApproveModalOpen && paginatedOrders.length > 0) {
          e.preventDefault()
          const currentIdx = paginatedOrders.findIndex((o) => o.order_no === selectedOrderNo)
          const nextIdx = currentIdx < paginatedOrders.length - 1 ? currentIdx + 1 : 0
          setSelectedOrderNo(paginatedOrders[nextIdx].order_no)
        }
      } else if (e.key === "ArrowUp") {
        if (!isDetailModalOpen && !isReleaseModalOpen && !isApproveModalOpen && paginatedOrders.length > 0) {
          e.preventDefault()
          const currentIdx = paginatedOrders.findIndex((o) => o.order_no === selectedOrderNo)
          const prevIdx = currentIdx > 0 ? currentIdx - 1 : paginatedOrders.length - 1
          setSelectedOrderNo(paginatedOrders[prevIdx].order_no)
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    orders,
    paginatedOrders,
    selectedOrderNo,
    selectedMulti,
    isDetailModalOpen,
    isReleaseModalOpen,
    isApproveModalOpen,
    fetchOrders,
    router,
  ])

  return (
    <div className="flex flex-col min-h-screen pb-24 bg-slate-50 dark:bg-slate-950">
      {/* ─────────────────────────────────────────────────────────────
          1. Header Section adhering to Golden Standard Image 1 & AS/400
      ───────────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-rose-600 via-rose-500 to-amber-500 flex items-center justify-center shadow-md shadow-rose-500/20 text-white">
              <Unlock className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  CRM290C: บันทึก การปล่อยอนุมัติขายรถยนต์
                </h1>
                <Badge variant="outline" className="font-mono text-xs bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400">
                  CRM290C
                </Badge>
                <Badge variant="secondary" className="font-mono text-xs hidden sm:inline-flex">
                  ISZLIB / CARSRC / CRM290
                </Badge>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ระบบขายรถยนต์ — ปล่อยการอนุมัติและจัดการสถานะการอนุมัติใบขอซื้อรถยนต์ เพื่อเปิดให้แก้ไขข้อมูลและสัญญา (DSPF: CRM290S | Table: BIKOM5, BIKOT5)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchOrders}
              className="gap-1.5 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              <span>รีเฟรช (F10)</span>
            </Button>
            <Button
              size="sm"
              onClick={() => handleOpenReleaseModal()}
              className="gap-1.5 text-xs bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white shadow-sm font-semibold"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>ปล่อยอนุมัติ (F4)</span>
            </Button>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          2. Filter & Search Bar
      ───────────────────────────────────────────────────────────── */}
      <div className="p-6 pb-2 space-y-4 max-w-7xl mx-auto w-full">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-col md:flex-row items-center gap-3">
          {/* Search box */}
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหาเลขที่ใบขอซื้อ, รหัส/ชื่อลูกค้า, เลขคัสซี, เลขเครื่องยนต์, พนักงานขาย, รุ่นรถ..."
              className="pl-9 text-xs h-9 bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Status Tabs */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
            <button
              onClick={() => {
                setStatusFilter("Y")
                setPage(1)
              }}
              className={cn(
                "px-3 py-1.5 rounded-md font-medium transition-colors",
                statusFilter === "Y"
                  ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm font-semibold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              )}
            >
              อนุมัติแล้ว ({summaryStats.approvedCount})
            </button>
            <button
              onClick={() => {
                setStatusFilter("ALL")
                setPage(1)
              }}
              className={cn(
                "px-3 py-1.5 rounded-md font-medium transition-colors",
                statusFilter === "ALL"
                  ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm font-semibold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              )}
            >
              ทั้งหมด ({summaryStats.totalCount})
            </button>
            <button
              onClick={() => {
                setStatusFilter("N")
                setPage(1)
              }}
              className={cn(
                "px-3 py-1.5 rounded-md font-medium transition-colors",
                statusFilter === "N"
                  ? "bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-400 shadow-sm font-semibold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              )}
            >
              รออนุมัติ / ปล่อยแล้ว ({summaryStats.pendingCount})
            </button>
          </div>

          {/* Date range with AS400DatePicker */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 whitespace-nowrap">วันที่ขอซื้อ:</span>
            <div className="w-32">
              <AS400DatePicker
                value={dateFrom}
                onChange={(val) => {
                  setDateFrom(val)
                  setPage(1)
                }}
              />
            </div>
            <span className="text-xs text-slate-400">-</span>
            <div className="w-32">
              <AS400DatePicker
                value={dateTo}
                onChange={(val) => {
                  setDateTo(val)
                  setPage(1)
                }}
              />
            </div>
            {(dateFrom || dateTo) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDateFrom("")
                  setDateTo("")
                }}
                className="h-9 px-2 text-xs text-slate-500 hover:text-red-600"
                title="ล้างช่วงวันที่"
              >
                <X className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          3. Data Table Section adhering to Quadruple-Check Protocol
      ───────────────────────────────────────────────────────────── */}
      <div className="p-6 pt-2 max-w-7xl mx-auto w-full flex-1">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800/80 sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-12 text-center">
                    <input
                      type="checkbox"
                      checked={paginatedOrders.length > 0 && paginatedOrders.every((o) => selectedMulti.has(o.order_no))}
                      onChange={(e) => handleSelectAll(e.target.checked)}
                      className="rounded border-slate-300 text-rose-600 focus:ring-rose-500 w-4 h-4 cursor-pointer"
                    />
                  </TableHead>
                  <TableHead className="w-24 text-center font-bold text-slate-700 dark:text-slate-200 text-xs">
                    เลขที่ใบขอซื้อ
                  </TableHead>
                  <TableHead className="w-24 text-center font-bold text-slate-700 dark:text-slate-200 text-xs">
                    วันที่ขอซื้อ
                  </TableHead>
                  <TableHead className="w-28 font-bold text-slate-700 dark:text-slate-200 text-xs">
                    รหัสลูกค้า
                  </TableHead>
                  <TableHead className="min-w-[160px] font-bold text-slate-700 dark:text-slate-200 text-xs">
                    ชื่อลูกค้า
                  </TableHead>
                  <TableHead className="min-w-[140px] font-bold text-slate-700 dark:text-slate-200 text-xs">
                    รุ่นรถยนต์
                  </TableHead>
                  <TableHead className="min-w-[160px] font-bold text-slate-700 dark:text-slate-200 text-xs">
                    เลขคัสซี / เลขเครื่อง
                  </TableHead>
                  <TableHead className="w-24 text-center font-bold text-slate-700 dark:text-slate-200 text-xs">
                    ประเภทขาย
                  </TableHead>
                  <TableHead className="w-32 text-right font-bold text-slate-700 dark:text-slate-200 text-xs">
                    ราคาสุทธิ (บาท)
                  </TableHead>
                  <TableHead className="w-28 text-right font-bold text-slate-700 dark:text-slate-200 text-xs">
                    เงินดาวน์
                  </TableHead>
                  <TableHead className="w-32 text-center font-bold text-slate-700 dark:text-slate-200 text-xs">
                    สถานะการอนุมัติ
                  </TableHead>
                  <TableHead className="min-w-[140px] font-bold text-slate-700 dark:text-slate-200 text-xs">
                    หมายเหตุ / เหตุผล
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-48 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="w-6 h-6 animate-spin text-rose-500" />
                        <span className="text-xs">กำลังโหลดข้อมูลใบขอซื้อรถยนต์...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedOrders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-48 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Car className="w-8 h-8 text-slate-300" />
                        <span className="text-sm font-medium">ไม่พบรายการใบขอซื้อรถยนต์ตามเงื่อนไข</span>
                        <span className="text-xs text-slate-400">ลองเปลี่ยนคำค้นหา หรือปรับตัวกรองสถานะ</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedOrders.map((order) => {
                    const isSelected = selectedOrderNo === order.order_no
                    const isChecked = selectedMulti.has(order.order_no)
                    return (
                      <TableRow
                        key={order.order_no}
                        onClick={() => setSelectedOrderNo(order.order_no)}
                        onDoubleClick={() => handleOpenDetailModal(order)}
                        className={cn(
                          "cursor-pointer text-xs transition-colors group",
                          isSelected
                            ? "bg-rose-50/80 dark:bg-rose-950/30 border-l-4 border-rose-600 font-medium"
                            : isChecked
                            ? "bg-rose-50/40 dark:bg-rose-950/20"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                        )}
                        title="ดับเบิลคลิกเพื่อดูรายละเอียดฉบับเต็ม (F5 / Enter)"
                      >
                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleRowSelect(order.order_no)}
                            className="rounded border-slate-300 text-rose-600 focus:ring-rose-500 w-4 h-4 cursor-pointer"
                          />
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-blue-600 dark:text-blue-400 hover:underline">
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenDetailModal(order)
                            }}
                          >
                            {order.order_no}
                          </button>
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-600 dark:text-slate-300">
                          {order.order_date_formatted || order.order_date}
                        </TableCell>
                        <TableCell className="font-mono text-slate-700 dark:text-slate-300">
                          {order.customer_code}
                        </TableCell>
                        <TableCell className="font-medium text-slate-900 dark:text-slate-100 max-w-[200px] truncate">
                          {order.customer_name}
                        </TableCell>
                        <TableCell className="text-slate-700 dark:text-slate-300">
                          <div className="font-medium">{order.model_code}</div>
                          {order.model_name && (
                            <div className="text-[11px] text-slate-400 truncate max-w-[150px]">
                              {order.model_name}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          <div className="font-bold text-slate-800 dark:text-slate-200">{order.chassis_no || "-"}</div>
                          <div className="text-slate-400">ENG: {order.engine_no || "-"}</div>
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] font-normal",
                              order.sale_type === "S"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400"
                                : "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-400"
                            )}
                          >
                            {order.sale_type === "S" ? "เงินสด (Cash)" : "ไฟแนนซ์"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                          {formatCurrency(order.net_amount)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-slate-600 dark:text-slate-300">
                          {formatCurrency(order.down_payment)}
                        </TableCell>
                        <TableCell className="text-center">
                          {order.is_approved ? (
                            <div className="flex flex-col items-center">
                              <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-[10px] gap-1 shadow-xs">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>อนุมัติแล้ว</span>
                              </Badge>
                              {order.approved_date_formatted && (
                                <span className="text-[10px] text-slate-400 mt-0.5">
                                  {order.approved_date_formatted}
                                </span>
                              )}
                            </div>
                          ) : (
                            <Badge
                              variant="outline"
                              className="bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-400 text-[10px] gap-1"
                            >
                              <Clock className="w-3 h-3" />
                              <span>รออนุมัติ / ปล่อยแล้ว</span>
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-slate-500 dark:text-slate-400 max-w-[160px] truncate text-[11px]">
                          {order.note1 || order.note2 || "-"}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          4. Sticky Floating Footer adhering strictly to Golden Standard Image 1
             NO redundant text below buttons!
      ───────────────────────────────────────────────────────────── */}
      <footer className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-6 py-2.5 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        {/* Left Side: Summary Metrics */}
        <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
          <span>
            รวมทั้งสิ้น <strong className="font-bold text-slate-900 dark:text-slate-100">{summaryStats.totalCount}</strong> รายการ
          </span>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span>
            ยอดเงินรวม <strong className="font-bold text-emerald-600 dark:text-emerald-400">{formatCurrency(summaryStats.totalAmount)}</strong> บาท
          </span>
          <span className="text-slate-300 dark:text-slate-700 hidden md:inline">|</span>
          <span className="hidden md:inline text-slate-500">
            (อนุมัติแล้ว: <span className="font-semibold text-emerald-600">{summaryStats.approvedCount}</span> | รออนุมัติ: <span className="font-semibold text-amber-600">{summaryStats.pendingCount}</span>)
          </span>
        </div>

        {/* Center: Pagination */}
        <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
          <span>หน้า</span>
          <strong className="font-bold text-slate-900 dark:text-slate-100">{page}</strong>
          <span>จาก</span>
          <strong className="font-bold text-slate-900 dark:text-slate-100">{totalPages}</strong>
          <div className="flex items-center gap-1 ml-2">
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        {/* Right Side: Action Buttons matching AS/400 Function Keys */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* F4: ปล่อยอนุมัติ (Primary AS/400 CRM290 action) */}
          <Button
            size="sm"
            onClick={() => handleOpenReleaseModal()}
            className="gap-1.5 text-xs bg-rose-600 hover:bg-rose-700 text-white shadow-xs font-semibold"
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>ปล่อยอนุมัติ (F4)</span>
          </Button>

          {/* F1: อนุมัติ */}
          <Button
            size="sm"
            onClick={() => handleOpenApproveModal()}
            className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs font-semibold"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>อนุมัติ (F1)</span>
          </Button>

          {/* F5: ดูรายละเอียด */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (selectedOrderNo) {
                const item = orders.find((o) => o.order_no === selectedOrderNo)
                if (item) handleOpenDetailModal(item)
              } else if (paginatedOrders.length > 0) {
                handleOpenDetailModal(paginatedOrders[0])
              }
            }}
            className="gap-1.5 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>ดูรายละเอียด (F5)</span>
          </Button>

          {/* F2 / F8: พิมพ์เอกสาร */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (selectedOrderNo) {
                const item = orders.find((o) => o.order_no === selectedOrderNo)
                if (item) handleOpenPrintPreview(item)
              } else if (paginatedOrders.length > 0) {
                handleOpenPrintPreview(paginatedOrders[0])
              }
            }}
            className="gap-1.5 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>พิมพ์ (F2)</span>
          </Button>

          {/* ส่งออก Excel */}
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="gap-1.5 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-400"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>ส่งออก Excel</span>
          </Button>

          {/* F3: ออก */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/car-sales")}
            className="gap-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>ออก (F3)</span>
          </Button>
        </div>
      </footer>

      {/* ─────────────────────────────────────────────────────────────
          MODAL 1: ปล่อยการอนุมัติใบขอซื้อรถยนต์ (AS/400 CRM290 F4 / SCRN04 / SCRN07)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isReleaseModalOpen} onOpenChange={setIsReleaseModalOpen}>
        <DialogContent className="max-w-xl bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 p-0 overflow-hidden shadow-2xl">
          <DialogHeader className="px-6 py-4 bg-gradient-to-r from-rose-600 to-red-600 text-white flex flex-row items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-white/20 rounded-lg">
                <Unlock className="w-5 h-5 text-white" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-white">
                  บันทึก การปล่อยอนุมัติขายรถยนต์ (Release Approval)
                </DialogTitle>
                <p className="text-xs text-rose-100 mt-0.5 font-mono">
                  DSPF: CRM290S / Format: SCRN04, SCRN07 | Table: BIKOM5, BIKOT5
                </p>
              </div>
            </div>
          </DialogHeader>

          <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
            {/* Warning alert */}
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg flex items-start gap-2.5 text-amber-800 dark:text-amber-300 text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">คำเตือนการปล่อยอนุมัติ (Release Confirmation):</span>
                <p className="mt-0.5 leading-relaxed text-slate-700 dark:text-slate-300">
                  ระบบจะทำการยกเลิกสถานะอนุมัติของใบขอซื้อ (เปลี่ยนเป็น <code className="font-mono text-amber-700 bg-amber-100/80 px-1 rounded">APPOM5 = 'N'</code>) เพื่อเปิดให้พนักงานขายหรือฝ่ายสินเชื่อสามารถเข้าไปแก้ไขรายละเอียดของใบขอซื้อ, สัญญาไฟแนนซ์ หรืออุปกรณ์ตกแต่งได้อีกครั้ง
                </p>
              </div>
            </div>

            {/* Target orders summary list */}
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                รายการใบขอซื้อที่เลือก ({releaseTargetOrders.length} รายการ):
              </label>
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-36 overflow-y-auto bg-slate-50/50 dark:bg-slate-900/50">
                {releaseTargetOrders.map((o) => (
                  <div key={o.order_no} className="p-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold font-mono text-blue-600 dark:text-blue-400">
                        เลขที่ #{o.order_no}
                        <span className="text-slate-400 font-normal ml-2">({o.customer_name})</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {o.model_code} | คัสซี: {o.chassis_no || "-"}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-bold text-slate-800 dark:text-slate-200">
                        {formatCurrency(o.net_amount)} บาท
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {o.is_approved ? "สถานะ: อนุมัติแล้ว" : "สถานะ: รออนุมัติ"}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Release Date */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                วันที่ปล่อยอนุมัติ:
              </label>
              <div className="sm:col-span-2">
                <AS400DatePicker
                  value={releaseDate}
                  onChange={setReleaseDate}
                />
              </div>
            </div>

            {/* Remarks Lines 1, 2, 3 (AS/400 NAR#1, NAR#2, NAR#3 max 30 chars each) */}
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                เหตุผลการปล่อยอนุมัติ (บันทึกหมายเหตุ 3 บรรทัดตามแบบ AS/400):
              </label>

              {/* Quick Chips */}
              <div className="flex flex-wrap gap-1.5 mb-2">
                {RELEASE_REMARK_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      if (!releaseNote1) setReleaseNote1(chip.slice(0, 30))
                      else if (!releaseNote2) setReleaseNote2(chip.slice(0, 30))
                      else setReleaseNote3(chip.slice(0, 30))
                    }}
                    className="text-[10px] bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 px-2 py-0.5 rounded border border-slate-200 transition-colors"
                  >
                    + {chip}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <Input
                  value={releaseNote1}
                  onChange={(e) => setReleaseNote1(e.target.value.slice(0, 30))}
                  placeholder="หมายเหตุบรรทัดที่ 1 (เช่น ขอเปลี่ยนเงื่อนไขสัญญาไฟแนนซ์)"
                  maxLength={30}
                  className="text-xs h-8"
                />
                <Input
                  value={releaseNote2}
                  onChange={(e) => setReleaseNote2(e.target.value.slice(0, 30))}
                  placeholder="หมายเหตุบรรทัดที่ 2 (เพิ่มเติม)"
                  maxLength={30}
                  className="text-xs h-8"
                />
                <Input
                  value={releaseNote3}
                  onChange={(e) => setReleaseNote3(e.target.value.slice(0, 30))}
                  placeholder="หมายเหตุบรรทัดที่ 3 (เพิ่มเติม)"
                  maxLength={30}
                  className="text-xs h-8"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="px-6 py-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsReleaseModalOpen(false)}
              className="text-xs"
              disabled={submittingRelease}
            >
              ยกเลิก (Esc)
            </Button>
            <Button
              size="sm"
              onClick={handleSubmitRelease}
              disabled={submittingRelease}
              className="gap-1.5 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
            >
              <Unlock className={cn("w-3.5 h-3.5", submittingRelease && "animate-spin")} />
              <span>ยืนยันปล่อยอนุมัติ (F4)</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          MODAL 2: บันทึกการอนุมัติใบขอซื้อรถยนต์ (AS/400 CRM290 F1 / SCRN04)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isApproveModalOpen} onOpenChange={setIsApproveModalOpen}>
        <DialogContent className="max-w-xl bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 p-0 overflow-hidden shadow-2xl">
          <DialogHeader className="px-6 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex flex-row items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-white/20 rounded-lg">
                <CheckCircle2 className="w-5 h-5 text-white" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-white">
                  บันทึก การอนุมัติขายรถยนต์ (Approve Order)
                </DialogTitle>
                <p className="text-xs text-emerald-100 mt-0.5 font-mono">
                  DSPF: CRM290S / Format: SCRN04 | Table: BIKOM5, BIKOT5
                </p>
              </div>
            </div>
          </DialogHeader>

          <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
            {/* Target orders summary list */}
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                รายการใบขอซื้อที่เลือกอนุมัติ ({approveTargetOrders.length} รายการ):
              </label>
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-36 overflow-y-auto bg-slate-50/50 dark:bg-slate-900/50">
                {approveTargetOrders.map((o) => (
                  <div key={o.order_no} className="p-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold font-mono text-emerald-600 dark:text-emerald-400">
                        เลขที่ #{o.order_no}
                        <span className="text-slate-400 font-normal ml-2">({o.customer_name})</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {o.model_code} | คัสซี: {o.chassis_no || "-"}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-bold text-slate-800 dark:text-slate-200">
                        {formatCurrency(o.net_amount)} บาท
                      </div>
                      <div className="text-[10px] text-slate-400">
                        ดาวน์: {formatCurrency(o.down_payment)} บาท
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Approval Date */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                วันที่อนุมัติ:
              </label>
              <div className="sm:col-span-2">
                <AS400DatePicker
                  value={approveDate}
                  onChange={setApproveDate}
                />
              </div>
            </div>

            {/* Remarks Lines 1, 2, 3 */}
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                บันทึกหมายเหตุการอนุมัติ (NAR#1, NAR#2, NAR#3):
              </label>

              {/* Quick Chips */}
              <div className="flex flex-wrap gap-1.5 mb-2">
                {APPROVE_REMARK_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      if (!approveNote1) setApproveNote1(chip.slice(0, 30))
                      else if (!approveNote2) setApproveNote2(chip.slice(0, 30))
                      else setApproveNote3(chip.slice(0, 30))
                    }}
                    className="text-[10px] bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 px-2 py-0.5 rounded border border-slate-200 transition-colors"
                  >
                    + {chip}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <Input
                  value={approveNote1}
                  onChange={(e) => setApproveNote1(e.target.value.slice(0, 30))}
                  placeholder="หมายเหตุบรรทัดที่ 1 (เช่น ตรวจสอบเอกสารสินเชื่อผ่านแล้ว)"
                  maxLength={30}
                  className="text-xs h-8"
                />
                <Input
                  value={approveNote2}
                  onChange={(e) => setApproveNote2(e.target.value.slice(0, 30))}
                  placeholder="หมายเหตุบรรทัดที่ 2"
                  maxLength={30}
                  className="text-xs h-8"
                />
                <Input
                  value={approveNote3}
                  onChange={(e) => setApproveNote3(e.target.value.slice(0, 30))}
                  placeholder="หมายเหตุบรรทัดที่ 3"
                  maxLength={30}
                  className="text-xs h-8"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="px-6 py-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsApproveModalOpen(false)}
              className="text-xs"
              disabled={submittingApprove}
            >
              ยกเลิก (Esc)
            </Button>
            <Button
              size="sm"
              onClick={handleSubmitApprove}
              disabled={submittingApprove}
              className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
            >
              <CheckCircle2 className={cn("w-3.5 h-3.5", submittingApprove && "animate-spin")} />
              <span>ยืนยันอนุมัติ (F1)</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          MODAL 3: รายละเอียดใบขอซื้อรถยนต์ฉบับเต็ม (AS/400 CRM290 F5 / SCRN03)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isDetailModalOpen} onOpenChange={setIsDetailModalOpen}>
        <DialogContent className="max-w-4xl bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 p-0 overflow-hidden shadow-2xl">
          <DialogHeader className="px-6 py-4 bg-slate-900 text-white flex flex-row items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-600 rounded-lg text-white">
                <Car className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-white flex items-center gap-2">
                  รายละเอียดใบขอซื้อรถยนต์ #{detailOrder?.order_no}
                  {detailOrder?.is_approved ? (
                    <Badge className="bg-emerald-500 text-white text-[10px]">อนุมัติแล้ว</Badge>
                  ) : (
                    <Badge className="bg-amber-500 text-white text-[10px]">รออนุมัติ / ปล่อยแล้ว</Badge>
                  )}
                </DialogTitle>
                <p className="text-xs text-slate-300 font-mono mt-0.5">
                  DSPF: CRM290S / Format: SCRN03, SCRDA01, IDFSFL | Table: BIKOM5, BIKOT5
                </p>
              </div>
            </div>
          </DialogHeader>

          {loadingDetail || !detailOrder ? (
            <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
              <RefreshCw className="w-6 h-6 animate-spin text-blue-500" />
              <span className="text-xs">กำลังดึงข้อมูลใบขอซื้อและตารางย่อย...</span>
            </div>
          ) : (
            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Tab navigation */}
              <div className="flex border-b border-slate-200 dark:border-slate-800 gap-1 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveDetailTab("general")}
                  className={cn(
                    "px-4 py-2 border-b-2 font-medium transition-colors",
                    activeDetailTab === "general"
                      ? "border-blue-600 text-blue-600 dark:text-blue-400 font-bold"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  )}
                >
                  1. ข้อมูลรถยนต์และลูกค้า
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDetailTab("pricing")}
                  className={cn(
                    "px-4 py-2 border-b-2 font-medium transition-colors",
                    activeDetailTab === "pricing"
                      ? "border-blue-600 text-blue-600 dark:text-blue-400 font-bold"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  )}
                >
                  2. ราคาและเงื่อนไขการเงิน
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDetailTab("accessories")}
                  className={cn(
                    "px-4 py-2 border-b-2 font-medium transition-colors flex items-center gap-1.5",
                    activeDetailTab === "accessories"
                      ? "border-blue-600 text-blue-600 dark:text-blue-400 font-bold"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  )}
                >
                  <span>3. ของแถมและอุปกรณ์ (SCRDA01)</span>
                  <Badge variant="secondary" className="text-[10px] px-1 py-0 h-4">
                    {detailOrder.accessories?.length || 0}
                  </Badge>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDetailTab("deposits")}
                  className={cn(
                    "px-4 py-2 border-b-2 font-medium transition-colors flex items-center gap-1.5",
                    activeDetailTab === "deposits"
                      ? "border-blue-600 text-blue-600 dark:text-blue-400 font-bold"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  )}
                >
                  <span>4. เงินรับล่วงหน้า / มัดจำ (IDFSFL)</span>
                  <Badge variant="secondary" className="text-[10px] px-1 py-0 h-4">
                    {detailOrder.deposits?.length || 0}
                  </Badge>
                </button>
              </div>

              {/* Tab 1: General Info */}
              {activeDetailTab === "general" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* Customer Card */}
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100 text-sm border-b pb-1.5 border-slate-200 dark:border-slate-700">
                      <User className="w-4 h-4 text-blue-600" />
                      <span>ข้อมูลลูกค้าและพนักงานขาย</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <span className="text-slate-400">รหัสลูกค้า:</span>
                      <span className="col-span-2 font-mono font-bold text-slate-800 dark:text-slate-200">
                        {detailOrder.customer_code}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <span className="text-slate-400">ชื่อลูกค้า:</span>
                      <span className="col-span-2 font-semibold text-slate-900 dark:text-slate-100">
                        {detailOrder.customer_name}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <span className="text-slate-400">เลขประจำตัวผู้เสียภาษี:</span>
                      <span className="col-span-2 font-mono text-slate-600 dark:text-slate-300">
                        {detailOrder.customer_tax_id || "-"}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <span className="text-slate-400">โทรศัพท์:</span>
                      <span className="col-span-2 text-slate-700 dark:text-slate-300">
                        {detailOrder.customer_phone || "-"}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <span className="text-slate-400">พนักงานขาย:</span>
                      <span className="col-span-2 text-slate-800 dark:text-slate-200 font-medium">
                        {detailOrder.salesman_name || detailOrder.salesman_code || "-"}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <span className="text-slate-400">กำหนดส่งมอบ:</span>
                      <span className="col-span-2 text-slate-700 dark:text-slate-300">
                        {detailOrder.delivery_date_formatted || "-"}
                      </span>
                    </div>
                  </div>

                  {/* Vehicle Specs Card */}
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100 text-sm border-b pb-1.5 border-slate-200 dark:border-slate-700">
                      <Car className="w-4 h-4 text-emerald-600" />
                      <span>ข้อมูลรถยนต์และคลังสินค้า</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <span className="text-slate-400">รุ่นรถยนต์:</span>
                      <span className="col-span-2 font-bold text-slate-800 dark:text-slate-200">
                        {detailOrder.model_code} {detailOrder.model_name && `(${detailOrder.model_name})`}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <span className="text-slate-400">สีรถยนต์:</span>
                      <span className="col-span-2 text-slate-700 dark:text-slate-300">
                        {detailOrder.color_code} {detailOrder.color_name && `(${detailOrder.color_name})`}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <span className="text-slate-400">เลขคัสซี (Chassis):</span>
                      <span className="col-span-2 font-mono font-bold text-rose-700 dark:text-rose-400">
                        {detailOrder.chassis_no || "-"}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <span className="text-slate-400">เลขเครื่องยนต์:</span>
                      <span className="col-span-2 font-mono font-bold text-slate-800 dark:text-slate-200">
                        {detailOrder.engine_no || "-"}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <span className="text-slate-400">คลังจัดเก็บ:</span>
                      <span className="col-span-2 text-slate-700 dark:text-slate-300">
                        {detailOrder.warehouse} {detailOrder.warehouse_name && `(${detailOrder.warehouse_name})`}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: Pricing & Finance */}
              {activeDetailTab === "pricing" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* Pricing Breakdown */}
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100 text-sm border-b pb-1.5 border-slate-200 dark:border-slate-700">
                      <DollarSign className="w-4 h-4 text-emerald-600" />
                      <span>ราคารถยนต์และส่วนลด</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500">ราคาขายตัวรถ:</span>
                      <span className="font-mono font-medium">{formatCurrency(detailOrder.unit_price)} บาท</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500">ส่วนลด ({detailOrder.discount_pct}%):</span>
                      <span className="font-mono text-red-600 font-medium">-{formatCurrency(detailOrder.discount_amount)} บาท</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500">ราคาสุทธิ (Net Amount):</span>
                      <span className="font-mono font-bold text-emerald-600 text-sm">{formatCurrency(detailOrder.net_amount)} บาท</span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-500">ภาษีมูลค่าเพิ่ม (VAT 7%):</span>
                      <span className="font-mono text-slate-600">{formatCurrency(detailOrder.tax_amount)} บาท</span>
                    </div>
                  </div>

                  {/* Finance Terms */}
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100 text-sm border-b pb-1.5 border-slate-200 dark:border-slate-700">
                      <Building2 className="w-4 h-4 text-blue-600" />
                      <span>เงื่อนไขการชำระเงินและสินเชื่อ</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500">ประเภทการขาย:</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {detailOrder.sale_type === "S" ? "เงินสด (Cash)" : "จัดไฟแนนซ์ (Finance)"}
                      </span>
                    </div>
                    {detailOrder.sale_type !== "S" && (
                      <>
                        <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">บริษัทไฟแนนซ์:</span>
                          <span className="font-medium text-slate-800 dark:text-slate-200">{detailOrder.finance_name || detailOrder.finance_code || "-"}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">เงินดาวน์:</span>
                          <span className="font-mono font-bold text-blue-600">{formatCurrency(detailOrder.down_payment)} บาท</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">จำนวนงวด / อัตราดอกเบี้ย:</span>
                          <span className="font-mono">{detailOrder.terms_months} งวด ({detailOrder.interest_rate}%)</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="text-slate-500">ค่างวดต่อเดือน:</span>
                          <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{formatCurrency(detailOrder.monthly_payment)} บาท</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 3: Accessories SCRDA01 */}
              {activeDetailTab === "accessories" && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <Table className="text-xs">
                    <TableHeader className="bg-slate-50 dark:bg-slate-800/80">
                      <TableRow>
                        <TableHead className="w-12 text-center">ลำดับ</TableHead>
                        <TableHead>รายการของแถม / อุปกรณ์ตกแต่ง</TableHead>
                        <TableHead className="w-20 text-center">คลัง</TableHead>
                        <TableHead className="w-20 text-right">จำนวน</TableHead>
                        <TableHead className="w-28 text-right">ราคาต่อหน่วย</TableHead>
                        <TableHead className="w-28 text-right">มูลค่ารวม</TableHead>
                        <TableHead className="w-24 text-center">ประเภท</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detailOrder.accessories && detailOrder.accessories.length > 0 ? (
                        detailOrder.accessories.map((acc, idx) => (
                          <TableRow key={idx}>
                            <TableCell className="text-center font-mono">{idx + 1}</TableCell>
                            <TableCell className="font-medium">{acc.item_name}</TableCell>
                            <TableCell className="text-center font-mono">{acc.warehouse || "-"}</TableCell>
                            <TableCell className="text-right font-mono">{acc.quantity}</TableCell>
                            <TableCell className="text-right font-mono">{formatCurrency(acc.unit_price)}</TableCell>
                            <TableCell className="text-right font-mono font-bold">{formatCurrency(acc.total_amount)}</TableCell>
                            <TableCell className="text-center">
                              <Badge variant="outline" className={acc.is_free ? "text-emerald-600 bg-emerald-50 border-emerald-200" : "text-slate-600"}>
                                {acc.is_free ? "แถมฟรี" : "คิดเงิน"}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={7} className="h-24 text-center text-slate-400">
                            ไม่มีรายการของแถมหรืออุปกรณ์ตกแต่ง
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}

              {/* Tab 4: Deposits IDFSFL */}
              {activeDetailTab === "deposits" && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <Table className="text-xs">
                    <TableHeader className="bg-slate-50 dark:bg-slate-800/80">
                      <TableRow>
                        <TableHead className="w-12 text-center">ลำดับ</TableHead>
                        <TableHead className="w-28 text-center">เลขที่ใบรับเงิน</TableHead>
                        <TableHead className="w-24 text-center">วันที่รับ</TableHead>
                        <TableHead className="w-32 text-right">จำนวนเงิน (บาท)</TableHead>
                        <TableHead className="w-24 text-center">วิธีชำระ</TableHead>
                        <TableHead className="w-32">ธนาคาร / เลขที่เช็ค</TableHead>
                        <TableHead>วัตถุประสงค์ / หมายเหตุ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detailOrder.deposits && detailOrder.deposits.length > 0 ? (
                        detailOrder.deposits.map((dep, idx) => (
                          <TableRow key={idx}>
                            <TableCell className="text-center font-mono">{idx + 1}</TableCell>
                            <TableCell className="text-center font-mono font-bold text-blue-600">{dep.deposit_doc_no}</TableCell>
                            <TableCell className="text-center font-mono">{dep.deposit_date_formatted}</TableCell>
                            <TableCell className="text-right font-mono font-bold text-emerald-600">{formatCurrency(dep.deposit_amount)}</TableCell>
                            <TableCell className="text-center">{dep.payment_type || "เงินสด"}</TableCell>
                            <TableCell className="font-mono text-slate-600">{dep.bank_code || "-"} {dep.cheque_no && `#${dep.cheque_no}`}</TableCell>
                            <TableCell className="text-slate-600">{dep.narration || "-"}</TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={7} className="h-24 text-center text-slate-400">
                            ไม่มีรายการเงินรับล่วงหน้าหรือเงินมัดจำ
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="px-6 py-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center">
            <div className="flex items-center gap-2">
              {detailOrder?.is_approved ? (
                <Button
                  size="sm"
                  onClick={() => {
                    if (detailOrder) handleOpenReleaseModal(detailOrder)
                  }}
                  className="gap-1.5 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>ปล่อยอนุมัติ (F4)</span>
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={() => {
                    if (detailOrder) handleOpenApproveModal(detailOrder)
                  }}
                  className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>อนุมัติ (F1)</span>
                </Button>
              )}
              {detailOrder && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenPrintPreview(detailOrder)}
                  className="gap-1.5 text-xs"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์เอกสาร (F2)</span>
                </Button>
              )}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsDetailModalOpen(false)}
              className="text-xs"
            >
              ปิด (Esc)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          MODAL 4: ใบอนุมัติ/ใบสั่งจองรถยนต์ฉบับพิมพ์ (Print Preview Voucher)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent className="max-w-3xl bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 p-0 overflow-hidden shadow-2xl">
          <DialogHeader className="px-6 py-3 bg-slate-900 text-white flex flex-row items-center justify-between">
            <DialogTitle className="text-sm font-bold text-white flex items-center gap-2">
              <Printer className="w-4 h-4" />
              พิมพ์เอกสารใบอนุมัติการขายรถยนต์ #{printDetail?.order_no}
            </DialogTitle>
            <Button
              size="sm"
              onClick={triggerIframePrint}
              disabled={isPrinting}
              className="gap-1 text-xs bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Printer className={cn("w-3.5 h-3.5", isPrinting && "animate-spin")} />
              <span>พิมพ์ออกเครื่องพิมพ์</span>
            </Button>
          </DialogHeader>

          <div className="p-6 max-h-[75vh] overflow-y-auto bg-slate-100 dark:bg-slate-950 flex justify-center">
            {/* Printable container */}
            <div
              id="printable-crm290-voucher-content"
              className="bg-white text-slate-900 p-8 rounded-lg shadow-md max-w-2xl w-full border border-slate-200 text-xs font-sans"
            >
              {/* Header */}
              <div className="text-center border-b-2 border-slate-900 pb-3 mb-4">
                <div className="font-bold text-base">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</div>
                <div className="font-bold text-lg mt-0.5">ใบอนุมัติการขายรถยนต์ (Car Sales Approval)</div>
                <div className="text-[11px] text-slate-500 font-mono mt-0.5">เลขที่ใบขอซื้อ: #{printDetail?.order_no} | วันที่: {printDetail?.order_date_formatted}</div>
              </div>

              {/* Meta Grid */}
              <div className="grid grid-cols-2 gap-3 mb-4 p-3 bg-slate-50 rounded border border-slate-200 text-[11px]">
                <div>
                  <div><strong>ลูกค้า:</strong> {printDetail?.customer_code} - {printDetail?.customer_name}</div>
                  <div><strong>ที่อยู่:</strong> {printDetail?.customer_address1} {printDetail?.customer_address2}</div>
                  <div><strong>โทรศัพท์:</strong> {printDetail?.customer_phone || "-"}</div>
                </div>
                <div>
                  <div><strong>พนักงานขาย:</strong> {printDetail?.salesman_name || printDetail?.salesman_code}</div>
                  <div><strong>ประเภทการขาย:</strong> {printDetail?.sale_type === "S" ? "เงินสด (Cash)" : `จัดไฟแนนซ์ (${printDetail?.finance_name || "-"})`}</div>
                  <div><strong>สถานะอนุมัติ:</strong> {printDetail?.is_approved ? `อนุมัติแล้ว (${printDetail.approved_date_formatted})` : "รอการอนุมัติ / ปล่อยอนุมัติ"}</div>
                </div>
              </div>

              {/* Car Specs */}
              <div className="font-bold bg-slate-100 p-1.5 border-l-4 border-slate-700 mb-2 text-xs">
                รายละเอียดตัวรถ
              </div>
              <table className="w-full border-collapse mb-4 text-[11px]">
                <tbody>
                  <tr>
                    <td className="border p-1.5 font-bold bg-slate-50 w-28">รุ่นรถยนต์</td>
                    <td className="border p-1.5">{printDetail?.model_code} {printDetail?.model_name && `(${printDetail?.model_name})`}</td>
                    <td className="border p-1.5 font-bold bg-slate-50 w-24">สีรถยนต์</td>
                    <td className="border p-1.5">{printDetail?.color_code} {printDetail?.color_name}</td>
                  </tr>
                  <tr>
                    <td className="border p-1.5 font-bold bg-slate-50">เลขคัสซี</td>
                    <td className="border p-1.5 font-mono font-bold text-rose-700">{printDetail?.chassis_no || "-"}</td>
                    <td className="border p-1.5 font-bold bg-slate-50">เลขเครื่อง</td>
                    <td className="border p-1.5 font-mono">{printDetail?.engine_no || "-"}</td>
                  </tr>
                </tbody>
              </table>

              {/* Pricing table */}
              <div className="font-bold bg-slate-100 p-1.5 border-l-4 border-slate-700 mb-2 text-xs">
                สรุปยอดเงินและการชำระ
              </div>
              <table className="w-full border-collapse mb-4 text-[11px]">
                <tbody>
                  <tr>
                    <td className="border p-1.5">ราคาขายตัวรถ</td>
                    <td className="border p-1.5 text-right font-mono">{formatCurrency(printDetail?.unit_price || 0)} บาท</td>
                    <td className="border p-1.5">ส่วนลด ({printDetail?.discount_pct}%)</td>
                    <td className="border p-1.5 text-right font-mono text-red-600">-{formatCurrency(printDetail?.discount_amount || 0)} บาท</td>
                  </tr>
                  <tr>
                    <td className="border p-1.5 font-bold bg-slate-50">ราคาสุทธิ (รวมภาษี)</td>
                    <td className="border p-1.5 text-right font-mono font-bold text-emerald-700">{formatCurrency(printDetail?.net_amount || 0)} บาท</td>
                    <td className="border p-1.5">เงินดาวน์</td>
                    <td className="border p-1.5 text-right font-mono font-bold text-blue-700">{formatCurrency(printDetail?.down_payment || 0)} บาท</td>
                  </tr>
                </tbody>
              </table>

              {/* Remarks */}
              {(printDetail?.note1 || printDetail?.note2 || printDetail?.note3) && (
                <div className="p-2.5 bg-slate-50 rounded border border-slate-200 mb-6 text-[11px]">
                  <strong>หมายเหตุ / บันทึกการปล่อยอนุมัติ:</strong>
                  <div className="mt-0.5 text-slate-700">
                    {[printDetail.note1, printDetail.note2, printDetail.note3].filter(Boolean).join(" | ")}
                  </div>
                </div>
              )}

              {/* Signatures */}
              <div className="grid grid-cols-3 gap-6 pt-6 text-center text-[10px]">
                <div>
                  <div className="h-10"></div>
                  <div className="border-t border-slate-400 pt-1">ผู้ขออนุมัติ / พนักงานขาย</div>
                </div>
                <div>
                  <div className="h-10"></div>
                  <div className="border-t border-slate-400 pt-1">ผู้ตรวจสอบสินเชื่อ</div>
                </div>
                <div>
                  <div className="h-10"></div>
                  <div className="border-t border-slate-400 pt-1 font-bold">ผู้อนุมัติการขาย / ผู้จัดการ</div>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="px-6 py-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPrintModalOpen(false)}
              className="text-xs"
            >
              ปิด (Esc)
            </Button>
            <Button
              size="sm"
              onClick={triggerIframePrint}
              disabled={isPrinting}
              className="gap-1 text-xs bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์เอกสาร</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
