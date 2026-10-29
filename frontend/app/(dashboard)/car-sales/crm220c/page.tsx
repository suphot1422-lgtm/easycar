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
  Plus,
  Coins,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileText,
  Building2,
  Car,
  User,
  Hash,
  Layers,
  X,
  Eye,
  Edit3,
  SlidersHorizontal,
  CreditCard,
  Trash2,
} from "lucide-react"
import { formatCurrency, cn, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

interface DepositOrderItem {
  status: string
  status_name: string
  deposit_doc_no: number
  deposit_date: number
  deposit_date_formatted: string
  customer_code: string
  customer_name: string
  payment_type: string
  payment_type_name: string
  bank_code: string
  bank_name: string
  cheque_no: string
  due_date: number
  due_date_formatted: string
  deposit_amount: number
  narration: string
}

interface DepositLineItem {
  seq: number
  item_name: string
  amount: number
  chassis_no?: string
}

interface DepositDetail {
  status: string
  status_name: string
  deposit_doc_no: number
  deposit_date: number
  deposit_date_formatted: string
  customer_code: string
  customer_name: string
  customer_address1?: string
  customer_address2?: string
  company_code: string
  branch_code: string
  payment_type: string
  payment_type_name: string
  bank_code: string
  bank_name: string
  cheque_no: string
  due_date: number
  due_date_formatted: string
  deposit_amount: number
  narration: string
  chassis_no: string
  model_name: string
  color_name: string
  booking_order_no: number
  items: DepositLineItem[]
}

interface BankLookup {
  code: string
  name: string
}

interface BookingOrderLookup {
  order_no: number
  order_date_formatted: string
  customer_code: string
  customer_name: string
  model_name: string
  chassis_no: string
  color_name: string
}

const PAGE_SIZE = 10

const COMMON_DEPOSIT_CHIPS = [
  "เงินมัดจำ/เงินจองรถยนต์",
  "เงินมัดจำป้ายแดง",
  "ค่าจดทะเบียนรถยนต์",
  "ค่า พ.ร.บ. คุ้มครองผู้ประสบภัย",
  "ค่าเบี้ยประกันภัยชั้น 1",
  "ค่ามัดจำอุปกรณ์ตกแต่ง",
  "เงินดาวน์งวดแรก",
]

export default function CRM220CPage() {
  const router = useRouter()

  // Main state
  const [items, setItems] = useState<DepositOrderItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [paymentTypeFilter, setPaymentTypeFilter] = useState("ALL") // ALL, C, Q, T
  const [statusFilter, setStatusFilter] = useState<"ALL" | "A" | "C">("ALL") // ALL, A (ปกติ), C (ยกเลิก)
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [page, setPage] = useState(1)

  // Selection
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [activeRow, setActiveRow] = useState<DepositOrderItem | null>(null)

  // Bank Lookup list
  const [banks, setBanks] = useState<BankLookup[]>([])

  // Create / Edit Modal State (SCRN01 - SCRN04)
  const [openModal, setOpenModal] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [modalForm, setModalForm] = useState({
    doc_no: 0,
    status: "A",
    company_code: "99",
    branch_code: "00",
    deposit_date: "",
    customer_code: "",
    customer_name: "",
    booking_order_no: "",
    chassis_no: "",
    model_name: "",
    color_name: "",
    payment_type: "C", // C = Cash, Q = Cheque, T = Transfer
    bank_code: "",
    cheque_no: "",
    due_date: "",
    narration: "",
  })
  const isReadOnlyModal = isEditing && modalForm.status === "C"
  const [modalItems, setModalItems] = useState<DepositLineItem[]>([
    { seq: 1, item_name: "เงินมัดจำ/เงินจองรถยนต์", amount: 1000 },
  ])

  // Cancel Dialog
  const [openCancelConfirm, setOpenCancelConfirm] = useState(false)
  const [cancelTargetNo, setCancelTargetNo] = useState<number | null>(null)

  // Booking Lookup Modal
  const [openBookingLookup, setOpenBookingLookup] = useState(false)
  const [bookingOrders, setBookingOrders] = useState<BookingOrderLookup[]>([])
  const [bookingSearch, setBookingSearch] = useState("")
  const [loadingBookings, setLoadingBookings] = useState(false)

  // Print Preview Voucher Modal
  const [openPrintModal, setOpenPrintModal] = useState(false)
  const [printDetail, setPrintDetail] = useState<DepositDetail | null>(null)
  const [loadingPrint, setLoadingPrint] = useState(false)

  // Toast
  const [toastMessage, setToastMessage] = useState<{ text: string; type: "success" | "error" } | null>(null)

  const showToast = useCallback((text: string, type: "success" | "error" = "success") => {
    setToastMessage({ text, type })
    setTimeout(() => setToastMessage(null), 3500)
  }, [])

  // 1. Fetch bank lookup
  useEffect(() => {
    const fetchBanks = async () => {
      try {
        const res = await fetch("/api/v1/car/lookups/banks")
        if (res.ok) {
          const data = await res.json()
          setBanks(data)
        }
      } catch (err) {
        console.error("Failed to load banks", err)
      }
    }
    fetchBanks()
  }, [])

  // 2. Fetch deposits data
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.append("limit", "500")
      if (paymentTypeFilter !== "ALL") params.append("payment_type", paymentTypeFilter)
      if (fromDate) params.append("from_date", fromDate)
      if (toDate) params.append("to_date", toDate)
      if (search.trim()) params.append("search", search.trim())

      const res = await fetch(`/api/v1/car/deposits?${params.toString()}`)
      if (!res.ok) throw new Error("Failed to fetch deposits")
      const data = await res.json()
      setItems(data.items || [])
      setPage(1)
      setSelectedIds(new Set())
    } catch (err: any) {
      console.error(err)
      showToast("ไม่สามารถโหลดข้อมูลเงินรับแทนล่วงหน้าได้", "error")
    } finally {
      setLoading(false)
    }
  }, [paymentTypeFilter, fromDate, toDate, search, showToast])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Filtered & Paginated items
  const filteredItems = useMemo(() => {
    if (statusFilter === "A") {
      return items.filter((i) => i.status !== "C")
    }
    if (statusFilter === "C") {
      return items.filter((i) => i.status === "C")
    }
    return items
  }, [items, statusFilter])
  const totalPages = Math.ceil(filteredItems.length / PAGE_SIZE) || 1
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  const totalAmount = useMemo(() => {
    return filteredItems.reduce((acc, it) => acc + (it.deposit_amount || 0), 0)
  }, [filteredItems])

  // Calculated modal total amount
  const calculatedModalTotal = useMemo(() => {
    return modalItems.reduce((acc, it) => acc + (Number(it.amount) || 0), 0)
  }, [modalItems])

  // Selection toggle
  const handleToggleSelectAll = () => {
    if (selectedIds.size === paginatedItems.length && paginatedItems.length > 0) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(paginatedItems.map((i) => i.deposit_doc_no)))
    }
  }

  const handleToggleSelectRow = (docNo: number, e: React.MouseEvent) => {
    e.stopPropagation()
    const next = new Set(selectedIds)
    if (next.has(docNo)) next.delete(docNo)
    else next.add(docNo)
    setSelectedIds(next)
  }

  // Open Create Modal
  const handleOpenCreateModal = () => {
    setIsEditing(false)
    const now = new Date()
    const yy = String(now.getFullYear() + 543).slice(-2)
    const mm = String(now.getMonth() + 1).padStart(2, "0")
    const dd = String(now.getDate()).padStart(2, "0")
    const todayAs400 = `${dd}/${mm}/${yy}`

    setModalForm({
      doc_no: 0,
      status: "A",
      company_code: "99",
      branch_code: "00",
      deposit_date: todayAs400,
      customer_code: "",
      customer_name: "",
      booking_order_no: "",
      chassis_no: "",
      model_name: "",
      color_name: "",
      payment_type: "C",
      bank_code: "",
      cheque_no: "",
      due_date: todayAs400,
      narration: "",
    })
    setModalItems([{ seq: 1, item_name: "เงินมัดจำ/เงินจองรถยนต์", amount: 1000 }])
    setOpenModal(true)
  }

  // Open Edit / Review Modal (Double click row)
  const handleOpenEditModal = async (docNo: number, rowStatus?: string) => {
    try {
      const res = await fetch(`/api/v1/car/deposits/${docNo}`)
      if (!res.ok) throw new Error("Failed to load deposit detail")
      const data: DepositDetail = await res.json()

      setIsEditing(true)
      setModalForm({
        doc_no: data.deposit_doc_no,
        status: (data as any).status || rowStatus || "A",
        company_code: data.company_code || "99",
        branch_code: data.branch_code || "00",
        deposit_date: data.deposit_date_formatted || "",
        customer_code: data.customer_code || "",
        customer_name: data.customer_name || "",
        booking_order_no: data.booking_order_no ? String(data.booking_order_no) : "",
        chassis_no: data.chassis_no || "",
        model_name: data.model_name || "",
        color_name: data.color_name || "",
        payment_type: data.payment_type || "C",
        bank_code: data.bank_code || "",
        cheque_no: data.cheque_no || "",
        due_date: data.due_date_formatted || data.deposit_date_formatted || "",
        narration: data.narration || "",
      })
      setModalItems(data.items || [{ seq: 1, item_name: "เงินมัดจำ/เงินจองรถยนต์", amount: data.deposit_amount }])
      setOpenModal(true)
    } catch (err) {
      console.error(err)
      showToast("ไม่สามารถเปิดรายละเอียดใบรับเงินได้", "error")
    }
  }

  // Handle Save / Submit Deposit (F6 in modal or footer)
  const handleSubmitDeposit = async () => {
    if (!modalForm.customer_code.trim()) {
      showToast("กรุณาระบุรหัสลูกค้า", "error")
      return
    }
    if (calculatedModalTotal <= 0) {
      showToast("กรุณาระบุจำนวนเงินให้ถูกต้อง", "error")
      return
    }

    setIsSubmitting(true)
    try {
      const payload = {
        company_code: modalForm.company_code,
        branch_code: modalForm.branch_code,
        deposit_date: modalForm.deposit_date,
        customer_code: modalForm.customer_code.trim(),
        customer_name: modalForm.customer_name.trim(),
        booking_order_no: modalForm.booking_order_no ? parseInt(modalForm.booking_order_no) : null,
        chassis_no: modalForm.chassis_no.trim(),
        payment_type: modalForm.payment_type,
        bank_code: modalForm.bank_code,
        cheque_no: modalForm.cheque_no.trim(),
        due_date: modalForm.due_date || modalForm.deposit_date,
        amount: calculatedModalTotal,
        narration: modalForm.narration.trim() || modalItems[0]?.item_name || "รับเงินมัดจำ",
        items: modalItems.map((it, idx) => ({
          seq: idx + 1,
          item_name: it.item_name.trim(),
          amount: Number(it.amount) || 0,
          chassis_no: modalForm.chassis_no.trim(),
        })),
      }

      const url = isEditing
        ? `/api/v1/car/deposits/${modalForm.doc_no}`
        : `/api/v1/car/deposits`
      const method = isEditing ? "PUT" : "POST"

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "Save failed")

      showToast(data.message || (isEditing ? "แก้ไขใบรับเงินสำเร็จ" : "บันทึกใบรับเงินสำเร็จ"))
      setOpenModal(false)
      fetchData()
    } catch (err: any) {
      console.error(err)
      showToast(err.message || "เกิดข้อผิดพลาดในการบันทึก", "error")
    } finally {
      setIsSubmitting(false)
    }
  }

  // Handle Cancel Deposit (F4)
  const handleCancelDeposit = async () => {
    if (!cancelTargetNo) return
    setIsSubmitting(true)
    try {
      const res = await fetch(`/api/v1/car/deposits/${cancelTargetNo}/cancel`, {
        method: "POST",
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "Cancel failed")

      showToast(data.message || `ยกเลิกใบรับเงินเลขที่ ${cancelTargetNo} สำเร็จ`)
      setOpenCancelConfirm(false)
      setOpenModal(false)
      fetchData()
    } catch (err: any) {
      console.error(err)
      showToast(err.message || "เกิดข้อผิดพลาดในการยกเลิก", "error")
    } finally {
      setIsSubmitting(false)
    }
  }

  // Fetch Booking Orders for Lookup
  const fetchBookingOrders = async () => {
    setLoadingBookings(true)
    try {
      const res = await fetch(
        `/api/v1/car/orders?limit=50&search=${encodeURIComponent(bookingSearch)}`
      )
      if (res.ok) {
        const data = await res.json()
        setBookingOrders(data.items || [])
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoadingBookings(false)
    }
  }

  const handleSelectBookingOrder = (order: BookingOrderLookup) => {
    setModalForm((prev) => ({
      ...prev,
      booking_order_no: String(order.order_no),
      customer_code: order.customer_code,
      customer_name: order.customer_name,
      chassis_no: order.chassis_no,
      model_name: order.model_name,
      color_name: order.color_name,
      narration: `รับเงินมัดจำตามใบจอง ${order.order_no} (${order.customer_name})`,
    }))
    setOpenBookingLookup(false)
  }

  // Add Line Item in Modal
  const handleAddItem = (presetName?: string) => {
    setModalItems((prev) => [
      ...prev,
      {
        seq: prev.length + 1,
        item_name: presetName || "เงินมัดจำ/รับแทนล่วงหน้า",
        amount: 0,
      },
    ])
  }

  const handleRemoveItem = (index: number) => {
    if (modalItems.length <= 1) {
      showToast("ต้องมีรายการรับเงินอย่างน้อย 1 รายการ", "error")
      return
    }
    setModalItems((prev) => prev.filter((_, idx) => idx !== index))
  }

  // Open Print Modal
  const handleOpenPrintModal = async (docNo: number) => {
    setLoadingPrint(true)
    setOpenPrintModal(true)
    try {
      const res = await fetch(`/api/v1/car/deposits/${docNo}`)
      if (!res.ok) throw new Error("Failed to load print data")
      const data: DepositDetail = await res.json()
      setPrintDetail(data)
    } catch (err) {
      console.error(err)
      showToast("ไม่สามารถโหลดข้อมูลสำหรับพิมพ์ได้", "error")
      setOpenPrintModal(false)
    } finally {
      setLoadingPrint(false)
    }
  }

  // Isolated Iframe Print Engine
  const handleTriggerIsolatedPrint = () => {
    const printContent = document.getElementById("deposit-print-sheet")
    if (!printContent) return

    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.right = "0"
    iframe.style.bottom = "0"
    iframe.style.width = "0"
    iframe.style.height = "0"
    iframe.style.border = "0"
    document.body.appendChild(iframe)

    const doc = iframe.contentWindow?.document
    if (!doc) return

    doc.open()
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>CRM220C_${printDetail?.deposit_doc_no || "DepositVoucher"}</title>
          <link rel="preconnect" href="https://fonts.googleapis.com">
          <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
          <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@300;400;500;600;700&display=swap" rel="stylesheet">
          <style>
            @page {
              size: A4 portrait;
              margin: 12mm 15mm 12mm 15mm;
            }
            body {
              font-family: 'Sarabun', sans-serif;
              color: #0f172a;
              background: #fff;
              margin: 0;
              padding: 0;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            table {
              border-collapse: collapse;
              width: 100%;
            }
            th, td {
              border: 1px solid #cbd5e1;
              padding: 6px 8px;
              font-size: 11.5px;
            }
            th {
              background-color: #f1f5f9;
              font-weight: 600;
            }
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            .font-bold { font-weight: bold; }
            .font-mono { font-family: ui-monospace, monospace; }
          </style>
        </head>
        <body>
          ${printContent.innerHTML}
          <script>
            window.onload = function() {
              window.focus();
              window.print();
              setTimeout(function() {
                window.parent.document.body.removeChild(window.frameElement);
              }, 500);
            };
          </script>
        </body>
      </html>
    `)
    doc.close()
  }

  // Export Excel
  const handleExportExcel = () => {
    if (items.length === 0) {
      showToast("ไม่มีข้อมูลสำหรับส่งออก", "error")
      return
    }

    exportReportToExcel({
      reportCode: "CRM220C",
      reportTitle: "รายงานเงินรับแทนล่วงหน้าและมัดจำ",
      params: {
        "ประเภทชำระเงิน": paymentTypeFilter,
        "ช่วงวันที่": fromDate || toDate ? `${fromDate} - ${toDate}` : "ทั้งหมด",
        "ค้นหา": search || "ทั้งหมด",
      },
      headers: [
        "เลขที่ใบรับเงิน",
        "วันที่รับเงิน",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "วิธีชำระเงิน",
        "ธนาคาร",
        "เลขที่เช็ค/อ้างอิง",
        "วันครบกำหนด",
        "จำนวนเงิน (บาท)",
        "หมายเหตุ",
        "สถานะ",
      ],
      rows: items.map((r) => [
        r.deposit_doc_no,
        r.deposit_date_formatted,
        r.customer_code,
        r.customer_name,
        r.payment_type_name,
        r.bank_name || r.bank_code,
        r.cheque_no,
        r.due_date_formatted,
        r.deposit_amount,
        r.narration,
        r.status_name,
      ]),
    })
    showToast("ส่งออกไฟล์ Excel สำเร็จ")
  }

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // F1 / F6 = Create
      if ((e.key === "F1" || e.key === "F6") && !openModal && !openBookingLookup) {
        e.preventDefault()
        handleOpenCreateModal()
      }
      // F2 = Edit
      else if (e.key === "F2" && !openModal) {
        e.preventDefault()
        const target = activeRow || (paginatedItems.length > 0 ? paginatedItems[0] : null)
        if (target) handleOpenEditModal(target.deposit_doc_no, target.status)
      }
      // F4 = Cancel
      else if (e.key === "F4" && !openModal) {
        e.preventDefault()
        const target = activeRow || (paginatedItems.length > 0 ? paginatedItems[0] : null)
        if (target) {
          setCancelTargetNo(target.deposit_doc_no)
          setOpenCancelConfirm(true)
        }
      }
      // F8 = Print
      else if (e.key === "F8" && !openModal) {
        e.preventDefault()
        const target = activeRow || (paginatedItems.length > 0 ? paginatedItems[0] : null)
        if (target) handleOpenPrintModal(target.deposit_doc_no)
      }
      // F3 = Exit
      else if (e.key === "F3") {
        e.preventDefault()
        router.push("/car-sales")
      }
      // Enter = Edit active row
      else if (e.key === "Enter" && activeRow && !openModal && !openPrintModal && !openCancelConfirm && !openBookingLookup) {
        e.preventDefault()
        handleOpenEditModal(activeRow.deposit_doc_no, activeRow.status)
      }
      // Escape = Close modals
      else if (e.key === "Escape") {
        if (openPrintModal) setOpenPrintModal(false)
        else if (openCancelConfirm) setOpenCancelConfirm(false)
        else if (openBookingLookup) setOpenBookingLookup(false)
        else if (openModal) setOpenModal(false)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [activeRow, paginatedItems, openModal, openPrintModal, openCancelConfirm, openBookingLookup, router])

  return (
    <div className="flex flex-col min-h-screen bg-slate-50/50 dark:bg-slate-950 pb-20">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={cn(
            "fixed top-4 right-4 z-[99999] px-4 py-3 rounded-xl shadow-xl border flex items-center gap-2.5 text-sm font-semibold transition-all transform animate-in slide-in-from-top-2",
            toastMessage.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 border-emerald-200"
              : "bg-red-50 dark:bg-red-950 text-red-800 dark:text-red-200 border-red-200"
          )}
        >
          {toastMessage.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-red-600" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Main Container */}
      <div className="p-4 sm:p-6 space-y-4 max-w-[1700px] mx-auto w-full">
        {/* Header Card (Zero-Action Clean Top Header) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
              CRM220C — เงินรับแทนล่วงหน้า
            </h1>
          </div>
        </div>

        {/* Filters Toolbar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Company & Branch Selectors */}
            <div className="flex items-center gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600 font-medium">บริษัท:</span>
                <select
                  defaultValue="99"
                  className="h-9 px-2.5 border border-slate-200 rounded-xl bg-slate-50/50 text-slate-800 text-xs font-medium"
                >
                  <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600 font-medium">สาขา:</span>
                <select
                  defaultValue="00"
                  className="h-9 px-2.5 border border-slate-200 rounded-xl bg-slate-50/50 text-slate-800 text-xs font-medium"
                >
                  <option value="00">00 — สำนักงานใหญ่</option>
                </select>
              </div>
            </div>

            {/* Search Input (No placeholder per AGENTS.md) */}
            <div className="relative flex-1 min-w-[260px] max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onFocus={(e) => e.target.select()}
                className="pl-9 h-9.5 text-xs rounded-xl border-slate-200 bg-slate-50/50 focus:bg-white transition-colors"
              />
            </div>

            {/* Status Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-800/60 p-1 rounded-xl">
              {[
                { id: "ALL", label: "ทั้งหมด" },
                { id: "A", label: "ปกติ" },
                { id: "C", label: "ยกเลิก" },
              ].map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    setStatusFilter(s.id as "ALL" | "A" | "C")
                    setPage(1)
                  }}
                  className={cn(
                    "px-3 py-1.5 text-xs font-semibold rounded-lg transition-all",
                    statusFilter === s.id
                      ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* Payment Type Pills */}
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-800/60 p-1 rounded-xl">
              {[
                { id: "ALL", label: "ทุกวิธีชำระ" },
                { id: "C", label: "เงินสด" },
                { id: "Q", label: "เช็ค" },
                { id: "T", label: "โอนเงิน" },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setPaymentTypeFilter(t.id)}
                  className={cn(
                    "px-3 py-1.5 text-xs font-semibold rounded-lg transition-all",
                    paymentTypeFilter === t.id
                      ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Date Filters */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">วันที่รับ:</span>
              <AS400DatePicker
                value={fromDate}
                onChange={setFromDate}
                className="w-32 h-9 text-xs"
              />
              <span className="text-xs text-slate-400">-</span>
              <AS400DatePicker
                value={toDate}
                onChange={setToDate}
                className="w-32 h-9 text-xs"
              />
              {(fromDate || toDate) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setFromDate("")
                    setToDate("")
                  }}
                  className="h-8 px-2 text-xs text-slate-500 hover:text-red-600"
                >
                  <X className="w-3.5 h-3.5" />
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Main Data Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-10 text-center">
                    <input
                      type="checkbox"
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      checked={
                        paginatedItems.length > 0 && selectedIds.size === paginatedItems.length
                      }
                      onChange={handleToggleSelectAll}
                    />
                  </TableHead>
                  <TableHead className="w-10 text-center font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    #
                  </TableHead>
                  <TableHead className="w-20 text-center font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    สถานะ
                  </TableHead>
                  <TableHead className="w-28 font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    เลขที่ใบรับเงิน
                  </TableHead>
                  <TableHead className="w-24 text-center font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    วันที่รับเงิน
                  </TableHead>
                  <TableHead className="w-28 font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    รหัสลูกค้า
                  </TableHead>
                  <TableHead className="min-w-[160px] font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    ชื่อลูกค้า
                  </TableHead>
                  <TableHead className="w-28 text-center font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    วิธีชำระเงิน
                  </TableHead>
                  <TableHead className="w-32 font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    ธนาคาร
                  </TableHead>
                  <TableHead className="w-32 font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    เลขที่เช็ค/อ้างอิง
                  </TableHead>
                  <TableHead className="w-24 text-center font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    วันครบกำหนด
                  </TableHead>
                  <TableHead className="w-32 text-right font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    จำนวนเงิน (บาท)
                  </TableHead>
                  <TableHead className="min-w-[180px] font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    หมายเหตุ/วัตถุประสงค์
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-44 text-center">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
                        <span className="text-xs text-slate-500">กำลังโหลดข้อมูล...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-40 text-center">
                      <div className="flex flex-col items-center justify-center gap-1.5 text-slate-400">
                        <FileText className="w-8 h-8 opacity-40" />
                        <span className="text-xs">ไม่พบข้อมูลใบรับเงินตามเงื่อนไขที่เลือก</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedItems.map((row, idx) => {
                    const globalIdx = (page - 1) * PAGE_SIZE + idx + 1
                    const isSelected = selectedIds.has(row.deposit_doc_no)
                    const isActive = activeRow?.deposit_doc_no === row.deposit_doc_no

                    return (
                      <TableRow
                        key={row.deposit_doc_no}
                        onClick={() => setActiveRow(row)}
                        onDoubleClick={() => handleOpenEditModal(row.deposit_doc_no, row.status)}
                        className={cn(
                          "cursor-pointer transition-colors text-xs border-b border-slate-100 dark:border-slate-800/60 select-none",
                          isActive
                            ? "bg-blue-50/80 dark:bg-blue-950/40"
                            : isSelected
                            ? "bg-slate-50/90 dark:bg-slate-800/40"
                            : "hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                        )}
                        title="ดับเบิลคลิกเพื่อดูและแก้ไข (F2 / Enter)"
                      >
                        <TableCell
                          className="text-center"
                          onClick={(e) => handleToggleSelectRow(row.deposit_doc_no, e)}
                        >
                          <input
                            type="checkbox"
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                            checked={isSelected}
                            onChange={() => {}}
                          />
                        </TableCell>

                        {/* Row Index */}
                        <TableCell className="text-center font-mono text-[11px] text-slate-500">
                          {globalIdx}
                        </TableCell>

                        {/* Column #2: สถานะ (ปกติ / ยกเลิก) */}
                        <TableCell className="text-center">
                          {row.status === "C" ? (
                            <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ยกเลิก
                            </span>
                          ) : (
                            <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ปกติ
                            </span>
                          )}
                        </TableCell>

                        {/* Doc No */}
                        <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                          {row.deposit_doc_no}
                        </TableCell>

                        {/* Date */}
                        <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300">
                          {row.deposit_date_formatted || "-"}
                        </TableCell>

                        {/* Customer Code */}
                        <TableCell className="font-mono text-slate-700 dark:text-slate-300 font-semibold">
                          {row.customer_code}
                        </TableCell>

                        {/* Customer Name */}
                        <TableCell className="font-medium text-slate-900 dark:text-white max-w-[180px] truncate">
                          {row.customer_name}
                        </TableCell>

                        {/* Payment Type */}
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] font-semibold border",
                              row.payment_type === "C"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : row.payment_type === "T"
                                ? "bg-blue-50 text-blue-700 border-blue-200"
                                : "bg-purple-50 text-purple-700 border-purple-200"
                            )}
                          >
                            {row.payment_type_name}
                          </Badge>
                        </TableCell>

                        {/* Bank */}
                        <TableCell className="font-mono text-slate-700 dark:text-slate-300 truncate max-w-[120px]">
                          {row.bank_name || row.bank_code || "-"}
                        </TableCell>

                        {/* Cheque No */}
                        <TableCell className="font-mono text-slate-700 dark:text-slate-300 truncate max-w-[120px]">
                          {row.cheque_no || "-"}
                        </TableCell>

                        {/* Due Date */}
                        <TableCell className="text-center font-mono text-slate-600">
                          {row.due_date_formatted || "-"}
                        </TableCell>

                        {/* Amount */}
                        <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(row.deposit_amount)}
                        </TableCell>

                        {/* Narration */}
                        <TableCell className="text-slate-600 dark:text-slate-300 max-w-[220px] truncate">
                          {row.narration || "-"}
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

      {/* Master-Detail Create / Edit Modal (SCRN01 - SCRN04) */}
      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto p-0 rounded-2xl border-slate-200 shadow-2xl [&>button]:hidden">
          <DialogHeader className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 sticky top-0 z-10 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-600 text-white rounded-lg">
                  <Coins className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <DialogTitle className="text-base font-bold text-slate-900 dark:text-white">
                      {isEditing
                        ? `แก้ไขใบรับเงินแทนล่วงหน้า เลขที่ ${modalForm.doc_no}`
                        : "บันทึกใบรับเงินแทนล่วงหน้า / เงินมัดจำ"}
                    </DialogTitle>
                    {isReadOnlyModal && (
                      <Badge className="bg-red-100 text-red-700 border-red-300 dark:bg-red-950/60 dark:text-red-400 font-bold">
                        ยกเลิกแล้ว / แก้ไขไม่ได้
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    บันทึกและตรวจสอบใบรับเงินแทนล่วงหน้า / เงินมัดจำ
                  </p>
                </div>
              </div>

              {isEditing && (
                <Badge
                  variant="outline"
                  className="font-mono text-xs bg-red-50 text-red-700 border-red-200 font-bold"
                >
                  เลขที่ {modalForm.doc_no}
                </Badge>
              )}
            </div>
          </DialogHeader>

          <div className="p-6 space-y-5">
            {/* Section 1: Customer & Booking Order */}
            <div className="p-4 bg-slate-50/80 border border-slate-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <User className="w-4 h-4 text-blue-600" />
                  <span>ข้อมูลลูกค้าและการอ้างอิงใบขอซื้อ</span>
                </h3>
                {!isReadOnlyModal && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setOpenBookingLookup(true)
                      fetchBookingOrders()
                    }}
                    className="h-7.5 px-2.5 text-xs text-blue-700 border-blue-200 hover:bg-blue-50 gap-1 rounded-lg"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>ค้นหาจากใบขอซื้อรถยนต์ (F4)</span>
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                {/* เลขที่ใบรับเงิน (แสดงเฉพาะโหมดแก้ไข ด้วยสีแดงเข้มตัวหนา) */}
                {isEditing && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-700">
                      เลขที่ใบรับเงิน
                    </label>
                    <Input
                      value={String(modalForm.doc_no)}
                      disabled
                      className="h-8.5 text-xs font-mono text-red-700 font-bold bg-slate-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                )}

                {/* Date */}
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-700">
                    วันที่รับเงิน
                  </label>
                  <AS400DatePicker
                    value={modalForm.deposit_date}
                    disabled={isReadOnlyModal}
                    onChange={(val) => setModalForm((p) => ({ ...p, deposit_date: val }))}
                    className="w-full h-8.5 text-xs bg-white text-slate-900"
                  />
                </div>

                {/* Customer Code */}
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-700">
                    รหัสลูกค้า
                  </label>
                  <Input
                    value={modalForm.customer_code}
                    onChange={(e) => setModalForm((p) => ({ ...p, customer_code: e.target.value }))}
                    disabled={isEditing}
                    maxLength={7}
                    className={cn(
                      "h-8.5 text-xs font-mono bg-white [&:disabled]:[-webkit-text-fill-color:currentColor]",
                      isReadOnlyModal
                        ? "text-slate-900 font-medium bg-slate-100"
                        : isEditing && "text-red-700 font-bold bg-slate-100"
                    )}
                  />
                </div>

                {/* Customer Name */}
                <div className={cn("space-y-1", isEditing ? "sm:col-span-1" : "sm:col-span-2")}>
                  <label className="text-[11px] font-semibold text-slate-700">
                    ชื่อลูกค้า
                  </label>
                  <Input
                    value={modalForm.customer_name}
                    disabled={isReadOnlyModal}
                    onChange={(e) => setModalForm((p) => ({ ...p, customer_name: e.target.value }))}
                    className="h-8.5 text-xs bg-white text-slate-900 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                {/* Booking Order Ref */}
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-700">
                    ใบขอซื้ออ้างอิง
                  </label>
                  <Input
                    value={modalForm.booking_order_no}
                    disabled={isReadOnlyModal}
                    onChange={(e) => setModalForm((p) => ({ ...p, booking_order_no: e.target.value }))}
                    className="h-8.5 text-xs font-mono bg-white text-slate-900 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                {/* Chassis No */}
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[11px] font-semibold text-slate-700">
                    เลขตัวถัง/คัสซี
                  </label>
                  <Input
                    value={modalForm.chassis_no}
                    disabled={isReadOnlyModal}
                    onChange={(e) => setModalForm((p) => ({ ...p, chassis_no: e.target.value }))}
                    className="h-8.5 text-xs font-mono bg-white text-slate-900 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                {/* Model */}
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-700">
                    รุ่นรถยนต์
                  </label>
                  <Input
                    value={modalForm.model_name}
                    disabled={isReadOnlyModal}
                    onChange={(e) => setModalForm((p) => ({ ...p, model_name: e.target.value }))}
                    className="h-8.5 text-xs bg-white text-slate-900 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Payment Method (SCRN04) */}
            <div className="p-4 bg-blue-50/40 border border-blue-100 rounded-xl space-y-3">
              <h3 className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-blue-600" />
                <span>วิธีการชำระเงิน</span>
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Payment Type Radios */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    ประเภทการชำระ
                  </label>
                  <div className="flex items-center gap-3 pt-1">
                    {[
                      { id: "C", label: "เงินสด" },
                      { id: "T", label: "โอนเงิน" },
                      { id: "Q", label: "เช็ค" },
                    ].map((pt) => (
                      <label key={pt.id} className="flex items-center gap-1.5 cursor-pointer text-xs font-medium text-slate-800">
                        <input
                          type="radio"
                          name="paymentType"
                          disabled={isReadOnlyModal}
                          checked={modalForm.payment_type === pt.id}
                          onChange={() => setModalForm((p) => ({ ...p, payment_type: pt.id }))}
                          className="text-blue-600 focus:ring-blue-500"
                        />
                        <span>{pt.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Bank Dropdown */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    ธนาคาร
                  </label>
                  <select
                    value={modalForm.bank_code}
                    disabled={isReadOnlyModal}
                    onChange={(e) => setModalForm((p) => ({ ...p, bank_code: e.target.value }))}
                    className="w-full h-8.5 text-xs border border-slate-200 rounded-lg px-2 bg-white text-slate-900"
                  >
                    <option value="">-- ไม่ระบุธนาคาร (เงินสด) --</option>
                    {banks.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Cheque / Ref No */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    เลขที่เช็ค / เลขที่อ้างอิงโอน
                  </label>
                  <Input
                    value={modalForm.cheque_no}
                    disabled={isReadOnlyModal}
                    onChange={(e) => setModalForm((p) => ({ ...p, cheque_no: e.target.value }))}
                    maxLength={20}
                    className="h-8.5 text-xs font-mono bg-white text-slate-900 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Line Items (BIKAM5 Subfile) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-emerald-600" />
                  <span>รายการรับเงินแทนล่วงหน้า</span>
                </h3>
                {!isReadOnlyModal && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleAddItem()}
                    className="h-7.5 px-2.5 text-xs text-emerald-700 border-emerald-200 hover:bg-emerald-50 gap-1 rounded-lg"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>เพิ่มรายการ</span>
                  </Button>
                )}
              </div>

              {/* Quick Preset Chips */}
              {!isReadOnlyModal && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-400">รายการด่วน:</span>
                  {COMMON_DEPOSIT_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => handleAddItem(chip)}
                      className="px-2 py-0.5 text-[11px] bg-slate-100 hover:bg-emerald-100 text-slate-600 hover:text-emerald-800 rounded-md transition-colors"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>
              )}

              {/* Table of items */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100/80 text-slate-700 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 text-center w-12">ลำดับ</th>
                      <th className="py-2 px-3 text-left">รายการรับเงิน</th>
                      <th className="py-2 px-3 text-right w-36">จำนวนเงิน (บาท)</th>
                      <th className="py-2 px-2 text-center w-12"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {modalItems.map((it, idx) => (
                      <tr
                        key={idx}
                        className={cn(
                          isReadOnlyModal
                            ? "text-red-700 font-bold bg-red-50/20 hover:bg-red-50/30"
                            : "hover:bg-slate-50/50"
                        )}
                      >
                        <td
                          className={cn(
                            "py-2 px-3 text-center font-mono",
                            isReadOnlyModal ? "text-red-700 font-bold" : "text-slate-500"
                          )}
                        >
                          {idx + 1}
                        </td>
                        <td className="py-1 px-3">
                          <Input
                            value={it.item_name}
                            disabled={isReadOnlyModal}
                            onChange={(e) => {
                              const val = e.target.value
                              setModalItems((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, item_name: val } : item))
                              )
                            }}
                            className={cn(
                              "h-8 text-xs bg-white",
                              isReadOnlyModal &&
                                "text-red-700 font-bold bg-red-50/20 border-red-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            )}
                          />
                        </td>
                        <td className="py-1 px-3 text-right">
                          <Input
                            type="number"
                            value={it.amount}
                            disabled={isReadOnlyModal}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0
                              setModalItems((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, amount: val } : item))
                              )
                            }}
                            onFocus={(e) => e.target.select()}
                            className={cn(
                              "h-8 text-xs font-mono text-right bg-white",
                              isReadOnlyModal &&
                                "text-red-700 font-bold bg-red-50/20 border-red-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            )}
                          />
                        </td>
                        <td className="py-1 px-2 text-center">
                          {!isReadOnlyModal && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleRemoveItem(idx)}
                              className="w-7 h-7 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Total & Thai Words Box */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <div>
                  <span className="text-[11px] text-slate-500">จำนวนเงินตัวอักษร:</span>
                  <p className="text-xs font-semibold text-slate-800 italic mt-0.5">
                    ( {thaiBahtText(calculatedModalTotal)} )
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-slate-500">ยอดรวมทั้งสิ้น:</span>
                  <p className="text-lg font-bold font-mono text-emerald-700">
                    {formatCurrency(calculatedModalTotal)} บาท
                  </p>
                </div>
              </div>

              {/* Remarks Narration */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-700">
                  หมายเหตุ / วัตถุประสงค์การรับเงิน
                </label>
                <Input
                  value={modalForm.narration}
                  disabled={isReadOnlyModal}
                  onChange={(e) => setModalForm((p) => ({ ...p, narration: e.target.value }))}
                  maxLength={50}
                  className="h-8.5 text-xs bg-white text-slate-900 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="px-6 py-3.5 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-200 flex items-center justify-between sticky bottom-0">
            <div className="flex items-center gap-2">
              {isEditing && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenPrintModal(modalForm.doc_no)}
                  className="h-8.5 text-xs gap-1.5 text-slate-700"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์ใบเสร็จ (F8)</span>
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {isEditing && !isReadOnlyModal && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCancelTargetNo(modalForm.doc_no)
                    setOpenCancelConfirm(true)
                  }}
                  disabled={isSubmitting}
                  className="h-8.5 text-xs border-red-200 text-red-700 hover:bg-red-50 gap-1.5"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>ยกเลิกใบรับเงิน (F4)</span>
                </Button>
              )}

              {!isReadOnlyModal && (
                <Button
                  size="sm"
                  onClick={handleSubmitDeposit}
                  disabled={isSubmitting}
                  className="h-8.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 font-semibold px-4"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isEditing ? "บันทึกการแก้ไข (F6)" : "บันทึกใบรับเงิน (F6)"}</span>
                </Button>
              )}

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setOpenModal(false)}
                className="h-8.5 text-xs text-slate-500"
              >
                ปิด
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Booking Order Lookup Modal */}
      <Dialog open={openBookingLookup} onOpenChange={setOpenBookingLookup}>
        <DialogContent className="max-w-2xl p-6 rounded-2xl border-slate-200 shadow-2xl [&>button]:hidden">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              เลือกใบขอซื้อรถยนต์
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Input
                value={bookingSearch}
                onChange={(e) => setBookingSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && fetchBookingOrders()}
                className="h-9 text-xs"
              />
              <Button
                size="sm"
                onClick={fetchBookingOrders}
                disabled={loadingBookings}
                className="h-9 px-3 text-xs bg-blue-600 text-white"
              >
                <Search className="w-3.5 h-3.5" />
              </Button>
            </div>

            <div className="border border-slate-200 rounded-xl max-h-72 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 text-slate-700 border-b sticky top-0">
                  <tr>
                    <th className="py-2 px-3 text-left">เลขที่ใบจอง</th>
                    <th className="py-2 px-3 text-left">รหัสลูกค้า</th>
                    <th className="py-2 px-3 text-left">ชื่อลูกค้า</th>
                    <th className="py-2 px-3 text-left">เลขคัสซี</th>
                    <th className="py-2 px-3 text-center">เลือก</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingBookings ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        กำลังค้นหา...
                      </td>
                    </tr>
                  ) : bookingOrders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        ไม่พบข้อมูลใบขอซื้อ
                      </td>
                    </tr>
                  ) : (
                    bookingOrders.map((ord) => (
                      <tr key={ord.order_no} className="hover:bg-slate-50 cursor-pointer" onClick={() => handleSelectBookingOrder(ord)}>
                        <td className="py-2 px-3 font-mono font-bold text-blue-700">{ord.order_no}</td>
                        <td className="py-2 px-3 font-mono">{ord.customer_code}</td>
                        <td className="py-2 px-3 font-medium text-slate-900">{ord.customer_name}</td>
                        <td className="py-2 px-3 font-mono text-slate-600">{ord.chassis_no || "-"}</td>
                        <td className="py-2 px-3 text-center">
                          <Button size="sm" variant="ghost" className="h-6 px-2 text-xs text-blue-600">
                            เลือก
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Cancel Confirmation Dialog */}
      <Dialog open={openCancelConfirm} onOpenChange={setOpenCancelConfirm}>
        <DialogContent className="max-w-md p-6 rounded-2xl border-slate-200 shadow-2xl [&>button]:hidden">
          <DialogHeader>
            <div className="flex items-center gap-2.5 text-red-600">
              <AlertTriangle className="w-5 h-5" />
              <DialogTitle className="text-base font-bold text-slate-900">
                ยืนยันการยกเลิกใบรับเงิน
              </DialogTitle>
            </div>
          </DialogHeader>

          <p className="text-xs text-slate-600 py-2">
            คุณต้องการยกเลิกใบรับเงินเลขที่{" "}
            <strong className="text-slate-900 font-mono text-sm">{cancelTargetNo}</strong>{" "}
            ใช่หรือไม่? ระบบจะเปลี่ยนสถานะเป็นยกเลิกทันที
          </p>

          <DialogFooter className="gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setOpenCancelConfirm(false)}
              className="h-8.5 text-xs"
            >
              กลับ
            </Button>
            <Button
              size="sm"
              onClick={handleCancelDeposit}
              disabled={isSubmitting}
              className="h-8.5 text-xs bg-red-600 hover:bg-red-700 text-white font-semibold gap-1.5"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>ยืนยันยกเลิกใบรับเงิน</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Print Voucher Modal & Isolated Print Preview */}
      <Dialog open={openPrintModal} onOpenChange={setOpenPrintModal}>
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto p-0 rounded-2xl border-slate-200 shadow-2xl [&>button]:hidden">
          <DialogHeader className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between sticky top-0 z-10">
            <div className="flex items-center gap-2">
              <Printer className="w-5 h-5 text-blue-600" />
              <DialogTitle className="text-base font-bold text-slate-900">
                พิมพ์ใบรับเงินแทนล่วงหน้า / ใบเสร็จเงินมัดจำ
              </DialogTitle>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={handleTriggerIsolatedPrint}
                className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>สั่งพิมพ์</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setOpenPrintModal(false)}
                className="h-8 text-xs text-slate-500"
              >
                ปิด
              </Button>
            </div>
          </DialogHeader>

          {loadingPrint || !printDetail ? (
            <div className="p-12 text-center flex flex-col items-center justify-center gap-2">
              <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
              <span className="text-xs text-slate-500">กำลังเตรียมหน้าพิมพ์เอกสาร...</span>
            </div>
          ) : (
            <div className="p-8 bg-slate-100/60">
              <div
                id="deposit-print-sheet"
                className="bg-white p-8 rounded-lg shadow-sm border border-slate-200 max-w-2xl mx-auto space-y-5 text-slate-900 font-sans"
              >
                {/* Header */}
                <div className="text-center space-y-1 border-b border-slate-300 pb-4">
                  <h2 className="text-lg font-bold">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                  <p className="text-xs text-slate-600">
                    สำนักงานใหญ่: 88 ถนนสุขุมวิท ต.เนินพระ อ.เมือง จ.ระยอง 21000
                  </p>
                  <h3 className="text-base font-bold text-emerald-900 pt-1">
                    ใบรับเงินแทนล่วงหน้า / ใบสำคัญรับเงินมัดจำ
                  </h3>
                  <div className="flex justify-between text-xs text-slate-600 pt-1 font-mono">
                    <span>เลขที่ใบรับเงิน: <strong>{printDetail.deposit_doc_no}</strong></span>
                    <span>วันที่รับเงิน: {printDetail.deposit_date_formatted}</span>
                  </div>
                </div>

                {/* Details */}
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1">
                    <p><strong>ชื่อลูกค้า:</strong> {printDetail.customer_name} ({printDetail.customer_code})</p>
                    <p><strong>ที่อยู่:</strong> {printDetail.customer_address1 || "-"}</p>
                    <p><strong>วิธีชำระเงิน:</strong> {printDetail.payment_type_name}</p>
                    {printDetail.bank_name && (
                      <p><strong>ธนาคาร:</strong> {printDetail.bank_name}</p>
                    )}
                    {printDetail.cheque_no && (
                      <p><strong>เลขที่เช็ค/อ้างอิง:</strong> {printDetail.cheque_no}</p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <p><strong>ใบขอซื้ออ้างอิง:</strong> {printDetail.booking_order_no ? `เลขที่ ${printDetail.booking_order_no}` : "-"}</p>
                    <p><strong>เลขตัวถัง/คัสซี:</strong> <span className="font-mono">{printDetail.chassis_no || "-"}</span></p>
                    <p><strong>รุ่นรถ/สี:</strong> {printDetail.model_name || "-"} / {printDetail.color_name || "-"}</p>
                    <p><strong>วัตถุประสงค์:</strong> {printDetail.narration || "-"}</p>
                  </div>
                </div>

                {/* Items Table */}
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-300 p-1.5 text-center w-12">ลำดับ</th>
                      <th className="border border-slate-300 p-1.5 text-left">รายการรับเงินแทนล่วงหน้า</th>
                      <th className="border border-slate-300 p-1.5 text-right w-36">จำนวนเงิน (บาท)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printDetail.items.map((it, idx) => (
                      <tr key={idx}>
                        <td className="border border-slate-300 p-1.5 text-center font-mono">{idx + 1}</td>
                        <td className="border border-slate-300 p-1.5">{it.item_name}</td>
                        <td className="border border-slate-300 p-1.5 text-right font-mono font-bold">
                          {formatCurrency(it.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={2} className="border border-slate-300 p-2 text-xs italic">
                        ( {thaiBahtText(printDetail.deposit_amount)} )
                      </td>
                      <td className="border border-slate-300 p-2 text-right font-mono font-bold text-sm">
                        {formatCurrency(printDetail.deposit_amount)}
                      </td>
                    </tr>
                  </tfoot>
                </table>

                {/* Signature block */}
                <div className="grid grid-cols-2 gap-10 pt-8 text-center text-xs">
                  <div className="space-y-10">
                    <p className="border-b border-dotted border-slate-400 pb-8"></p>
                    <p>ผู้จ่ายเงิน / ลูกค้า</p>
                    <p className="text-[10px] text-slate-500">วันที่ ...../...../.....</p>
                  </div>
                  <div className="space-y-10">
                    <p className="border-b border-dotted border-slate-400 pb-8"></p>
                    <p><strong>ผู้รับเงิน / พนักงานการเงิน</strong></p>
                    <p className="text-[10px] text-slate-500">วันที่ ...../...../.....</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Sticky Bottom Footer (APM110 Standard) */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 shadow-lg">
        <div className="max-w-[1700px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Left Metrics & Hint */}
          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            <span className="text-slate-500 dark:text-slate-400">
              (ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล)
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span>
              รวมทั้งสิ้น <strong className="text-slate-900 dark:text-white font-mono">{filteredItems.length}</strong> รายการ
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span>
              ยอดเงินรวม{" "}
              <strong className="text-emerald-700 dark:text-emerald-400 font-mono text-sm font-bold">
                {formatCurrency(totalAmount)}
              </strong>{" "}
              บาท
            </span>
            {selectedIds.size > 0 && (
              <>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <span className="text-blue-700 dark:text-blue-400 font-medium">
                  เลือก {selectedIds.size} รายการ
                </span>
              </>
            )}
          </div>

          {/* Center Pagination */}
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="text-slate-500 dark:text-slate-400 text-[11px]">
              แสดงหน้าละ 10 แถว
            </span>
            <span>
              หน้า <strong className="text-slate-900 dark:text-white">{page}</strong> จาก{" "}
              <strong className="text-slate-900 dark:text-white">{totalPages}</strong>
            </span>
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7 rounded-lg"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7 rounded-lg"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>

          {/* Right Action Buttons in APM110 Standard Order */}
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const target = activeRow || (paginatedItems.length > 0 ? paginatedItems[0] : null)
                if (target) handleOpenPrintModal(target.deposit_doc_no)
                else showToast("กรุณาเลือกรายการที่ต้องการดูรายละเอียด/สั่งพิมพ์", "error")
              }}
              className="h-8.5 px-3 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 rounded-xl gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>ดูรายละเอียด/สั่งพิมพ์</span>
            </Button>

            <Button
              size="sm"
              onClick={handleOpenCreateModal}
              className="h-8.5 px-3.5 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl shadow-xs gap-1.5"
            >
              <span>+ เพิ่มใบรับเงินล่วงหน้า (F1)</span>
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={() => router.push("/car-sales")}
              className="h-8.5 px-3 text-xs text-slate-700 dark:text-slate-200 hover:bg-red-50 hover:text-red-700 rounded-xl gap-1.5"
            >
              <span>← ออก (F3)</span>
            </Button>
          </div>
        </div>
      </footer>
    </div>
  )
}
