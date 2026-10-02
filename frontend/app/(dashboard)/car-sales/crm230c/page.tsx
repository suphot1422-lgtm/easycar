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
} from "lucide-react"
import { formatCurrency, cn, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

const PAGE_SIZE = 12

// Standard quick chips for AS/400 CRM230 remarks (NAR#1, NAR#2)
const REMARK_CHIPS = [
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

export default function CRM230CPage() {
  const router = useRouter()

  // Primary list state
  const [orders, setOrders] = useState<CarOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("N") // Default to Pending Approval as primary AS/400 role
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [page, setPage] = useState(1)
  const [selectedOrderNo, setSelectedOrderNo] = useState<number | null>(null)
  const [selectedMulti, setSelectedMulti] = useState<Set<number>>(new Set())

  // Overall stats
  const [stats, setStats] = useState({
    total: 0,
    approved_count: 0,
    pending_count: 0,
    total_net_amount: 0,
  })

  // Review & Approval Modal state
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false)
  const [selectedDetail, setSelectedDetail] = useState<OrderDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<"order_info" | "pricing_finance" | "accessories_expenses" | "approval">("approval")
  const [submittingAction, setSubmittingAction] = useState(false)

  // Approval Form State (SCRN04)
  const [approvalForm, setApprovalForm] = useState({
    approved_by: "Admin",
    approval_date: "",
    approval_no: "",
    note1: "",
    note2: "",
  })

  // Print voucher preview state
  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [printDetail, setPrintDetail] = useState<OrderDetail | null>(null)
  const [isPrinting, setIsPrinting] = useState(false)

  // Fetch orders from API
  const fetchOrders = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/car/orders", window.location.origin)
      url.searchParams.set("limit", "300")
      if (searchQuery.trim()) {
        url.searchParams.set("search", searchQuery.trim())
      }
      if (statusFilter !== "ALL") {
        url.searchParams.set("approval_status", statusFilter)
      }
      if (dateFrom.trim()) {
        url.searchParams.set("date_from", dateFrom.trim())
      }
      if (dateTo.trim()) {
        url.searchParams.set("date_to", dateTo.trim())
      }

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch car sales orders")
      const data = await res.json()
      setOrders(data.items || [])
      setStats({
        total: data.total || 0,
        approved_count: data.approved_count || 0,
        pending_count: data.pending_count || 0,
        total_net_amount: data.total_net_amount || 0,
      })

      // Auto select first row if none selected
      if (data.items && data.items.length > 0 && selectedOrderNo === null) {
        setSelectedOrderNo(data.items[0].order_no)
      }
    } catch (err) {
      console.error(err)
      setOrders([])
    } finally {
      setLoading(false)
    }
  }, [searchQuery, statusFilter, dateFrom, dateTo, selectedOrderNo])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  useEffect(() => {
    setPage(1)
  }, [searchQuery, statusFilter, dateFrom, dateTo])

  // Fetch full details and open review/approval dialog
  const handleOpenReviewModal = async (order: CarOrder) => {
    setSelectedOrderNo(order.order_no)
    setDetailLoading(true)
    setIsReviewModalOpen(true)
    setActiveTab(order.is_approved ? "order_info" : "approval")

    // Default approval form fields
    const today = new Date()
    const yy = String(today.getFullYear()).slice(-2)
    const mm = String(today.getMonth() + 1).padStart(2, "0")
    const dd = String(today.getDate()).padStart(2, "0")
    const formattedToday = `${dd}/${mm}/${yy}`
    const defaultAppNo = order.approval_no ? String(order.approval_no) : `${yy}${mm}${dd}`

    setApprovalForm({
      approved_by: "Admin",
      approval_date: formattedToday,
      approval_no: defaultAppNo,
      note1: order.note1 || "",
      note2: order.note2 || "",
    })

    try {
      const res = await fetch(`/api/v1/car/orders/${order.order_no}`)
      if (!res.ok) throw new Error("Failed to load order details")
      const data: OrderDetail = await res.json()
      setSelectedDetail(data)
    } catch (err: any) {
      console.error(err)
      alert(`ไม่สามารถดึงข้อมูลเอกสารได้: ${err.message}`)
      setIsReviewModalOpen(false)
    } finally {
      setDetailLoading(false)
    }
  }

  // Handle Approve action (AS/400 CRM230 SCRN04 / F1)
  const handleApproveOrder = async (orderNo: number) => {
    if (!confirm(`ยืนยันการอนุมัติการขายรถยนต์ เลขที่ ${orderNo} ใช่หรือไม่?`)) return
    setSubmittingAction(true)
    try {
      const res = await fetch(`/api/v1/car/orders/${orderNo}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approved_by: approvalForm.approved_by || "Admin",
          approval_date: approvalForm.approval_date || undefined,
          approval_no: approvalForm.approval_no ? parseInt(approvalForm.approval_no, 10) : undefined,
          note1: approvalForm.note1,
          note2: approvalForm.note2,
        }),
      })
      if (!res.ok) {
        const errData = await res.json()
        throw new Error(errData.detail || "Approval failed")
      }
      alert(`อนุมัติการขายรถยนต์เลขที่ ${orderNo} เรียบร้อยแล้ว`)
      setIsReviewModalOpen(false)
      fetchOrders()
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาดในการอนุมัติ: ${err.message}`)
    } finally {
      setSubmittingAction(false)
    }
  }

  // Handle Cancel Approval action (AS/400 CRM230 F4)
  const handleCancelApproval = async (orderNo: number) => {
    if (!confirm(`ยืนยันการ "ยกเลิกการอนุมัติ" ขายรถยนต์ เลขที่ ${orderNo} ใช่หรือไม่?\n(สถานะจะถูกเปลี่ยนกลับเป็นรอการอนุมัติ)`)) return
    setSubmittingAction(true)
    try {
      const res = await fetch(`/api/v1/car/orders/${orderNo}/cancel-approval`, {
        method: "POST",
      })
      if (!res.ok) {
        const errData = await res.json()
        throw new Error(errData.detail || "Cancel approval failed")
      }
      alert(`ยกเลิกการอนุมัติขายรถยนต์เลขที่ ${orderNo} เรียบร้อยแล้ว`)
      setIsReviewModalOpen(false)
      fetchOrders()
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาดในการยกเลิกการอนุมัติ: ${err.message}`)
    } finally {
      setSubmittingAction(false)
    }
  }

  // Handle Batch Approve
  const handleBatchApprove = async () => {
    const ids = Array.from(selectedMulti)
    if (ids.length === 0) {
      alert("กรุณาเลือกรายการที่ต้องการอนุมัติขายอย่างน้อย 1 รายการ")
      return
    }
    if (!confirm(`ยืนยันการอนุมัติการขายรถยนต์พร้อมกันจำนวน ${ids.length} รายการ ใช่หรือไม่?`)) return
    setSubmittingAction(true)
    try {
      const res = await fetch(`/api/v1/car/orders/batch-approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_nos: ids,
          approved_by: "Admin",
        }),
      })
      if (!res.ok) throw new Error("Batch approval failed")
      const data = await res.json()
      alert(data.message || `อนุมัติสำเร็จ ${ids.length} รายการ`)
      setSelectedMulti(new Set())
      fetchOrders()
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setSubmittingAction(false)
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
    const printContent = document.getElementById("printable-voucher-content")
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
    if (doc) {
      doc.open()
      doc.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>ใบอนุมัติการขายรถยนต์ (CRM230P) - เลขที่ ${printDetail?.order_no || ""}</title>
            <meta charset="utf-8" />
            <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/tailwindcss@2.2.19/dist/tailwind.min.css" />
            <style>
              @media print {
                @page { size: A4 portrait; margin: 10mm; }
                body { -webkit-print-color-adjust: exact; print-color-adjust: exact; font-family: Sarabun, sans-serif; font-size: 11pt; }
              }
              body { background: #fff; color: #000; font-family: Sarabun, sans-serif; }
            </style>
          </head>
          <body>
            ${printContent.innerHTML}
          </body>
        </html>
      `)
      doc.close()

      setTimeout(() => {
        iframe.contentWindow?.focus()
        iframe.contentWindow?.print()
        setTimeout(() => {
          document.body.removeChild(iframe)
          setIsPrinting(false)
        }, 800)
      }, 500)
    } else {
      window.print()
      setIsPrinting(false)
    }
  }

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (isReviewModalOpen) {
          setIsReviewModalOpen(false)
        } else if (printModalOpen) {
          setPrintModalOpen(false)
        } else {
          router.push("/car-sales")
        }
      } else if (e.key === "F5" || e.key === "F10") {
        e.preventDefault()
        fetchOrders()
      } else if (e.key === "F12" || e.key === "Escape") {
        if (isReviewModalOpen) {
          e.preventDefault()
          setIsReviewModalOpen(false)
        } else if (printModalOpen) {
          e.preventDefault()
          setPrintModalOpen(false)
        }
      } else if (e.key === "Enter" && !isReviewModalOpen && !printModalOpen) {
        if (selectedOrderNo) {
          const ord = orders.find((o) => o.order_no === selectedOrderNo)
          if (ord) {
            e.preventDefault()
            handleOpenReviewModal(ord)
          }
        }
      } else if (e.key === "F1" && !isReviewModalOpen && !printModalOpen) {
        if (selectedOrderNo) {
          const ord = orders.find((o) => o.order_no === selectedOrderNo)
          if (ord) {
            e.preventDefault()
            handleOpenReviewModal(ord)
          }
        }
      } else if (e.key === "F8" && !isReviewModalOpen && !printModalOpen) {
        if (selectedOrderNo) {
          const ord = orders.find((o) => o.order_no === selectedOrderNo)
          if (ord) {
            e.preventDefault()
            handleOpenPrintPreview(ord)
          }
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchOrders, isReviewModalOpen, printModalOpen, selectedOrderNo, orders])

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(orders.length / PAGE_SIZE))
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return orders.slice(start, start + PAGE_SIZE)
  }, [orders, page])

  // Selected row item
  const selectedOrder = useMemo(() => {
    return orders.find((o) => o.order_no === selectedOrderNo) || null
  }, [orders, selectedOrderNo])

  // Select all on current page toggle
  const toggleSelectAll = () => {
    if (selectedMulti.size === paginatedOrders.length) {
      setSelectedMulti(new Set())
    } else {
      setSelectedMulti(new Set(paginatedOrders.map((o) => o.order_no)))
    }
  }

  // Toggle single item selection
  const toggleSelectOrder = (orderNo: number, e: React.MouseEvent) => {
    e.stopPropagation()
    const next = new Set(selectedMulti)
    if (next.has(orderNo)) next.delete(orderNo)
    else next.add(orderNo)
    setSelectedMulti(next)
  }

  // Export to Excel
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "CRM230C",
      reportTitle: "การอนุมัติขายรถยนต์ (Car Sales Approvals - BIKOT5)",
      params: {
        "บริษัท": "99 — บ.ระยองอีซูซุเซลส์ จก.",
        "สาขา": "00 — สำนักงานใหญ่",
        "สถานะ": statusFilter === "ALL" ? "ทั้งหมด" : statusFilter === "Y" ? "อนุมัติแล้ว" : "รอการอนุมัติ",
        "คำค้นหา": searchQuery || "ทั้งหมด",
      },
      headers: [
        "ลำดับ",
        "เลขที่ขอซื้อ",
        "วันที่ขอซื้อ",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "รุ่นรถ",
        "ชื่อรุ่นรถ",
        "สีรถ",
        "เลขคัสซี/ตัวถัง",
        "เลขเครื่องยนต์",
        "ประเภทขาย",
        "ไฟแนนซ์",
        "ราคารถ",
        "เงินดาวน์",
        "ยอดสุทธิ",
        "สถานะอนุมัติ",
        "วันที่อนุมัติ",
        "ผู้อนุมัติ",
      ],
      rows: orders.map((o, idx) => [
        idx + 1,
        o.order_no,
        o.order_date_formatted || "-",
        o.customer_code,
        o.customer_name || "-",
        o.model_code,
        o.model_name || "-",
        o.color_name || o.color_code || "-",
        o.chassis_no || "-",
        o.engine_no || "-",
        o.sale_type === "F" ? "เช่าซื้อ (Finance)" : "เงินสด (Cash)",
        o.finance_name || "-",
        o.unit_price,
        o.down_payment,
        o.net_amount,
        o.is_approved ? "อนุมัติแล้ว" : "รอการอนุมัติ",
        o.approved_date_formatted || "-",
        o.approved_by || "-",
      ]),
      summary: {
        "จำนวนรายการทั้งหมด": `${orders.length} รายการ`,
        "รอการอนุมัติ": `${stats.pending_count} รายการ`,
        "อนุมัติแล้ว": `${stats.approved_count} รายการ`,
        "มูลค่าสุทธิรวมทั้งสิ้น": stats.total_net_amount,
      },
    })
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-background text-foreground">
      {/* ─── 1. Header Banner adhering to Golden Standard ────────────────── */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/60 bg-muted/20 shrink-0">
        <div className="flex items-center gap-2">
          <Badge className="font-mono text-xs bg-slate-800 text-white hover:bg-slate-700 shadow-sm">
            CRM230C
          </Badge>
          <span className="font-semibold text-sm tracking-tight">
            บันทึก การอนุมัติขายรถยนต์ (Car Sales Approval Workbench)
          </span>
          <span className="text-xs text-muted-foreground hidden md:inline">
            [AS/400: BIKOT5 / BIKOM5]
          </span>

          <div className="hidden lg:flex items-center gap-1.5 ml-2">
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 font-mono">
              ทั้งหมด {stats.total}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-mono font-medium">
              รออนุมัติ {stats.pending_count}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-mono font-medium">
              อนุมัติแล้ว {stats.approved_count}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {selectedMulti.size > 0 && (
            <Button
              size="sm"
              className="h-7 text-xs px-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-medium shadow-sm animate-pulse"
              onClick={handleBatchApprove}
              disabled={submittingAction}
            >
              <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
              อนุมัติที่เลือก ({selectedMulti.size})
            </Button>
          )}

          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2 text-slate-600 hover:text-slate-900 border-slate-300"
            onClick={fetchOrders}
            title="รีเฟรชข้อมูล (F5 / F10)"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* ─── 2. Filter & Search Controls ─────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 border-b border-border/40 bg-muted/10 shrink-0 text-xs">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="ค้นหาเลขที่ขอซื้อ, ลูกค้า, รุ่นรถ, เลขคัสซี, ไฟแนนซ์..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") fetchOrders()
            }}
            className="h-7 pl-8 text-xs bg-background"
          />
        </div>

        <div className="flex items-center gap-1">
          <span className="text-muted-foreground text-[11px] whitespace-nowrap">สถานะ:</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-7 px-2 border border-border rounded text-xs bg-background outline-none font-mono"
          >
            <option value="N">แสดง: รอการอนุมัติขาย (Pending)</option>
            <option value="Y">แสดง: อนุมัติขายแล้ว (Approved)</option>
            <option value="ALL">แสดง: ทั้งหมด (All Records)</option>
          </select>
        </div>

        <div className="flex items-center gap-1">
          <span className="text-muted-foreground text-[11px] whitespace-nowrap">จากวันที่:</span>
          <div className="w-28">
            <AS400DatePicker
              value={dateFrom}
              onChange={(val) => setDateFrom(val)}
              className="h-7 text-xs"
            />
          </div>
        </div>

        <div className="flex items-center gap-1">
          <span className="text-muted-foreground text-[11px] whitespace-nowrap">ถึงวันที่:</span>
          <div className="w-28">
            <AS400DatePicker
              value={dateTo}
              onChange={(val) => setDateTo(val)}
              className="h-7 text-xs"
            />
          </div>
        </div>

        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2.5 bg-background shadow-xs hover:bg-slate-100"
          onClick={fetchOrders}
        >
          ค้นหา (Enter)
        </Button>

        {(searchQuery || statusFilter !== "N" || dateFrom || dateTo) && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs px-2 text-muted-foreground hover:text-slate-900"
            onClick={() => {
              setSearchQuery("")
              setStatusFilter("N")
              setDateFrom("")
              setDateTo("")
            }}
          >
            ล้างตัวกรอง
          </Button>
        )}
      </div>

      {/* ─── 3. Main Data Table Area ─────────────────────────────────────── */}
      <div className="flex-1 overflow-auto p-2">
        <div className="border border-border rounded shadow-xs overflow-hidden bg-card">
          <Table>
            <TableHeader className="bg-muted/70 sticky top-0 z-10">
              <TableRow className="h-7 border-b border-border/80">
                <TableHead className="h-7 py-1 px-2 text-center w-8">
                  <input
                    type="checkbox"
                    checked={paginatedOrders.length > 0 && selectedMulti.size === paginatedOrders.length}
                    onChange={toggleSelectAll}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    title="เลือกทั้งหมดในหน้านี้"
                  />
                </TableHead>
                <TableHead className="h-7 py-1 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 w-10 text-center">
                  #
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 w-24 font-mono">
                  เลขที่ขอซื้อ
                </TableHead>
                <TableHead className="h-7 py-1 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 w-20 text-center font-mono">
                  วันที่
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 w-24 font-mono">
                  รหัสลูกค้า
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 min-w-[160px]">
                  ชื่อลูกค้า
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 w-28 font-mono">
                  รุ่นรถยนต์
                </TableHead>
                <TableHead className="h-7 py-1 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 w-20 truncate">
                  สีรถ
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 w-36 font-mono">
                  เลขคัสซี/ตัวถัง
                </TableHead>
                <TableHead className="h-7 py-1 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 w-20 text-center">
                  ประเภทขาย
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 w-32 truncate">
                  ไฟแนนซ์
                </TableHead>
                <TableHead className="h-7 py-1 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 w-24 text-right font-mono">
                  เงินดาวน์
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 w-28 text-right font-mono text-emerald-700 dark:text-emerald-400">
                  ยอดจัด/สุทธิ
                </TableHead>
                <TableHead className="h-7 py-1 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 w-24 text-center">
                  สถานะอนุมัติ
                </TableHead>
                <TableHead className="h-7 py-1 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 w-20 text-center font-mono">
                  วันที่อนุมัติ
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 w-24 text-center">
                  การดำเนินการ
                </TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={16} className="h-48 text-center text-xs text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="h-6 w-6 animate-spin text-blue-600" />
                      <span>กำลังโหลดรายการการอนุมัติขายรถยนต์ (BIKOT5 / BIKOM5)...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : paginatedOrders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={16} className="h-48 text-center text-xs text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-1.5">
                      <AlertCircle className="h-6 w-6 text-slate-400" />
                      <span>ไม่พบข้อมูลรายการที่ตรงกับเงื่อนไขการค้นหา</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                paginatedOrders.map((ord, idx) => {
                  const absoluteIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedOrderNo === ord.order_no
                  const isChecked = selectedMulti.has(ord.order_no)

                  return (
                    <TableRow
                      key={ord.order_no}
                      onClick={() => setSelectedOrderNo(ord.order_no)}
                      onDoubleClick={() => handleOpenReviewModal(ord)}
                      className={cn(
                        "h-8 py-1 px-2 text-xs border-b border-border/40 hover:bg-muted/40 cursor-pointer select-none transition-colors",
                        isSelected && "bg-blue-50/80 dark:bg-blue-950/40 ring-1 ring-blue-500/20",
                        isChecked && "bg-blue-50/50 dark:bg-blue-950/20"
                      )}
                      title="ดับเบิลคลิก หรือกด Enter เพื่อเปิดดูข้อมูลและดำเนินการอนุมัติ"
                    >
                      <TableCell className="h-8 py-1 px-2 text-center" onClick={(e) => toggleSelectOrder(ord.order_no, e)}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </TableCell>

                      <TableCell className="h-8 py-1 px-2 text-center text-muted-foreground font-mono text-[11px]">
                        {absoluteIdx + 1}
                      </TableCell>

                      <TableCell className="h-8 py-1 px-2.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                        {ord.order_no}
                      </TableCell>

                      <TableCell className="h-8 py-1 px-2 text-center font-mono text-[11px]">
                        {ord.order_date_formatted || "-"}
                      </TableCell>

                      <TableCell className="h-8 py-1 px-2.5 font-mono font-bold text-red-700 dark:text-red-400">
                        {ord.customer_code}
                      </TableCell>

                      <TableCell className="h-8 py-1 px-2.5 truncate max-w-[190px]" title={ord.customer_name}>
                        {ord.customer_name || "-"}
                      </TableCell>

                      <TableCell className="h-8 py-1 px-2.5 font-mono font-medium" title={ord.model_name}>
                        {ord.model_code}
                      </TableCell>

                      <TableCell className="h-8 py-1 px-2 truncate text-slate-600 dark:text-slate-400" title={ord.color_name || ord.color_code}>
                        {ord.color_name || ord.color_code || "-"}
                      </TableCell>

                      <TableCell className="h-8 py-1 px-2.5 font-mono font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {ord.chassis_no || "-"}
                      </TableCell>

                      <TableCell className="h-8 py-1 px-2 text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] py-0 px-1 font-normal",
                            ord.sale_type === "F"
                              ? "bg-purple-50 text-purple-700 border-purple-200"
                              : "bg-blue-50 text-blue-700 border-blue-200"
                          )}
                        >
                          {ord.sale_type === "F" ? "เช่าซื้อ" : "เงินสด"}
                        </Badge>
                      </TableCell>

                      <TableCell className="h-8 py-1 px-2.5 truncate max-w-[130px] text-[11px]" title={ord.finance_name}>
                        {ord.finance_name || "-"}
                      </TableCell>

                      <TableCell className="h-8 py-1 px-2 text-right font-mono">
                        {formatCurrency(ord.down_payment)}
                      </TableCell>

                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(ord.net_amount)}
                      </TableCell>

                      <TableCell className="h-8 py-1 px-2 text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] py-0 px-1.5 font-medium whitespace-nowrap",
                            ord.is_approved
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300"
                          )}
                        >
                          {ord.is_approved ? "อนุมัติแล้ว" : "รออนุมัติ"}
                        </Badge>
                      </TableCell>

                      <TableCell className="h-8 py-1 px-2 text-center font-mono text-[11px]">
                        {ord.approved_date_formatted || "-"}
                      </TableCell>

                      <TableCell className="h-8 py-1 px-2.5 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-1.5 text-[11px] text-blue-700 hover:bg-blue-50"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenReviewModal(ord)
                            }}
                            title="ดูรายละเอียด / อนุมัติ"
                          >
                            ดู/อนุมัติ
                          </Button>

                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 w-6 p-0 text-slate-500 hover:text-slate-800"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenPrintPreview(ord)
                            }}
                            title="พิมพ์ใบขอซื้อ / ใบอนุมัติ (F8)"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* ─── 4. Single-line Sticky Footer conforming to Golden Standard ──── */}
      <div className="sticky bottom-0 z-20 bg-background/95 backdrop-blur border-t border-border/80 px-3 py-1.5 flex items-center justify-between shadow-sm shrink-0">
        {/* Left: Summary totals */}
        <div className="flex items-center gap-4 text-xs font-mono">
          <span className="text-slate-600 dark:text-slate-400">
            จำนวน: <strong className="text-slate-900 dark:text-slate-100">{orders.length}</strong> รายการ
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            รออนุมัติ: <strong className="text-amber-700 dark:text-amber-400">{stats.pending_count}</strong>
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            อนุมัติแล้ว: <strong className="text-emerald-700 dark:text-emerald-400">{stats.approved_count}</strong>
          </span>
          <span className="text-slate-600 dark:text-slate-400 hidden sm:inline">
            มูลค่าสุทธิรวม: <strong className="text-emerald-700 dark:text-emerald-400">{formatCurrency(stats.total_net_amount)}</strong> บาท
          </span>
        </div>

        {/* Center: Pagination controls — STRICTLY NO duplicate text in center per user rule! */}
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="h-7 w-7 p-0 text-slate-600 border-slate-300"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs font-mono text-slate-600 px-2">
            {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="h-7 w-7 p-0 text-slate-600 border-slate-300"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {/* Right: Action Buttons */}
        <div className="flex items-center gap-1.5">
          {selectedOrder && (
            <>
              {!selectedOrder.is_approved ? (
                <Button
                  size="sm"
                  className="h-7 px-3 text-xs bg-emerald-700 hover:bg-emerald-800 text-white font-medium shadow-xs"
                  onClick={() => handleOpenReviewModal(selectedOrder)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                  อนุมัติการขาย (F1)
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-3 text-xs text-red-700 border-red-300 hover:bg-red-50 font-medium"
                  onClick={() => handleCancelApproval(selectedOrder.order_no)}
                >
                  <XCircle className="h-3.5 w-3.5 mr-1 text-red-600" />
                  ยกเลิกการอนุมัติ (F4)
                </Button>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={() => handleOpenPrintPreview(selectedOrder)}
                className="h-7 px-3 text-xs text-slate-700 border-slate-300 hover:bg-slate-100"
              >
                <Printer className="h-3.5 w-3.5 mr-1 text-slate-500" />
                พิมพ์ (F8)
              </Button>
            </>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-7 px-3 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            ส่งออก Excel
          </Button>

          <Button
            size="sm"
            onClick={() => router.push("/car-sales")}
            className="h-7 px-3 text-xs bg-slate-800 hover:bg-slate-900 text-white"
          >
            <LogOut className="h-3.5 w-3.5 mr-1" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* ─── 5. Master Review & Approval Modal (AS/400 SCRN01 - SCRN04 Flow) ─ */}
      {isReviewModalOpen && selectedDetail && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-background border border-border rounded-lg shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in-50 zoom-in-95">
            {/* Modal Top Header */}
            <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Badge className="bg-blue-600 text-white font-mono text-xs">
                  CRM230S
                </Badge>
                <h3 className="font-semibold text-sm">
                  ใบขอซื้อและพิจารณาอนุมัติการขายรถยนต์ เลขที่ #{selectedDetail.order_no}
                </h3>
                <Badge
                  variant="outline"
                  className={cn(
                    "text-[11px] py-0 px-2 font-medium ml-2",
                    selectedDetail.is_approved
                      ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/40"
                      : "bg-amber-500/20 text-amber-300 border-amber-400/40"
                  )}
                >
                  {selectedDetail.is_approved ? "✓ อนุมัติขายแล้ว" : "⏳ รอการอนุมัติขาย"}
                </Badge>
              </div>

              <div className="flex items-center gap-2 text-xs">
                {/* Company & Branch with Full Thai Name (Strict Rule: No isolated numbers!) */}
                <span className="text-slate-300 hidden md:inline">
                  บริษัท: <strong className="text-white">99 — บ.ระยองอีซูซุเซลส์ จก.</strong> | สาขา: <strong className="text-white">00 — สำนักงานใหญ่</strong>
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 w-6 p-0 text-slate-300 hover:text-white hover:bg-slate-800"
                  onClick={() => setIsReviewModalOpen(false)}
                >
                  ✕
                </Button>
              </div>
            </div>

            {/* Modal Navigation Tabs */}
            <div className="flex border-b border-border bg-muted/40 px-3 pt-1 shrink-0 text-xs gap-1">
              <button
                type="button"
                onClick={() => setActiveTab("approval")}
                className={cn(
                  "px-3 py-1.5 font-medium rounded-t border-t border-x transition-colors flex items-center gap-1.5",
                  activeTab === "approval"
                    ? "bg-background border-border text-blue-600 dark:text-blue-400 font-bold"
                    : "border-transparent text-muted-foreground hover:bg-muted/70"
                )}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                1. พิจารณาอนุมัติ (SCRN04)
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("order_info")}
                className={cn(
                  "px-3 py-1.5 font-medium rounded-t border-t border-x transition-colors flex items-center gap-1.5",
                  activeTab === "order_info"
                    ? "bg-background border-border text-blue-600 dark:text-blue-400 font-bold"
                    : "border-transparent text-muted-foreground hover:bg-muted/70"
                )}
              >
                <Car className="h-3.5 w-3.5" />
                2. ข้อมูลการจองและรถยนต์ (SCRN02/03)
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("pricing_finance")}
                className={cn(
                  "px-3 py-1.5 font-medium rounded-t border-t border-x transition-colors flex items-center gap-1.5",
                  activeTab === "pricing_finance"
                    ? "bg-background border-border text-blue-600 dark:text-blue-400 font-bold"
                    : "border-transparent text-muted-foreground hover:bg-muted/70"
                )}
              >
                <DollarSign className="h-3.5 w-3.5" />
                3. ราคาและไฟแนนซ์ (SCRN03)
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("accessories_expenses")}
                className={cn(
                  "px-3 py-1.5 font-medium rounded-t border-t border-x transition-colors flex items-center gap-1.5",
                  activeTab === "accessories_expenses"
                    ? "bg-background border-border text-blue-600 dark:text-blue-400 font-bold"
                    : "border-transparent text-muted-foreground hover:bg-muted/70"
                )}
              >
                <Package className="h-3.5 w-3.5" />
                4. อุปกรณ์และค่าใช้จ่าย ({selectedDetail.accessories?.length || 0})
              </button>
            </div>

            {/* Modal Content Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {detailLoading ? (
                <div className="py-20 text-center text-xs text-muted-foreground flex flex-col items-center justify-center gap-2">
                  <RefreshCw className="h-6 w-6 animate-spin text-blue-600" />
                  <span>กำลังดึงข้อมูลใบขอซื้อและรายการที่เกี่ยวข้อง...</span>
                </div>
              ) : (
                <>
                  {/* TAB 1: พิจารณาอนุมัติ (SCRN04 APPROVAL PANEL) */}
                  {activeTab === "approval" && (
                    <div className="space-y-4">
                      {selectedDetail.is_approved ? (
                        /* Already Approved View */
                        <div className="rounded-lg border border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-3">
                          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold text-sm">
                            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                            <span>เอกสารนี้ได้รับการอนุมัติการขายรถยนต์เรียบร้อยแล้ว</span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs bg-white dark:bg-slate-900 p-3 rounded border border-emerald-200">
                            <div>
                              <span className="text-slate-500">วันที่อนุมัติขาย:</span>
                              <p className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                {selectedDetail.approved_date_formatted || "-"}
                              </p>
                            </div>
                            <div>
                              <span className="text-slate-500">ผู้อนุมัติ (Authorized User):</span>
                              <p className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                {selectedDetail.approved_by || "Admin"}
                              </p>
                            </div>
                            <div>
                              <span className="text-slate-500">เลขที่ใบอนุมัติ:</span>
                              <p className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                {selectedDetail.approval_no || selectedDetail.order_no}
                              </p>
                            </div>
                          </div>

                          {(selectedDetail.note1 || selectedDetail.note2) && (
                            <div className="text-xs bg-white dark:bg-slate-900 p-3 rounded border border-emerald-200 space-y-1">
                              <span className="text-slate-500 font-medium">บันทึกข้อความ / หมายเหตุการอนุมัติ:</span>
                              {selectedDetail.note1 && <p className="font-mono text-slate-800 dark:text-slate-200">• {selectedDetail.note1}</p>}
                              {selectedDetail.note2 && <p className="font-mono text-slate-800 dark:text-slate-200">• {selectedDetail.note2}</p>}
                            </div>
                          )}

                          <div className="flex items-center justify-between pt-2 border-t border-emerald-200/60">
                            <p className="text-[11px] text-slate-500">
                              หากต้องการแก้ไขข้อมูลหรือยกเลิกการอนุมัติ สามารถกดปุ่มยกเลิกการอนุมัติด้านขวา
                            </p>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 text-xs text-red-700 border-red-300 hover:bg-red-100 dark:hover:bg-red-950/60 font-semibold"
                              onClick={() => handleCancelApproval(selectedDetail.order_no)}
                              disabled={submittingAction}
                            >
                              <XCircle className="h-4 w-4 mr-1 text-red-600" />
                              ยกเลิกการอนุมัติการขาย (F4)
                            </Button>
                          </div>
                        </div>
                      ) : (
                        /* Pending Approval Form (SCRN04) */
                        <div className="rounded-lg border border-amber-300 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-4">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-amber-900 dark:text-amber-300 font-bold text-sm">
                              <Clock className="h-5 w-5 text-amber-600" />
                              <span>แบบฟอร์มบันทึกการอนุมัติขายรถยนต์ (AS/400 SCRN04)</span>
                            </div>
                            <span className="text-xs font-mono text-slate-500">
                              ใบขอซื้อเลขที่ #{selectedDetail.order_no}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                            <div className="space-y-1">
                              <label className="font-medium text-slate-700 dark:text-slate-300">
                                วันที่อนุมัติ (Approval Date)
                              </label>
                              <AS400DatePicker
                                value={approvalForm.approval_date}
                                onChange={(val) => setApprovalForm((prev) => ({ ...prev, approval_date: val }))}
                                className="h-8 text-xs bg-white dark:bg-slate-900"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="font-medium text-slate-700 dark:text-slate-300">
                                เลขที่เอกสารอนุมัติ (Approval No)
                              </label>
                              <Input
                                value={approvalForm.approval_no}
                                onChange={(e) => setApprovalForm((prev) => ({ ...prev, approval_no: e.target.value }))}
                                maxLength={10}
                                className="h-8 text-xs font-mono bg-white dark:bg-slate-900"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="font-medium text-slate-700 dark:text-slate-300">
                                ผู้อนุมัติ (Approver)
                              </label>
                              <Input
                                value={approvalForm.approved_by}
                                onChange={(e) => setApprovalForm((prev) => ({ ...prev, approved_by: e.target.value }))}
                                maxLength={12}
                                className="h-8 text-xs bg-white dark:bg-slate-900"
                              />
                            </div>
                          </div>

                          {/* Narration 1 & 2 */}
                          <div className="space-y-2 text-xs">
                            <label className="font-medium text-slate-700 dark:text-slate-300">
                              บันทึกหมายเหตุการอนุมัติ 1 (NAR#1)
                            </label>
                            <Input
                              value={approvalForm.note1}
                              onChange={(e) => setApprovalForm((prev) => ({ ...prev, note1: e.target.value }))}
                              maxLength={30}
                              className="h-8 text-xs bg-white dark:bg-slate-900 font-mono"
                            />

                            <label className="font-medium text-slate-700 dark:text-slate-300">
                              บันทึกหมายเหตุการอนุมัติ 2 (NAR#2)
                            </label>
                            <Input
                              value={approvalForm.note2}
                              onChange={(e) => setApprovalForm((prev) => ({ ...prev, note2: e.target.value }))}
                              maxLength={30}
                              className="h-8 text-xs bg-white dark:bg-slate-900 font-mono"
                            />

                            {/* Quick Remark Chips */}
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              <span className="text-[11px] text-muted-foreground py-0.5">ข้อความด่วน:</span>
                              {REMARK_CHIPS.map((chip, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => {
                                    if (!approvalForm.note1) {
                                      setApprovalForm((prev) => ({ ...prev, note1: chip }))
                                    } else if (!approvalForm.note2) {
                                      setApprovalForm((prev) => ({ ...prev, note2: chip }))
                                    }
                                  }}
                                  className="text-[11px] px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-300 hover:bg-slate-100 text-slate-700 dark:text-slate-300 shadow-2xs"
                                >
                                  + {chip}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Big Approve Button */}
                          <div className="pt-3 border-t border-amber-200 flex items-center justify-end gap-3">
                            <span className="text-xs text-slate-500">
                              ยอดเงินสุทธิที่ขออนุมัติ: <strong className="text-emerald-700 font-mono text-sm">{formatCurrency(selectedDetail.net_amount)}</strong> บาท
                            </span>

                            <Button
                              size="default"
                              className="h-9 px-5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold shadow-md text-xs flex items-center gap-1.5"
                              onClick={() => handleApproveOrder(selectedDetail.order_no)}
                              disabled={submittingAction}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              อนุมัติการขายรถยนต์ (F1)
                            </Button>
                          </div>
                        </div>
                      )}

                      {/* Brief Vehicle & Customer Card under approval panel */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="border border-border rounded p-3 bg-card space-y-2">
                          <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                            <User className="h-3.5 w-3.5 text-blue-600" />
                            ข้อมูลลูกค้าผู้สั่งซื้อ
                          </span>
                          <div className="grid grid-cols-2 gap-1 text-[11px]">
                            <span className="text-muted-foreground">รหัสลูกค้า:</span>
                            <span className="font-mono font-bold text-red-700 dark:text-red-400">
                              {selectedDetail.customer_code}
                            </span>
                            <span className="text-muted-foreground">ชื่อลูกค้า:</span>
                            <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {selectedDetail.customer_name}
                            </span>
                            <span className="text-muted-foreground">เบอร์โทรศัพท์:</span>
                            <span className="font-mono text-slate-800 dark:text-slate-200">
                              {selectedDetail.customer_phone || "-"}
                            </span>
                            <span className="text-muted-foreground">พนักงานขาย:</span>
                            <span className="text-slate-800 dark:text-slate-200">
                              {selectedDetail.salesman_name || selectedDetail.salesman_code}
                            </span>
                          </div>
                        </div>

                        <div className="border border-border rounded p-3 bg-card space-y-2">
                          <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                            <Car className="h-3.5 w-3.5 text-blue-600" />
                            ข้อมูลรถยนต์ที่ขาย
                          </span>
                          <div className="grid grid-cols-2 gap-1 text-[11px]">
                            <span className="text-muted-foreground">รุ่นรถ:</span>
                            <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                              {selectedDetail.model_code} ({selectedDetail.model_name})
                            </span>
                            <span className="text-muted-foreground">สีรถ:</span>
                            <span className="text-slate-800 dark:text-slate-200">
                              {selectedDetail.color_name || selectedDetail.color_code || "-"}
                            </span>
                            <span className="text-muted-foreground">เลขคัสซี/ตัวถัง:</span>
                            <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                              {selectedDetail.chassis_no || "-"}
                            </span>
                            <span className="text-muted-foreground">เงื่อนไขการขาย:</span>
                            <span className="font-medium text-purple-700 dark:text-purple-400">
                              {selectedDetail.sale_type === "F" ? `เช่าซื้อ (${selectedDetail.finance_name || "ไฟแนนซ์"})` : "เงินสด"}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: ข้อมูลการจองและรถยนต์ (SCRN02 / SCRN03) */}
                  {activeTab === "order_info" && (
                    <div className="space-y-4 text-xs">
                      {/* Customer Details */}
                      <div className="border border-border rounded p-3 bg-card space-y-3">
                        <h4 className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 border-b pb-1.5">
                          <User className="h-4 w-4 text-blue-600" />
                          ข้อมูลลูกค้าและพนักงานขาย (Customer & Salesperson)
                        </h4>

                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                          <div>
                            <span className="text-muted-foreground text-[11px]">รหัสลูกค้า (Customer Code):</span>
                            {/* Red locked font per user rule */}
                            <p className="font-mono font-bold text-red-700 dark:text-red-400 text-sm">
                              {selectedDetail.customer_code}
                            </p>
                          </div>
                          <div className="md:col-span-2">
                            <span className="text-muted-foreground text-[11px]">ชื่อลูกค้า:</span>
                            <p className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                              {selectedDetail.customer_name}
                            </p>
                          </div>
                          <div>
                            <span className="text-muted-foreground text-[11px]">เลขประจำตัวผู้เสียภาษี / บัตร ปชช.:</span>
                            <p className="font-mono text-slate-800 dark:text-slate-200">
                              {selectedDetail.customer_tax_id || "-"}
                            </p>
                          </div>

                          <div className="md:col-span-2">
                            <span className="text-muted-foreground text-[11px]">ที่อยู่ลูกค้า:</span>
                            <p className="text-slate-800 dark:text-slate-200">
                              {selectedDetail.customer_address1} {selectedDetail.customer_address2 || "-"}
                            </p>
                          </div>
                          <div>
                            <span className="text-muted-foreground text-[11px]">เบอร์โทรศัพท์:</span>
                            <p className="font-mono text-slate-800 dark:text-slate-200">
                              {selectedDetail.customer_phone || "-"}
                            </p>
                          </div>
                          <div>
                            <span className="text-muted-foreground text-[11px]">พนักงานขาย (Salesman):</span>
                            <p className="font-medium text-slate-800 dark:text-slate-200">
                              {selectedDetail.salesman_name || selectedDetail.salesman_code} ({selectedDetail.salesman_code})
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Vehicle Specifications */}
                      <div className="border border-border rounded p-3 bg-card space-y-3">
                        <h4 className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 border-b pb-1.5">
                          <Car className="h-4 w-4 text-blue-600" />
                          รายละเอียดตัวรถยนต์ (Vehicle Specifications)
                        </h4>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div>
                            <span className="text-muted-foreground text-[11px]">รหัสรุ่นรถยนต์:</span>
                            <p className="font-mono font-bold text-slate-900 dark:text-slate-100">
                              {selectedDetail.model_code}
                            </p>
                          </div>
                          <div className="md:col-span-2">
                            <span className="text-muted-foreground text-[11px]">ชื่อแบบ/รุ่นรถยนต์:</span>
                            <p className="font-medium text-slate-800 dark:text-slate-200">
                              {selectedDetail.model_name || "-"}
                            </p>
                          </div>

                          <div>
                            <span className="text-muted-foreground text-[11px]">รหัสสีรถยนต์:</span>
                            <p className="font-mono text-slate-800 dark:text-slate-200">
                              {selectedDetail.color_code} ({selectedDetail.color_name || "-"})
                            </p>
                          </div>
                          <div>
                            <span className="text-muted-foreground text-[11px]">เลขตัวถัง/คัสซี (Chassis No):</span>
                            <p className="font-mono font-bold text-blue-700 dark:text-blue-400 text-sm">
                              {selectedDetail.chassis_no || "-"}
                            </p>
                          </div>
                          <div>
                            <span className="text-muted-foreground text-[11px]">เลขเครื่องยนต์ (Engine No):</span>
                            <p className="font-mono font-bold text-slate-800 dark:text-slate-200">
                              {selectedDetail.engine_no || "-"}
                            </p>
                          </div>

                          <div>
                            <span className="text-muted-foreground text-[11px]">คลังสินค้า (Warehouse):</span>
                            <p className="text-slate-800 dark:text-slate-200">
                              {selectedDetail.warehouse} {selectedDetail.warehouse_name ? `(${selectedDetail.warehouse_name})` : "คลังรถยนต์หลัก"}
                            </p>
                          </div>
                          <div>
                            <span className="text-muted-foreground text-[11px]">วันที่ส่งมอบรถ:</span>
                            <p className="font-mono text-slate-800 dark:text-slate-200">
                              {selectedDetail.delivery_date_formatted || "-"}
                            </p>
                          </div>
                          <div>
                            <span className="text-muted-foreground text-[11px]">สถานะการพิมพ์ใบขอซื้อ:</span>
                            <p className="text-slate-800 dark:text-slate-200">
                              {selectedDetail.is_printed ? "พิมพ์แล้ว" : "ยังไม่พิมพ์"}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 3: ราคาและไฟแนนซ์ (SCRN03) */}
                  {activeTab === "pricing_finance" && (
                    <div className="space-y-4 text-xs">
                      {/* Price Breakdown */}
                      <div className="border border-border rounded p-3 bg-card space-y-3">
                        <h4 className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 border-b pb-1.5">
                          <DollarSign className="h-4 w-4 text-emerald-600" />
                          ราคาและการคิดยอดเงิน (Pricing & Net Amount)
                        </h4>

                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          <div className="bg-slate-50 dark:bg-slate-900 p-2.5 rounded border">
                            <span className="text-muted-foreground text-[11px]">ราคาจำหน่าย (Unit Price):</span>
                            <p className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
                              {formatCurrency(selectedDetail.unit_price)} บาท
                            </p>
                          </div>

                          <div className="bg-slate-50 dark:bg-slate-900 p-2.5 rounded border">
                            <span className="text-muted-foreground text-[11px]">ส่วนลด (Discount):</span>
                            <p className="font-mono text-red-600 dark:text-red-400 text-sm">
                              -{formatCurrency(selectedDetail.discount_amount)} บาท ({selectedDetail.discount_pct}%)
                            </p>
                          </div>

                          <div className="bg-slate-50 dark:bg-slate-900 p-2.5 rounded border">
                            <span className="text-muted-foreground text-[11px]">ภาษีมูลค่าเพิ่ม (VAT 7%):</span>
                            <p className="font-mono text-slate-800 dark:text-slate-200 text-sm">
                              {formatCurrency(selectedDetail.tax_amount)} บาท
                            </p>
                          </div>

                          <div className="bg-emerald-50/70 dark:bg-emerald-950/40 p-2.5 rounded border border-emerald-200">
                            <span className="text-emerald-800 dark:text-emerald-300 text-[11px] font-medium">ราคาสุทธิ (Net Amount):</span>
                            <p className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-base">
                              {formatCurrency(selectedDetail.net_amount)} บาท
                            </p>
                          </div>
                        </div>

                        {/* Thai Baht text */}
                        <div className="text-right text-[11px] text-slate-500 font-medium">
                          จำนวนเงินตัวอักษร: <strong className="text-slate-700 dark:text-slate-300">( {thaiBahtText(selectedDetail.net_amount)} )</strong>
                        </div>
                      </div>

                      {/* Financing Terms */}
                      <div className="border border-border rounded p-3 bg-card space-y-3">
                        <h4 className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 border-b pb-1.5">
                          <Building2 className="h-4 w-4 text-purple-600" />
                          เงื่อนไขการเช่าซื้อและสินเชื่อ (Financing Terms)
                        </h4>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div>
                            <span className="text-muted-foreground text-[11px]">ประเภทการขาย:</span>
                            <p className="font-semibold text-purple-700 dark:text-purple-400 text-sm">
                              {selectedDetail.sale_type === "F" ? "เช่าซื้อ / ไฟแนนซ์ (F)" : "เงินสด (S)"}
                            </p>
                          </div>

                          <div className="md:col-span-2">
                            <span className="text-muted-foreground text-[11px]">สถาบันการเงิน / บริษัทไฟแนนซ์:</span>
                            <p className="font-medium text-slate-800 dark:text-slate-200 text-sm">
                              {selectedDetail.finance_name || "-"} ({selectedDetail.finance_code || "-"})
                            </p>
                          </div>

                          <div className="bg-slate-50 dark:bg-slate-900 p-2.5 rounded border">
                            <span className="text-muted-foreground text-[11px]">เงินดาวน์ (Down Payment):</span>
                            <p className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
                              {formatCurrency(selectedDetail.down_payment)} บาท
                            </p>
                          </div>

                          <div className="bg-slate-50 dark:bg-slate-900 p-2.5 rounded border">
                            <span className="text-muted-foreground text-[11px]">ยอดจัดสินเชื่อ (Finance Principal):</span>
                            <p className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
                              {formatCurrency(selectedDetail.finance_amount || selectedDetail.net_amount - selectedDetail.down_payment)} บาท
                            </p>
                          </div>

                          <div className="bg-slate-50 dark:bg-slate-900 p-2.5 rounded border">
                            <span className="text-muted-foreground text-[11px]">ระยะเวลากู้ (Terms):</span>
                            <p className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
                              {selectedDetail.terms_months || 0} งวด (เดือน)
                            </p>
                          </div>

                          <div className="bg-slate-50 dark:bg-slate-900 p-2.5 rounded border">
                            <span className="text-muted-foreground text-[11px]">อัตราดอกเบี้ย (Interest Rate):</span>
                            <p className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
                              {selectedDetail.interest_rate ? `${selectedDetail.interest_rate}%` : "-"}
                            </p>
                          </div>

                          <div className="bg-slate-50 dark:bg-slate-900 p-2.5 rounded border">
                            <span className="text-muted-foreground text-[11px]">ค่างวดต่อเดือน (Monthly Payment):</span>
                            <p className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
                              {formatCurrency(selectedDetail.monthly_payment)} บาท/เดือน
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 4: อุปกรณ์ตกแต่งและค่าใช้จ่าย (SCRDA01 / IDFSFL) */}
                  {activeTab === "accessories_expenses" && (
                    <div className="space-y-4 text-xs">
                      {/* Accessories Table */}
                      <div className="border border-border rounded p-3 bg-card space-y-3">
                        <div className="flex items-center justify-between border-b pb-1.5">
                          <h4 className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                            <Package className="h-4 w-4 text-blue-600" />
                            รายการอุปกรณ์ตกแต่งที่ติดตั้ง (SCRDA01)
                          </h4>
                          <span className="text-muted-foreground text-[11px]">
                            ทั้งหมด {selectedDetail.accessories?.length || 0} รายการ
                          </span>
                        </div>

                        {selectedDetail.accessories && selectedDetail.accessories.length > 0 ? (
                          <div className="border border-border rounded overflow-hidden">
                            <Table>
                              <TableHeader className="bg-muted/60">
                                <TableRow className="h-6">
                                  <TableHead className="h-6 py-0 px-2 w-10 text-center text-[10px]">#</TableHead>
                                  <TableHead className="h-6 py-0 px-2.5 text-[10px]">ชื่ออุปกรณ์ตกแต่ง / สินค้า</TableHead>
                                  <TableHead className="h-6 py-0 px-2 text-center w-16 text-[10px]">จำนวน</TableHead>
                                  <TableHead className="h-6 py-0 px-2 text-right w-24 text-[10px]">ราคา/หน่วย</TableHead>
                                  <TableHead className="h-6 py-0 px-2.5 text-right w-28 text-[10px]">รวมเงิน</TableHead>
                                  <TableHead className="h-6 py-0 px-2 text-center w-20 text-[10px]">สถานะ</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {selectedDetail.accessories.map((acc, idx) => (
                                  <TableRow key={idx} className="h-7 text-xs border-b border-border/40">
                                    <TableCell className="h-7 py-1 px-2 text-center font-mono text-[11px] text-muted-foreground">
                                      {acc.seq_no || idx + 1}
                                    </TableCell>
                                    <TableCell className="h-7 py-1 px-2.5 font-medium">
                                      {acc.item_name}
                                    </TableCell>
                                    <TableCell className="h-7 py-1 px-2 text-center font-mono">
                                      {acc.quantity}
                                    </TableCell>
                                    <TableCell className="h-7 py-1 px-2 text-right font-mono">
                                      {formatCurrency(acc.unit_price)}
                                    </TableCell>
                                    <TableCell className="h-7 py-1 px-2.5 text-right font-mono font-medium">
                                      {formatCurrency(acc.total_amount)}
                                    </TableCell>
                                    <TableCell className="h-7 py-1 px-2 text-center">
                                      <Badge
                                        variant="outline"
                                        className={cn(
                                          "text-[10px] py-0 px-1 font-normal",
                                          acc.is_free
                                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                            : "bg-blue-50 text-blue-700 border-blue-200"
                                        )}
                                      >
                                        {acc.is_free ? "ของแถม" : "คิดเงิน"}
                                      </Badge>
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        ) : (
                          <div className="py-6 text-center text-muted-foreground text-xs">
                            ไม่มีรายการอุปกรณ์ตกแต่งเพิ่มเติมในใบขอซื้อนี้
                          </div>
                        )}
                      </div>

                      {/* Expenses & Fees Breakdown (IDFSFL) */}
                      <div className="border border-border rounded p-3 bg-card space-y-3">
                        <h4 className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 border-b pb-1.5">
                          <DollarSign className="h-4 w-4 text-amber-600" />
                          รายการค่าใช้จ่ายและเงินมัดจำ (IDFSFL)
                        </h4>

                        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs">
                          {selectedDetail.expenses?.map((exp, idx) => (
                            <div key={idx} className="bg-slate-50 dark:bg-slate-900 p-2 rounded border">
                              <span className="text-muted-foreground text-[10px] block truncate">{exp.name}:</span>
                              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                {formatCurrency(exp.amount)} บาท
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Linked Deposits from BIKRT4 */}
                      {selectedDetail.deposits && selectedDetail.deposits.length > 0 && (
                        <div className="border border-border rounded p-3 bg-card space-y-3">
                          <h4 className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 border-b pb-1.5">
                            <Layers className="h-4 w-4 text-emerald-600" />
                            ใบเสร็จรับเงินมัดจำ / รับแทนล่วงหน้าที่เชื่อมโยง (BIKRT4)
                          </h4>

                          <div className="border border-border rounded overflow-hidden">
                            <Table>
                              <TableHeader className="bg-muted/60">
                                <TableRow className="h-6">
                                  <TableHead className="h-6 py-0 px-2.5 text-[10px] font-mono">เลขที่ใบเสร็จ</TableHead>
                                  <TableHead className="h-6 py-0 px-2 text-center text-[10px] font-mono">วันที่</TableHead>
                                  <TableHead className="h-6 py-0 px-2 text-center text-[10px]">ประเภทชำระ</TableHead>
                                  <TableHead className="h-6 py-0 px-2 text-center text-[10px] font-mono">เช็คเลขที่</TableHead>
                                  <TableHead className="h-6 py-0 px-2.5 text-right text-[10px] font-mono">จำนวนเงิน</TableHead>
                                  <TableHead className="h-6 py-0 px-2.5 text-[10px]">หมายเหตุ</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {selectedDetail.deposits.map((dep, idx) => (
                                  <TableRow key={idx} className="h-7 text-xs border-b border-border/40">
                                    <TableCell className="h-7 py-1 px-2.5 font-mono font-bold text-blue-700">
                                      {dep.deposit_doc_no}
                                    </TableCell>
                                    <TableCell className="h-7 py-1 px-2 text-center font-mono">
                                      {dep.deposit_date_formatted}
                                    </TableCell>
                                    <TableCell className="h-7 py-1 px-2 text-center">
                                      {dep.payment_type === "C" ? "เงินสด" : dep.payment_type === "Q" ? "เช็ค" : "โอนเงิน"}
                                    </TableCell>
                                    <TableCell className="h-7 py-1 px-2 text-center font-mono">
                                      {dep.cheque_no || "-"}
                                    </TableCell>
                                    <TableCell className="h-7 py-1 px-2.5 text-right font-mono font-bold text-emerald-700">
                                      {formatCurrency(dep.deposit_amount)}
                                    </TableCell>
                                    <TableCell className="h-7 py-1 px-2.5 truncate max-w-[200px] text-slate-600">
                                      {dep.narration || "-"}
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Modal Bottom Action Footer */}
            <div className="px-4 py-2 bg-muted/30 border-t border-border flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 px-3 text-xs text-slate-700 border-slate-300"
                  onClick={() => handleOpenPrintPreview(selectedDetail)}
                >
                  <Printer className="h-3.5 w-3.5 mr-1" />
                  พิมพ์เอกสาร (F2)
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 px-4 text-xs text-slate-600"
                  onClick={() => setIsReviewModalOpen(false)}
                >
                  ปิดหน้าต่าง (F12)
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── 6. Voucher Print Preview Dialog ─────────────────────────────── */}
      {printModalOpen && printDetail && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-background border border-border rounded-lg shadow-2xl w-full max-w-4xl max-h-[95vh] flex flex-col overflow-hidden animate-in fade-in-50 zoom-in-95">
            {/* Print Header */}
            <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Printer className="h-4 w-4 text-blue-400" />
                <h3 className="font-semibold text-sm">
                  ตัวอย่างก่อนพิมพ์: ใบขอซื้อและการอนุมัติขายรถยนต์ (CRM230P) #{printDetail.order_no}
                </h3>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="h-6 w-6 p-0 text-slate-300 hover:text-white"
                onClick={() => setPrintModalOpen(false)}
              >
                ✕
              </Button>
            </div>

            {/* Printable Content Container */}
            <div className="flex-1 overflow-y-auto p-6 bg-white text-slate-900" id="printable-voucher-content">
              {/* Header Company */}
              <div className="border-b-2 border-slate-900 pb-3 mb-4">
                <div className="flex justify-between items-start">
                  <div>
                    <h1 className="text-xl font-bold tracking-tight">บริษัท ระยองอีซูซุเซลส์ จำกัด</h1>
                    <p className="text-xs text-slate-600">
                      สำนักงานใหญ่: 99 หมู่ 1 ถ.สุขุมวิท ต.เนินพระ อ.เมือง จ.ระยอง 21000
                    </p>
                    <p className="text-xs text-slate-600">โทร. 038-682-888 | เลขประจำตัวผู้เสียภาษี: 0215536000123</p>
                  </div>
                  <div className="text-right">
                    <Badge variant="outline" className="text-xs font-mono border-slate-400 mb-1">
                      CRM230P / AS-400
                    </Badge>
                    <h2 className="text-base font-bold text-blue-900">ใบอนุมัติการขายรถยนต์</h2>
                    <p className="font-mono text-xs">เลขที่: <strong>{printDetail.order_no}</strong></p>
                    <p className="text-xs">วันที่: <strong>{printDetail.order_date_formatted || "-"}</strong></p>
                  </div>
                </div>
              </div>

              {/* Customer & Vehicle Info Grid */}
              <div className="grid grid-cols-2 gap-4 mb-4 text-xs">
                <div className="border border-slate-300 rounded p-2.5 bg-slate-50 space-y-1">
                  <span className="font-bold text-slate-900 block border-b border-slate-200 pb-1">
                    ข้อมูลผู้สั่งซื้อ (Customer Details)
                  </span>
                  <p>รหัสลูกค้า: <strong className="font-mono text-red-700">{printDetail.customer_code}</strong></p>
                  <p>ชื่อลูกค้า: <strong>{printDetail.customer_name}</strong></p>
                  <p>ที่อยู่: {printDetail.customer_address1} {printDetail.customer_address2}</p>
                  <p>โทรศัพท์: <span className="font-mono">{printDetail.customer_phone || "-"}</span></p>
                  <p>พนักงานขาย: <strong>{printDetail.salesman_name || printDetail.salesman_code}</strong></p>
                </div>

                <div className="border border-slate-300 rounded p-2.5 bg-slate-50 space-y-1">
                  <span className="font-bold text-slate-900 block border-b border-slate-200 pb-1">
                    ข้อมูลรถยนต์ (Vehicle Details)
                  </span>
                  <p>รุ่นรถ: <strong>{printDetail.model_code} - {printDetail.model_name}</strong></p>
                  <p>สีรถ: <strong>{printDetail.color_name || printDetail.color_code}</strong></p>
                  <p>เลขคัสซี/ตัวถัง: <strong className="font-mono text-blue-900">{printDetail.chassis_no || "-"}</strong></p>
                  <p>เลขเครื่องยนต์: <span className="font-mono font-bold">{printDetail.engine_no || "-"}</span></p>
                  <p>เงื่อนไขการขาย: <strong>{printDetail.sale_type === "F" ? `เช่าซื้อ (${printDetail.finance_name})` : "เงินสด"}</strong></p>
                </div>
              </div>

              {/* Financial Breakdown Table */}
              <div className="border border-slate-300 rounded overflow-hidden mb-4 text-xs">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-100 border-b border-slate-300">
                    <tr>
                      <th className="py-1.5 px-3">รายการการเงิน</th>
                      <th className="py-1.5 px-3 text-right">จำนวนเงิน (บาท)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    <tr>
                      <td className="py-1.5 px-3">ราคาจำหน่ายรถยนต์ (Unit Price)</td>
                      <td className="py-1.5 px-3 text-right font-mono">{formatCurrency(printDetail.unit_price)}</td>
                    </tr>
                    {printDetail.discount_amount > 0 && (
                      <tr>
                        <td className="py-1.5 px-3 text-red-600">หัก: ส่วนลดพิเศษ (Discount)</td>
                        <td className="py-1.5 px-3 text-right font-mono text-red-600">-{formatCurrency(printDetail.discount_amount)}</td>
                      </tr>
                    )}
                    <tr className="bg-slate-50 font-bold">
                      <td className="py-1.5 px-3">ราคาสุทธิ (Net Amount)</td>
                      <td className="py-1.5 px-3 text-right font-mono text-emerald-800">{formatCurrency(printDetail.net_amount)}</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3">เงินดาวน์ (Down Payment)</td>
                      <td className="py-1.5 px-3 text-right font-mono">{formatCurrency(printDetail.down_payment)}</td>
                    </tr>
                    {printDetail.sale_type === "F" && (
                      <tr>
                        <td className="py-1.5 px-3">ยอดจัดไฟแนนซ์ (Finance Principal)</td>
                        <td className="py-1.5 px-3 text-right font-mono">{formatCurrency(printDetail.finance_amount || printDetail.net_amount - printDetail.down_payment)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Thai Baht text */}
              <div className="p-2 bg-slate-100 rounded text-right text-xs mb-6">
                จำนวนเงินตัวอักษร: <strong>( {thaiBahtText(printDetail.net_amount)} )</strong>
              </div>

              {/* Approval status banner */}
              <div className="border border-slate-300 rounded p-3 mb-6 bg-slate-50 text-xs flex justify-between items-center">
                <div>
                  <span className="text-slate-500">สถานะการพิจารณา:</span>
                  <span className="font-bold text-emerald-800 ml-2">
                    {printDetail.is_approved ? "✓ อนุมัติการขายแล้ว" : "⏳ อยู่ระหว่างรอการอนุมัติ"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">วันที่อนุมัติ:</span>
                  <span className="font-mono font-bold ml-1">{printDetail.approved_date_formatted || "-"}</span>
                </div>
                <div>
                  <span className="text-slate-500">ผู้อนุมัติ:</span>
                  <span className="font-bold ml-1">{printDetail.approved_by || "Admin"}</span>
                </div>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-3 gap-6 pt-6 text-center text-xs">
                <div className="space-y-10">
                  <p className="border-b border-slate-400 pb-8"></p>
                  <p>ผู้สั่งซื้อรถยนต์</p>
                  <p className="text-[10px] text-slate-500">วันที่ ____/____/________</p>
                </div>
                <div className="space-y-10">
                  <p className="border-b border-slate-400 pb-8"></p>
                  <p>พนักงานขาย / ที่ปรึกษาการขาย</p>
                  <p className="text-[10px] text-slate-500">วันที่ ____/____/________</p>
                </div>
                <div className="space-y-10">
                  <p className="border-b border-slate-400 pb-8"></p>
                  <p className="font-bold">ผู้อนุมัติการขาย (ผู้มีอำนาจลงนาม)</p>
                  <p className="text-[10px] text-slate-500">วันที่ ____/____/________</p>
                </div>
              </div>
            </div>

            {/* Print Footer Controls */}
            <div className="px-4 py-2.5 bg-muted/40 border-t border-border flex items-center justify-between shrink-0">
              <span className="text-xs text-muted-foreground font-mono">
                CRM230P - Official Approval Voucher
              </span>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  className="h-8 px-4 text-xs bg-blue-700 hover:bg-blue-800 text-white font-medium"
                  onClick={triggerIframePrint}
                  disabled={isPrinting}
                >
                  <Printer className="h-3.5 w-3.5 mr-1" />
                  {isPrinting ? "กำลังส่งคำสั่งพิมพ์..." : "พิมพ์เอกสาร (Print)"}
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 px-3 text-xs"
                  onClick={() => setPrintModalOpen(false)}
                >
                  ปิด
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
