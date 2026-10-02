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
  ChevronLeft,
  ChevronRight,
  Plus,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileText,
  Building2,
  Car,
  User,
  Hash,
  X,
  Eye,
  Edit3,
  CreditCard,
  Calendar,
  Check,
  ArrowRight,
  Receipt,
  Banknote,
} from "lucide-react"
import { formatCurrency, cn, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

interface OtherReceiptItem {
  doc_no: number
  receipt_date: string
  receipt_date_raw: number
  company_code: string
  branch_code: string
  customer_code: string
  customer_name: string
  booking_order_no?: number | null
  order_year_code?: string
  chassis_no?: string
  model_code?: string
  model_name?: string
  amount: number
  payment_type: string
  payment_type_name: string
  bank_code?: string
  bank_name?: string
  cheque_no?: string
  cheque_date?: string
  clearing_type?: string
  clearing_type_name?: string
  customer_category?: string
  narration?: string
  status: string
  status_name: string
}

interface OtherReceiptDetail extends OtherReceiptItem {
  customer_address1?: string
  customer_address2?: string
  engine_no?: string
  color_name?: string
}

interface BankLookup {
  code: string
  name: string
}

interface BookingOrderLookup {
  order_no: number
  order_date: number
  order_date_formatted?: string
  customer_code: string
  customer_name: string
  model_code: string
  model_name: string
  chassis_no: string
  engine_no?: string
  color_code?: string
  color_name?: string
}

const COMMON_REMARKS = [
  "รับเงินดาวน์",
  "รับเงินค่าทะเบียน",
  "รับเงินมัดจำ",
  "รับเงินค่าอุปกรณ์ตกแต่ง",
  "รับเงินค่าเบี้ยประกันภัย",
  "รับเงินค่าส่วนต่าง",
]

export default function CRM280CPage() {
  const router = useRouter()

  // Master List State
  const [receipts, setReceipts] = useState<OtherReceiptItem[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [activeCount, setActiveCount] = useState(0)
  const [cancelledCount, setCancelledCount] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [limit, setLimit] = useState(50)

  // Filters
  const [searchTerm, setSearchTerm] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [paymentTypeFilter, setPaymentTypeFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")

  // Row Selection
  const [selectedDocNo, setSelectedDocNo] = useState<number | null>(null)
  const selectedReceipt = useMemo(
    () => receipts.find((r) => r.doc_no === selectedDocNo) || null,
    [receipts, selectedDocNo]
  )

  // Lookups
  const [banks, setBanks] = useState<BankLookup[]>([])

  // Create / Edit Modal State
  const [isFormModalOpen, setIsFormModalOpen] = useState(false)
  const [formMode, setFormMode] = useState<"create" | "edit">("create")
  const [formData, setFormData] = useState<{
    doc_no?: number
    company_code: string
    branch_code: string
    receipt_date: string
    order_year: number
    order_no?: number | null
    customer_category: string
    customer_type: string
    customer_code: string
    customer_name: string
    customer_address: string
    chassis_no: string
    model_name: string
    payment_type: string
    amount: number
    clearing_type: string
    bank_code: string
    cheque_no: string
    cheque_date: string
    narration: string
  }>({
    company_code: "99",
    branch_code: "00",
    receipt_date: "",
    order_year: 26,
    order_no: null,
    customer_category: "1",
    customer_type: "1",
    customer_code: "",
    customer_name: "",
    customer_address: "",
    chassis_no: "",
    model_name: "",
    payment_type: "1",
    amount: 0,
    clearing_type: "L",
    bank_code: "",
    cheque_no: "",
    cheque_date: "",
    narration: "",
  })
  const [formSubmitting, setFormSubmitting] = useState(false)
  const [formError, setFormError] = useState("")

  // F4 Booking Order Lookup Modal
  const [isOrderLookupOpen, setIsOrderLookupOpen] = useState(false)
  const [orderSearchTerm, setOrderSearchTerm] = useState("")
  const [orderList, setOrderList] = useState<BookingOrderLookup[]>([])
  const [orderLoading, setOrderLoading] = useState(false)

  // Cancel Confirmation Dialog (AS/400 SCRN03 F4)
  const [isCancelDialogOpen, setIsCancelDialogOpen] = useState(false)
  const [cancelTargetDocNo, setCancelTargetDocNo] = useState<number | null>(null)
  const [cancelSubmitting, setCancelSubmitting] = useState(false)

  // Print Preview Modal (CRM281PT)
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)
  const [printDetail, setPrintDetail] = useState<OtherReceiptDetail | null>(null)
  const [printLoading, setPrintLoading] = useState(false)

  // Search Debounce
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm)
      setPage(1)
    }, 350)
    return () => clearTimeout(handler)
  }, [searchTerm])

  // Load Banks Lookup once
  useEffect(() => {
    fetch("/api/v1/car/lookups/banks")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setBanks(data))
      .catch((err) => console.error("Error fetching banks:", err))
  }, [])

  // Fetch Receipts Data
  const fetchReceipts = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (debouncedSearch) params.append("search", debouncedSearch)
      if (paymentTypeFilter !== "ALL") params.append("payment_type", paymentTypeFilter)
      if (statusFilter !== "ALL") params.append("status", statusFilter)
      if (fromDate) params.append("from_date", fromDate)
      if (toDate) params.append("to_date", toDate)
      params.append("page", page.toString())
      params.append("limit", limit.toString())

      const res = await fetch(`/api/v1/car/other-receipts?${params.toString()}`)
      if (!res.ok) throw new Error("Failed to fetch other receipts")
      const data = await res.json()

      setReceipts(data.items || [])
      setTotalCount(data.total_count || 0)
      setActiveCount(data.active_count || 0)
      setCancelledCount(data.cancelled_count || 0)
      setTotalAmount(data.total_amount || 0)
      setTotalPages(data.total_pages || 1)

      // Auto-select first row if none selected
      if (data.items && data.items.length > 0 && !selectedDocNo) {
        setSelectedDocNo(data.items[0].doc_no)
      }
    } catch (err) {
      console.error("Error fetching receipts:", err)
    } finally {
      setLoading(false)
    }
  }, [debouncedSearch, paymentTypeFilter, statusFilter, fromDate, toDate, page, limit, selectedDocNo])

  useEffect(() => {
    fetchReceipts()
  }, [fetchReceipts])

  // Handle Form Open (Create)
  const handleOpenCreateModal = async () => {
    setFormMode("create")
    setFormError("")
    const today = new Date()
    const dd = String(today.getDate()).padStart(2, "0")
    const mm = String(today.getMonth() + 1).padStart(2, "0")
    const yy = String(today.getFullYear()).slice(-2)
    const formattedToday = `${dd}/${mm}/${yy}`

    // Fetch next doc number
    let nextNo = 0
    try {
      const res = await fetch(`/api/v1/car/other-receipts/next-no?receipt_date=${formattedToday}`)
      if (res.ok) {
        const d = await res.json()
        nextNo = d.next_doc_no
      }
    } catch (e) {
      console.error("Failed to get next doc no:", e)
    }

    setFormData({
      doc_no: nextNo,
      company_code: "99",
      branch_code: "00",
      receipt_date: formattedToday,
      order_year: parseInt(yy, 10),
      order_no: null,
      customer_category: "1",
      customer_type: "1",
      customer_code: "",
      customer_name: "",
      customer_address: "",
      chassis_no: "",
      model_name: "",
      payment_type: "1",
      amount: 0,
      clearing_type: "L",
      bank_code: "",
      cheque_no: "",
      cheque_date: formattedToday,
      narration: "",
    })
    setIsFormModalOpen(true)
  }

  // Handle Form Open (Edit / View)
  const handleOpenEditModal = async (item: OtherReceiptItem) => {
    setFormMode("edit")
    setFormError("")
    setSelectedDocNo(item.doc_no)

    try {
      const res = await fetch(`/api/v1/car/other-receipts/${item.doc_no}`)
      if (!res.ok) throw new Error("Failed to fetch voucher detail")
      const detail: OtherReceiptDetail = await res.json()

      const cType = detail.customer_code?.startsWith("2") ? "2" : "1"
      setFormData({
        doc_no: detail.doc_no,
        company_code: detail.company_code || "99",
        branch_code: detail.branch_code || "00",
        receipt_date: detail.receipt_date || "",
        order_year: 26,
        order_no: detail.booking_order_no || null,
        customer_category: detail.customer_category || "1",
        customer_type: cType,
        customer_code: detail.customer_code || "",
        customer_name: detail.customer_name || "",
        customer_address: detail.customer_address1 || "",
        chassis_no: detail.chassis_no || "",
        model_name: detail.model_name || "",
        payment_type: detail.payment_type || "1",
        amount: detail.amount || 0,
        clearing_type: detail.clearing_type || "L",
        bank_code: detail.bank_code || "",
        cheque_no: detail.cheque_no || "",
        cheque_date: detail.cheque_date || "",
        narration: detail.narration || "",
      })
      setIsFormModalOpen(true)
    } catch (err) {
      console.error("Error opening edit modal:", err)
      alert("ไม่สามารถโหลดรายละเอียดเอกสารได้")
    }
  }

  // Driver Key: Auto lookup Booking Order when typed
  const handleLookupBookingOrder = async (orderNo: number) => {
    if (!orderNo || orderNo <= 0) return
    try {
      const res = await fetch(`/api/v1/car/orders/${orderNo}`)
      if (res.ok) {
        const orderData = await res.json()
        const cCode = orderData.customer_code || ""
        const cType = cCode.startsWith("2") ? "2" : "1"
        setFormData((prev) => ({
          ...prev,
          order_no: orderNo,
          customer_code: cCode,
          customer_name: orderData.customer_name || prev.customer_name,
          customer_type: cType,
          chassis_no: orderData.chassis_no || "",
          model_name: orderData.model_name || "",
          narration: prev.narration || `รับเงินตามใบจอง ${orderNo}`,
        }))
      }
    } catch (e) {
      console.warn("Order not found or error:", e)
    }
  }

  // Open F4 Order Lookup Modal
  const handleOpenOrderLookup = () => {
    setIsOrderLookupOpen(true)
    fetchOrdersForLookup("")
  }

  const fetchOrdersForLookup = async (q: string) => {
    setOrderLoading(true)
    try {
      const res = await fetch(`/api/v1/car/orders?limit=30${q ? `&search=${encodeURIComponent(q)}` : ""}`)
      if (res.ok) {
        const data = await res.json()
        setOrderList(data.items || [])
      }
    } catch (e) {
      console.error("Failed to load orders for lookup:", e)
    } finally {
      setOrderLoading(false)
    }
  }

  const handleSelectOrderFromLookup = (order: BookingOrderLookup) => {
    const cCode = order.customer_code || ""
    const cType = cCode.startsWith("2") ? "2" : "1"
    setFormData((prev) => ({
      ...prev,
      order_no: order.order_no,
      customer_code: cCode,
      customer_name: order.customer_name || prev.customer_name,
      customer_type: cType,
      chassis_no: order.chassis_no || "",
      model_name: order.model_name || "",
      narration: prev.narration || `รับเงินตามใบจอง ${order.order_no}`,
    }))
    setIsOrderLookupOpen(false)
  }

  // Handle Form Submit
  const handleSaveReceipt = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError("")

    if (!formData.receipt_date) {
      setFormError("กรุณาระบุวันที่รับเงิน")
      return
    }
    if (formData.amount <= 0) {
      setFormError("กรุณาระบุจำนวนเงินที่มากกว่า 0.00 บาท")
      return
    }

    setFormSubmitting(true)
    try {
      const payload = {
        company_code: formData.company_code,
        branch_code: formData.branch_code,
        doc_no: formData.doc_no,
        receipt_date: formData.receipt_date,
        order_year: formData.order_year,
        order_no: formData.order_no,
        customer_category: formData.customer_category,
        customer_type: formData.customer_type,
        customer_code: formData.customer_code,
        customer_name: formData.customer_name,
        customer_address: formData.customer_address,
        payment_type: formData.payment_type,
        amount: formData.amount,
        clearing_type: formData.clearing_type,
        bank_code: formData.bank_code,
        cheque_no: formData.cheque_no,
        cheque_date: formData.cheque_date,
        narration: formData.narration,
        chassis_no: formData.chassis_no,
      }

      let res
      if (formMode === "create") {
        res = await fetch("/api/v1/car/other-receipts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      } else {
        res = await fetch(`/api/v1/car/other-receipts/${formData.doc_no}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || "เกิดข้อผิดพลาดในการบันทึกข้อมูล")
      }

      setIsFormModalOpen(false)
      fetchReceipts()
    } catch (err: any) {
      setFormError(err.message || "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setFormSubmitting(false)
    }
  }

  // Handle Cancel Receipt (AS/400 SCRN03 F4)
  const handleConfirmCancel = async () => {
    if (!cancelTargetDocNo) return
    setCancelSubmitting(true)
    try {
      const res = await fetch(`/api/v1/car/other-receipts/${cancelTargetDocNo}/cancel`, {
        method: "POST",
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "ไม่สามารถยกเลิกใบเสร็จได้")
      }
      setIsCancelDialogOpen(false)
      setCancelTargetDocNo(null)
      fetchReceipts()
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการยกเลิก")
    } finally {
      setCancelSubmitting(false)
    }
  }

  // Handle Print Preview
  const handleOpenPrintPreview = async (item: OtherReceiptItem) => {
    setPrintLoading(true)
    setIsPrintModalOpen(true)
    try {
      const res = await fetch(`/api/v1/car/other-receipts/${item.doc_no}`)
      if (!res.ok) throw new Error("Failed to fetch detail for printing")
      const detail: OtherReceiptDetail = await res.json()
      setPrintDetail(detail)
    } catch (e) {
      console.error("Print preview fetch failed:", e)
      alert("ไม่สามารถเปิดเอกสารสำหรับพิมพ์ได้")
      setIsPrintModalOpen(false)
    } finally {
      setPrintLoading(false)
    }
  }

  // Isolated Iframe Print Engine
  const handleTriggerIsolatedPrint = () => {
    const printContent = document.getElementById("crm280-print-voucher")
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
          <title>CRM280P_${printDetail?.doc_no || "Receipt"}</title>
          <link rel="preconnect" href="https://fonts.googleapis.com">
          <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
          <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@300;400;500;600;700&display=swap" rel="stylesheet">
          <style>
            @page {
              size: A4 portrait;
              margin: 10mm 15mm 10mm 15mm;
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
              border: 1px solid #94a3b8;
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

  // Keyboard Shortcuts (AS/400 Function Keys)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger shortcuts inside open modals
      if (isFormModalOpen || isOrderLookupOpen || isCancelDialogOpen || isPrintModalOpen) {
        if (e.key === "Escape") {
          setIsFormModalOpen(false)
          setIsOrderLookupOpen(false)
          setIsCancelDialogOpen(false)
          setIsPrintModalOpen(false)
        }
        return
      }

      if (e.key === "F6") {
        e.preventDefault()
        handleOpenCreateModal()
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedReceipt) handleOpenEditModal(selectedReceipt)
      } else if (e.key === "F8") {
        e.preventDefault()
        if (selectedReceipt) handleOpenPrintPreview(selectedReceipt)
      } else if (e.key === "F4") {
        e.preventDefault()
        if (selectedReceipt && selectedReceipt.status === "A") {
          setCancelTargetDocNo(selectedReceipt.doc_no)
          setIsCancelDialogOpen(true)
        }
      } else if (e.key === "Enter") {
        if (selectedReceipt) {
          e.preventDefault()
          handleOpenEditModal(selectedReceipt)
        }
      } else if (e.key === "ArrowDown") {
        e.preventDefault()
        setReceipts((prev) => {
          if (!prev.length) return prev
          const idx = prev.findIndex((r) => r.doc_no === selectedDocNo)
          const nextIdx = idx < prev.length - 1 ? idx + 1 : idx
          setSelectedDocNo(prev[nextIdx].doc_no)
          return prev
        })
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setReceipts((prev) => {
          if (!prev.length) return prev
          const idx = prev.findIndex((r) => r.doc_no === selectedDocNo)
          const prevIdx = idx > 0 ? idx - 1 : 0
          setSelectedDocNo(prev[prevIdx].doc_no)
          return prev
        })
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    isFormModalOpen,
    isOrderLookupOpen,
    isCancelDialogOpen,
    isPrintModalOpen,
    selectedReceipt,
    selectedDocNo,
  ])

  // Export to Excel
  const handleExportExcel = () => {
    if (!receipts.length) return
    exportReportToExcel({
      reportCode: "CRM280C",
      reportTitle: "บันทึก/แก้ไข รับเงินอื่นๆ (Customer Other Receipts)",
      params: {
        "วิธีชำระเงิน": paymentTypeFilter,
        "สถานะ": statusFilter,
        "ค้นหา": searchTerm || "ทั้งหมด",
      },
      headers: [
        "เลขที่ใบเสร็จ",
        "วันที่รับเงิน",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "เลขที่ใบจอง",
        "เลขคัสซี",
        "วิธีชำระ",
        "ธนาคาร",
        "เลขที่เช็ค/สลิป",
        "จำนวนเงิน (บาท)",
        "สถานะ",
        "หมายเหตุ",
      ],
      rows: receipts.map((r) => [
        r.doc_no,
        r.receipt_date,
        r.customer_code,
        r.customer_name,
        r.booking_order_no || "",
        r.chassis_no || "",
        r.payment_type_name,
        r.bank_name || r.bank_code || "",
        r.cheque_no || "",
        r.amount,
        r.status_name,
        r.narration || "",
      ]),
      summary: {
        "จำนวนรายการ": `${totalCount} รายการ`,
        "ยอดเงินรวม (บาท)": totalAmount,
      },
    })
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-slate-950 select-none overflow-hidden">
      {/* ─── Top Header & Filter Bar ────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shadow-xs shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2.5">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 bg-blue-100 dark:bg-blue-950/60 rounded-md border border-blue-200 dark:border-blue-900 text-blue-700 dark:text-blue-400">
              <Receipt className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                  CRM280C : บันทึก/แก้ไข รับเงินอื่นๆ
                </h1>
                <Badge variant="outline" className="text-[10px] h-4 px-1.5 bg-blue-50 text-blue-700 border-blue-200">
                  AS/400 BIKRT4
                </Badge>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Customer Other Receipts & Daily Collections Entry (ISZLIB/CARSRC — BIKRT4 DCD 176)
              </p>
            </div>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleExportExcel}
              className="h-8 text-xs text-slate-700 border-slate-300 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
              Excel
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={fetchReceipts}
              className="h-8 text-xs text-slate-700 border-slate-300 hover:bg-slate-50"
            >
              <RefreshCw className={cn("h-3.5 w-3.5 mr-1 text-slate-600", loading && "animate-spin")} />
              รีเฟรช
            </Button>
            <Button
              size="sm"
              onClick={handleOpenCreateModal}
              className="h-8 px-3 text-xs bg-blue-700 hover:bg-blue-800 text-white font-medium shadow-xs"
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              บันทึกรับเงินใหม่ (F6)
            </Button>
          </div>
        </div>

        {/* Filters Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2.5 items-center pt-1 text-xs">
          {/* Search Box */}
          <div className="relative md:col-span-2">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              type="text"
              placeholder="ค้นหา เลขที่ใบเสร็จ, รหัสลูกค้า, ชื่อ, เลขที่เช็ค, หมายเหตุ..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 pl-8 pr-3 text-xs bg-slate-50 dark:bg-slate-800/60 border-slate-200"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm("")}
                className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Payment Type Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium shrink-0">วิธีชำระ:</span>
            <select
              value={paymentTypeFilter}
              onChange={(e) => {
                setPaymentTypeFilter(e.target.value)
                setPage(1)
              }}
              className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 text-xs focus:ring-1 focus:ring-blue-500"
            >
              <option value="ALL">ทั้งหมดทุกวิธี</option>
              <option value="1">1 — เงินสด (Cash)</option>
              <option value="2">2 — โอนเงิน (Bank Transfer)</option>
              <option value="3">3 — เช็ค (Cheque)</option>
              <option value="4">4 — บัตรเครดิต (Credit Card)</option>
            </select>
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium shrink-0">สถานะ:</span>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 text-xs focus:ring-1 focus:ring-blue-500"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="A">ปกติ (Active)</option>
              <option value="C">ยกเลิก (Cancelled)</option>
            </select>
          </div>

          {/* Date Range Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium shrink-0">วันที่:</span>
            <div className="flex items-center gap-1 w-full">
              <AS400DatePicker
                value={fromDate}
                onChange={setFromDate}
                className="h-8 text-xs bg-slate-50 dark:bg-slate-800/60"
              />
              <span className="text-slate-400">-</span>
              <AS400DatePicker
                value={toDate}
                onChange={setToDate}
                className="h-8 text-xs bg-slate-50 dark:bg-slate-800/60"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ─── Main Content Table ─────────────────────────────────────────────── */}
      <div className="flex-1 overflow-auto p-3">
        <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10 shadow-xs">
              <TableRow className="border-b border-slate-200 dark:border-slate-700 hover:bg-transparent">
                <TableHead className="w-10 text-center font-semibold text-slate-700 text-xs">#</TableHead>
                <TableHead className="w-24 text-center font-semibold text-slate-700 text-xs">เลขที่ใบเสร็จ</TableHead>
                <TableHead className="w-24 text-center font-semibold text-slate-700 text-xs">วันที่รับเงิน</TableHead>
                <TableHead className="w-24 font-semibold text-slate-700 text-xs">รหัสลูกค้า</TableHead>
                <TableHead className="min-w-[160px] font-semibold text-slate-700 text-xs">ชื่อลูกค้า / ผู้ชำระเงิน</TableHead>
                <TableHead className="w-24 text-center font-semibold text-slate-700 text-xs">เลขที่ใบจอง</TableHead>
                <TableHead className="w-28 text-center font-semibold text-slate-700 text-xs">วิธีชำระ</TableHead>
                <TableHead className="w-28 font-semibold text-slate-700 text-xs">ธนาคาร</TableHead>
                <TableHead className="w-28 font-semibold text-slate-700 text-xs">เลขที่เช็ค/สลิป</TableHead>
                <TableHead className="w-32 text-right font-semibold text-slate-700 text-xs">จำนวนเงิน (บาท)</TableHead>
                <TableHead className="w-20 text-center font-semibold text-slate-700 text-xs">สถานะ</TableHead>
                <TableHead className="min-w-[160px] font-semibold text-slate-700 text-xs">หมายเหตุ</TableHead>
                <TableHead className="w-28 text-center font-semibold text-slate-700 text-xs">การจัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-32 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-blue-600" />
                    กำลังโหลดข้อมูลใบเสร็จรับเงินอื่นๆ...
                  </TableCell>
                </TableRow>
              ) : receipts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-32 text-center text-slate-400">
                    ไม่พบข้อมูลใบเสร็จรับเงินอื่นๆ ตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                receipts.map((row, idx) => {
                  const isSelected = selectedDocNo === row.doc_no
                  const isCancelled = row.status === "C"

                  return (
                    <TableRow
                      key={row.doc_no}
                      onClick={() => setSelectedDocNo(row.doc_no)}
                      onDoubleClick={() => handleOpenEditModal(row)}
                      className={cn(
                        "cursor-pointer text-xs transition-colors border-b border-slate-100 dark:border-slate-800",
                        isSelected
                          ? "bg-blue-50/90 dark:bg-blue-950/40 ring-1 ring-inset ring-blue-500 font-medium"
                          : isCancelled
                          ? "bg-red-50/40 dark:bg-red-950/20 text-slate-400 line-through"
                          : "hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                      )}
                      title="ดับเบิลคลิกเพื่อดู/แก้ไขข้อมูล (Enter)"
                    >
                      <TableCell className="text-center text-slate-400 font-mono">
                        {(page - 1) * limit + idx + 1}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                        {row.doc_no}
                      </TableCell>
                      <TableCell className="text-center font-mono">{row.receipt_date}</TableCell>
                      <TableCell className="font-mono text-slate-600">{row.customer_code}</TableCell>
                      <TableCell className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[200px]">
                        {row.customer_name}
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-600">
                        {row.booking_order_no || "-"}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] px-1.5 py-0 h-4 font-normal",
                            row.payment_type === "1"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : row.payment_type === "2"
                              ? "bg-blue-50 text-blue-700 border-blue-200"
                              : row.payment_type === "3"
                              ? "bg-amber-50 text-amber-700 border-amber-200"
                              : "bg-purple-50 text-purple-700 border-purple-200"
                          )}
                        >
                          {row.payment_type_name}
                        </Badge>
                      </TableCell>
                      <TableCell className="truncate max-w-[120px] text-slate-600">
                        {row.bank_name || row.bank_code || "-"}
                      </TableCell>
                      <TableCell className="font-mono text-slate-600">{row.cheque_no || "-"}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(row.amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] px-1.5 py-0 h-4 font-normal",
                            isCancelled
                              ? "bg-red-50 text-red-700 border-red-200"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200"
                          )}
                        >
                          {row.status_name}
                        </Badge>
                      </TableCell>
                      <TableCell className="truncate max-w-[200px] text-slate-500">
                        {row.narration || "-"}
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenEditModal(row)
                            }}
                            className="h-6 w-6 p-0 text-slate-500 hover:text-blue-700 hover:bg-blue-50"
                            title="ดู/แก้ไขข้อมูล (F5)"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenPrintPreview(row)
                            }}
                            className="h-6 w-6 p-0 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50"
                            title="พิมพ์เอกสาร (F8)"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </Button>
                          {!isCancelled && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                setCancelTargetDocNo(row.doc_no)
                                setIsCancelDialogOpen(true)
                              }}
                              className="h-6 w-6 p-0 text-slate-500 hover:text-red-700 hover:bg-red-50"
                              title="ยกเลิกใบเสร็จ (F4)"
                            >
                              <XCircle className="h-3.5 w-3.5 text-red-500" />
                            </Button>
                          )}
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

      {/* ─── Sticky Footer (Image 1 / ICM210C Golden Standard) ───────────────── */}
      <div className="sticky bottom-0 z-20 bg-background/95 backdrop-blur border-t border-border/80 px-3 py-1.5 flex items-center justify-between shadow-sm shrink-0">
        {/* Left: Summary totals */}
        <div className="flex items-center gap-4 text-xs font-mono">
          <span className="text-slate-600 dark:text-slate-400">
            จำนวน: <strong className="text-slate-900 dark:text-slate-100">{totalCount}</strong> รายการ
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            ปกติ: <strong className="text-emerald-700 dark:text-emerald-400">{activeCount}</strong>
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            ยกเลิก: <strong className="text-red-700 dark:text-red-400">{cancelledCount}</strong>
          </span>
          <span className="text-slate-600 dark:text-slate-400 hidden sm:inline">
            มูลค่าสุทธิรวม: <strong className="text-emerald-700 dark:text-emerald-400">{formatCurrency(totalAmount)}</strong> บาท
          </span>
        </div>

        {/* Center: Pagination controls — STRICTLY NO keyboard text in center! */}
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
          {selectedReceipt && (
            <>
              {selectedReceipt.status === "A" && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-3 text-xs text-red-700 border-red-300 hover:bg-red-50 font-medium"
                  onClick={() => {
                    setCancelTargetDocNo(selectedReceipt.doc_no)
                    setIsCancelDialogOpen(true)
                  }}
                >
                  <XCircle className="h-3.5 w-3.5 mr-1 text-red-600" />
                  ยกเลิก (F4)
                </Button>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={() => handleOpenPrintPreview(selectedReceipt)}
                className="h-7 px-3 text-xs text-slate-700 border-slate-300 hover:bg-slate-100"
              >
                <Printer className="h-3.5 w-3.5 mr-1 text-slate-500" />
                พิมพ์ (F8)
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => handleOpenEditModal(selectedReceipt)}
                className="h-7 px-3 text-xs text-slate-700 border-slate-300 hover:bg-slate-100 font-medium"
              >
                <Edit3 className="h-3.5 w-3.5 mr-1 text-blue-600" />
                ดู/แก้ไข (F5)
              </Button>
            </>
          )}

          <Button
            size="sm"
            onClick={handleOpenCreateModal}
            className="h-7 px-3 text-xs bg-blue-700 hover:bg-blue-800 text-white font-medium shadow-xs"
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            บันทึกรับเงิน (F6)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/car-sales")}
            className="h-7 px-2.5 text-xs text-slate-600 border-slate-300 hover:bg-slate-100"
          >
            ปิด (F3)
          </Button>
        </div>
      </div>

      {/* ─── Create / Edit Modal (SCRN00 / SCRN01) ─────────────────────────── */}
      <Dialog open={isFormModalOpen} onOpenChange={setIsFormModalOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border-slate-200">
          <DialogHeader className="px-6 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-row items-center justify-between">
            <div>
              <DialogTitle className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Receipt className="h-5 w-5 text-blue-600" />
                {formMode === "create" ? "บันทึกรับเงินอื่นๆ ใหม่ (SCRN01)" : `แก้ไขใบเสร็จรับเงินอื่นๆ เลขที่ ${formData.doc_no}`}
              </DialogTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                โปรแกรมบันทึกรับเงินอื่นๆ ประจำวัน บัญชีแยกประเภทลูกหนี้/เงินสด (CRM280 - BIKRT4)
              </p>
            </div>
          </DialogHeader>

          <form onSubmit={handleSaveReceipt} className="flex-1 overflow-y-auto px-6 py-4 space-y-4 text-xs">
            {formError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 rounded-md text-red-700 dark:text-red-400 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Section 1: Header / Company / Voucher Info */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-slate-500 mb-1 font-medium">บริษัท (Company)</label>
                <Input
                  disabled
                  value="99 — บ.ระยองอีซูซุเซลส์ จก."
                  className="h-8 bg-slate-100 dark:bg-slate-800 text-red-700 dark:text-red-400 font-bold border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1 font-medium">สาขา (Branch)</label>
                <Input
                  disabled
                  value="00 — สำนักงานใหญ่"
                  className="h-8 bg-slate-100 dark:bg-slate-800 text-red-700 dark:text-red-400 font-bold border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1 font-medium">
                  เลขที่ใบเสร็จรับเงิน {formMode === "edit" ? "(ล็อก)" : "(Auto)"}
                </label>
                <Input
                  disabled
                  value={formData.doc_no || ""}
                  className="h-8 bg-slate-100 dark:bg-slate-800 text-red-700 dark:text-red-400 font-mono font-bold border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>
            </div>

            {/* Section 2: Driver Key & Customer Lookup */}
            <div className="p-3 bg-blue-50/40 dark:bg-blue-950/20 rounded-lg border border-blue-100 dark:border-blue-900/60 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-blue-900 dark:text-blue-300 flex items-center gap-1.5">
                  <Car className="h-4 w-4 text-blue-600" />
                  อ้างอิงใบขอซื้อ/จองรถยนต์ & ข้อมูลลูกค้า (Driver Key Lookup)
                </span>
                <span className="text-[11px] text-blue-600 font-mono">AS/400 BIKOT5 / BIKOM5</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Booking Order Lookup */}
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 mb-1 font-medium">
                    เลขที่ใบขอซื้อ/จองรถยนต์ (RRNO#)
                  </label>
                  <div className="flex items-center gap-1">
                    <Input
                      type="number"
                      value={formData.order_no || ""}
                      onChange={(e) => {
                        const val = e.target.value ? parseInt(e.target.value, 10) : null
                        setFormData((prev) => ({ ...prev, order_no: val }))
                      }}
                      onBlur={() => {
                        if (formData.order_no) handleLookupBookingOrder(formData.order_no)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && formData.order_no) {
                          e.preventDefault()
                          handleLookupBookingOrder(formData.order_no)
                        }
                      }}
                      className="h-8 font-mono"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleOpenOrderLookup}
                      className="h-8 px-2 text-blue-700 border-blue-300 hover:bg-blue-50 shrink-0"
                      title="ค้นหาใบขอซื้อ (F4)"
                    >
                      <Search className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {/* Receipt Date */}
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 mb-1 font-medium">
                    วันที่รับเงิน (PVCDT#) *
                  </label>
                  <AS400DatePicker
                    value={formData.receipt_date}
                    onChange={(val) => setFormData((prev) => ({ ...prev, receipt_date: val }))}
                    className="h-8"
                  />
                </div>

                {/* Customer Category */}
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 mb-1 font-medium">
                    ประเภทลูกค้า (PAYTP#)
                  </label>
                  <select
                    value={formData.customer_category}
                    onChange={(e) => setFormData((prev) => ({ ...prev, customer_category: e.target.value }))}
                    className="h-8 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                  >
                    <option value="1">1 — ลูกค้าทั่วไป</option>
                    <option value="2">2 — เครือญาติ / รถในเครือ</option>
                    <option value="3">3 — อื่นๆ</option>
                  </select>
                </div>
              </div>

              {/* Customer Code & Name */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 mb-1 font-medium">
                    รหัสลูกค้า (PVNO#)
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="h-8 px-2.5 bg-slate-100 border border-slate-200 rounded-md flex items-center font-bold text-slate-600">
                      {formData.customer_type === "2" ? "2-นิติบุคคล" : "1-บุคคล"}
                    </span>
                    <Input
                      disabled={formMode === "edit"}
                      value={formData.customer_code}
                      onChange={(e) => setFormData((prev) => ({ ...prev, customer_code: e.target.value }))}
                      className={cn(
                        "h-8 font-mono",
                        formMode === "edit" && "text-red-700 font-bold bg-slate-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      )}
                    />
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-slate-700 dark:text-slate-300 mb-1 font-medium">
                    ชื่อลูกค้า / ผู้ชำระเงิน (VDNM1$) *
                  </label>
                  <Input
                    value={formData.customer_name}
                    onChange={(e) => setFormData((prev) => ({ ...prev, customer_name: e.target.value }))}
                    maxLength={50}
                    className="h-8 font-medium"
                  />
                </div>
              </div>

              {/* Chassis & Model Info (Auto-filled from Order) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-slate-500 mb-1 font-medium">
                    เลขคัสซีรถยนต์ (Chassis No)
                  </label>
                  <Input
                    disabled
                    value={formData.chassis_no || "-"}
                    className="h-8 bg-slate-50 font-mono text-red-700 dark:text-red-400 font-bold border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1 font-medium">
                    รุ่นรถยนต์ (Model Name)
                  </label>
                  <Input
                    disabled
                    value={formData.model_name || "-"}
                    className="h-8 bg-slate-50 text-slate-700 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Payment Method & Amount */}
            <div className="p-3 bg-white dark:bg-slate-800/40 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
              <span className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <CreditCard className="h-4 w-4 text-emerald-600" />
                วิธีการรับชำระเงิน & จำนวนเงิน (Payment & Amount)
              </span>

              {/* Payment Type Selection */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 mb-1.5 font-medium">
                  วิธีการชำระเงิน (PTP#)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: "1", label: "1 — เงินสด (Cash)", icon: Banknote },
                    { id: "2", label: "2 — โอนเงิน (Bank Transfer)", icon: Building2 },
                    { id: "3", label: "3 — เช็ค (Cheque)", icon: FileText },
                    { id: "4", label: "4 — บัตรเครดิต (Credit Card)", icon: CreditCard },
                  ].map((pt) => {
                    const Icon = pt.icon
                    const isSelected = formData.payment_type === pt.id
                    return (
                      <button
                        key={pt.id}
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, payment_type: pt.id }))}
                        className={cn(
                          "flex items-center gap-2 p-2 rounded-md border text-left transition-all",
                          isSelected
                            ? "bg-blue-50 dark:bg-blue-950/40 border-blue-500 text-blue-900 dark:text-blue-200 font-semibold ring-1 ring-blue-500"
                            : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 text-slate-700 hover:bg-slate-100"
                        )}
                      >
                        <Icon className={cn("h-4 w-4", isSelected ? "text-blue-600" : "text-slate-500")} />
                        <span className="truncate">{pt.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Amount Input with Thai Baht Text */}
              <div className="p-3 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-md border border-emerald-200 dark:border-emerald-900/60">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="block text-slate-800 dark:text-slate-200 font-bold mb-1">
                      จำนวนเงินรับชำระ (บาท) *
                    </label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.amount}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0
                        setFormData((prev) => ({ ...prev, amount: val }))
                      }}
                      className="h-10 text-base font-mono font-bold text-emerald-800 dark:text-emerald-300 max-w-[240px] bg-white"
                    />
                  </div>
                  <div className="text-right sm:self-end">
                    <span className="text-[11px] text-slate-500 block mb-0.5">จำนวนเงินตัวอักษร:</span>
                    <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200 bg-white dark:bg-slate-800 px-3 py-1.5 rounded border border-emerald-300 dark:border-emerald-800 inline-block">
                      ({thaiBahtText(formData.amount)})
                    </span>
                  </div>
                </div>
              </div>

              {/* Conditional Bank / Cheque / Transfer fields */}
              {(formData.payment_type === "2" || formData.payment_type === "3") && (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-md border border-slate-200 dark:border-slate-700">
                  <div className="md:col-span-2">
                    <label className="block text-slate-700 dark:text-slate-300 mb-1 font-medium">
                      ธนาคาร (BKCD#) *
                    </label>
                    <select
                      value={formData.bank_code}
                      onChange={(e) => setFormData((prev) => ({ ...prev, bank_code: e.target.value }))}
                      className="h-8 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value="">-- เลือกธนาคาร --</option>
                      {banks.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.code} : {b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 mb-1 font-medium">
                      เลขที่เช็ค/เลขที่สลิป (CQNO#)
                    </label>
                    <Input
                      value={formData.cheque_no}
                      onChange={(e) => setFormData((prev) => ({ ...prev, cheque_no: e.target.value }))}
                      maxLength={15}
                      className="h-8 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 mb-1 font-medium">
                      วันที่เช็ค/วันที่โอน (CQDTE#)
                    </label>
                    <AS400DatePicker
                      value={formData.cheque_date}
                      onChange={(val) => setFormData((prev) => ({ ...prev, cheque_date: val }))}
                      className="h-8"
                    />
                  </div>

                  {formData.payment_type === "3" && (
                    <div className="md:col-span-2">
                      <label className="block text-slate-700 dark:text-slate-300 mb-1 font-medium">
                        การเคลียริ่งเช็ค (PINTP#)
                      </label>
                      <div className="flex items-center gap-3 h-8">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="clearing"
                            checked={formData.clearing_type === "L"}
                            onChange={() => setFormData((prev) => ({ ...prev, clearing_type: "L" }))}
                            className="text-blue-600"
                          />
                          <span>L — ในเขต (Local)</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="clearing"
                            checked={formData.clearing_type === "U"}
                            onChange={() => setFormData((prev) => ({ ...prev, clearing_type: "U" }))}
                            className="text-blue-600"
                          />
                          <span>U — นอกเขต (Upcountry)</span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Section 4: Narration & Common Remarks Chips */}
            <div className="p-3 bg-white dark:bg-slate-800/40 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
              <label className="block text-slate-700 dark:text-slate-300 font-medium">
                รายละเอียด / หมายเหตุ GL (NTE# / NARRT4)
              </label>
              <Input
                value={formData.narration}
                onChange={(e) => setFormData((prev) => ({ ...prev, narration: e.target.value }))}
                maxLength={60}
                className="h-8"
              />

              {/* Quick Remark Chips */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] text-slate-500 mr-1">ข้อความที่ใช้บ่อย:</span>
                {COMMON_REMARKS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      const suffix = formData.customer_name ? ` ${formData.customer_name}` : ""
                      setFormData((prev) => ({ ...prev, narration: `${chip}${suffix}` }))
                    }}
                    className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 transition-colors"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
            </div>

            {/* Modal Footer Buttons */}
            <DialogFooter className="pt-2 flex items-center justify-between border-t border-slate-200 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsFormModalOpen(false)}
                className="h-8 text-xs text-slate-600 border-slate-300"
              >
                ยกเลิก / ปิด (F12)
              </Button>
              <Button
                type="submit"
                disabled={formSubmitting}
                className="h-8 px-4 text-xs bg-blue-700 hover:bg-blue-800 text-white font-medium"
              >
                {formSubmitting && <RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
                บันทึกข้อมูล (F5)
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── Cancel Confirmation Modal (AS/400 SCRN03 F4) ────────────────────── */}
      <Dialog open={isCancelDialogOpen} onOpenChange={setIsCancelDialogOpen}>
        <DialogContent className="max-w-md p-6 bg-white dark:bg-slate-900 border-slate-200">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-red-600 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-red-600" />
              ยืนยันการยกเลิกใบเสร็จรับเงินอื่นๆ
            </DialogTitle>
          </DialogHeader>

          <div className="py-3 text-xs space-y-3">
            <p className="text-slate-600">
              คุณต้องการยกเลิกใบเสร็จรับเงินอื่นๆ เลขที่{" "}
              <strong className="text-red-700 font-mono text-sm">{cancelTargetDocNo}</strong> ใช่หรือไม่?
            </p>
            <div className="p-3 bg-red-50 dark:bg-red-950/40 rounded-md border border-red-200 text-red-800 dark:text-red-300 space-y-1">
              <p className="font-semibold">ผลกระทบตามระบบ AS/400 CRM280:</p>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                <li>สถานะใน BIKRT4 จะถูกเปลี่ยนเป็น 'C' (Cancelled)</li>
                <li>เอกสารจะไม่สามารถแก้ไขหรือพิมพ์ซ้ำได้อีก</li>
              </ul>
            </div>
          </div>

          <DialogFooter className="flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsCancelDialogOpen(false)}
              className="h-8 text-xs text-slate-600"
            >
              ปิดหน้าต่าง (F12)
            </Button>
            <Button
              size="sm"
              disabled={cancelSubmitting}
              onClick={handleConfirmCancel}
              className="h-8 px-4 text-xs bg-red-600 hover:bg-red-700 text-white font-medium"
            >
              {cancelSubmitting && <RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
              ยืนยันยกเลิกใบเสร็จ (F4)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── F4 Booking Order Lookup Dialog ─────────────────────────────────── */}
      <Dialog open={isOrderLookupOpen} onOpenChange={setIsOrderLookupOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border-slate-200">
          <DialogHeader className="px-5 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 flex flex-row items-center justify-between">
            <DialogTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Search className="h-4 w-4 text-blue-600" />
              ค้นหาและเลือกใบขอซื้อ/จองรถยนต์ (AS/400 BIKOT5 Lookup)
            </DialogTitle>
          </DialogHeader>

          <div className="p-4 space-y-3 flex-1 overflow-hidden flex flex-col">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                type="text"
                placeholder="ค้นหา เลขที่ใบขอซื้อ, รหัสลูกค้า, ชื่อลูกค้า, เลขคัสซี..."
                value={orderSearchTerm}
                onChange={(e) => {
                  setOrderSearchTerm(e.target.value)
                  fetchOrdersForLookup(e.target.value)
                }}
                className="h-8 pl-8 text-xs"
              />
            </div>

            <div className="flex-1 overflow-auto border border-slate-200 rounded-md">
              <Table>
                <TableHeader className="bg-slate-100 sticky top-0">
                  <TableRow>
                    <TableHead className="w-20 text-center text-xs">เลขที่ใบจอง</TableHead>
                    <TableHead className="w-24 text-center text-xs">วันที่จอง</TableHead>
                    <TableHead className="min-w-[140px] text-xs">ชื่อลูกค้า</TableHead>
                    <TableHead className="min-w-[120px] text-xs">รุ่นรถยนต์</TableHead>
                    <TableHead className="w-28 text-xs">เลขคัสซี</TableHead>
                    <TableHead className="w-16 text-center text-xs">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orderLoading ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-24 text-center text-slate-400">
                        <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-1 text-blue-600" />
                        กำลังค้นหา...
                      </TableCell>
                    </TableRow>
                  ) : orderList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-24 text-center text-slate-400">
                        ไม่พบรายการใบขอซื้อรถยนต์
                      </TableCell>
                    </TableRow>
                  ) : (
                    orderList.map((ord) => (
                      <TableRow
                        key={ord.order_no}
                        onClick={() => handleSelectOrderFromLookup(ord)}
                        className="cursor-pointer text-xs hover:bg-blue-50/60"
                      >
                        <TableCell className="text-center font-mono font-bold text-blue-700">
                          {ord.order_no}
                        </TableCell>
                        <TableCell className="text-center font-mono">{ord.order_date_formatted || ord.order_date}</TableCell>
                        <TableCell className="font-medium text-slate-900">{ord.customer_name}</TableCell>
                        <TableCell className="text-slate-600">{ord.model_name || ord.model_code}</TableCell>
                        <TableCell className="font-mono text-slate-600">{ord.chassis_no || "-"}</TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleSelectOrderFromLookup(ord)
                            }}
                            className="h-6 px-2 text-[11px] text-blue-700 hover:bg-blue-100"
                          >
                            เลือก
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          <DialogFooter className="px-5 py-2.5 bg-slate-50 border-t border-slate-200">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setIsOrderLookupOpen(false)}
              className="h-7 text-xs text-slate-600"
            >
              ปิด (Close)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Print Preview Modal (CRM281PT) ─────────────────────────────────── */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent className="max-w-4xl max-h-[95vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border-slate-200">
          <DialogHeader className="px-6 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 flex flex-row items-center justify-between">
            <DialogTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Printer className="h-4 w-4 text-emerald-600" />
              พิมพ์ใบเสร็จรับเงินอื่นๆ (CRM281PT Voucher)
            </DialogTitle>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={handleTriggerIsolatedPrint}
                className="h-8 px-3 text-xs bg-emerald-700 hover:bg-emerald-800 text-white font-medium"
              >
                <Printer className="h-3.5 w-3.5 mr-1" />
                สั่งพิมพ์ (Print)
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsPrintModalOpen(false)}
                className="h-8 px-2.5 text-xs text-slate-600"
              >
                ปิด
              </Button>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 bg-slate-200/50 flex justify-center">
            {printLoading ? (
              <div className="p-12 text-center text-slate-500">
                <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-blue-600" />
                กำลังเตรียมข้อมูลเอกสารพิมพ์...
              </div>
            ) : printDetail ? (
              <div
                id="crm280-print-voucher"
                className="w-[210mm] min-h-[148mm] bg-white text-slate-900 p-8 shadow-md border border-slate-300 text-xs font-sans space-y-4"
              >
                {/* Header */}
                <div className="flex items-start justify-between border-b pb-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                    <p className="text-[11px] text-slate-600">สำนักงานใหญ่: 99 หมู่ 1 ต.เชิงเนิน อ.เมือง จ.ระยอง 21000</p>
                    <p className="text-[11px] text-slate-600">เลขประจำตัวผู้เสียภาษี: 0215535000571</p>
                  </div>
                  <div className="text-right">
                    <div className="inline-block border-2 border-slate-900 px-3 py-1 font-bold text-sm tracking-wider uppercase mb-1">
                      ใบเสร็จรับเงิน
                    </div>
                    <p className="font-mono text-xs">
                      เลขที่: <strong className="text-sm font-bold">{printDetail.doc_no}</strong>
                    </p>
                    <p className="font-mono text-xs">
                      วันที่: <strong>{printDetail.receipt_date}</strong>
                    </p>
                  </div>
                </div>

                {/* Customer & Car Info */}
                <div className="grid grid-cols-2 gap-4 p-3 bg-slate-50 rounded border border-slate-200 text-xs">
                  <div>
                    <p>
                      <strong>ได้รับเงินจาก:</strong> {printDetail.customer_name}
                    </p>
                    <p>
                      <strong>รหัสลูกค้า:</strong> <span className="font-mono">{printDetail.customer_code}</span>
                    </p>
                    {printDetail.customer_address1 && (
                      <p>
                        <strong>ที่อยู่:</strong> {printDetail.customer_address1}
                      </p>
                    )}
                  </div>
                  <div>
                    <p>
                      <strong>เลขที่ใบจอง:</strong> <span className="font-mono font-bold">{printDetail.booking_order_no || "-"}</span>
                    </p>
                    <p>
                      <strong>รุ่นรถยนต์:</strong> {printDetail.model_name || "-"}
                    </p>
                    <p>
                      <strong>เลขคัสซี:</strong> <span className="font-mono">{printDetail.chassis_no || "-"}</span>
                    </p>
                  </div>
                </div>

                {/* Items Table */}
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-300 p-2 text-center w-12">ลำดับ</th>
                      <th className="border border-slate-300 p-2 text-left">รายการรับชำระ</th>
                      <th className="border border-slate-300 p-2 text-right w-36">จำนวนเงิน (บาท)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-300 p-2 text-center font-mono">1</td>
                      <td className="border border-slate-300 p-2">
                        <div className="font-medium">{printDetail.narration || "รับเงินอื่นๆ"}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          ชำระโดย: {printDetail.payment_type_name}
                          {printDetail.bank_name ? ` (${printDetail.bank_name})` : ""}
                          {printDetail.cheque_no ? ` เลขที่: ${printDetail.cheque_no}` : ""}
                        </div>
                      </td>
                      <td className="border border-slate-300 p-2 text-right font-mono font-bold">
                        {formatCurrency(printDetail.amount)}
                      </td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 font-bold">
                      <td colSpan={2} className="border border-slate-300 p-2 text-right">
                        จำนวนเงินรวมทั้งสิ้น (Total)
                      </td>
                      <td className="border border-slate-300 p-2 text-right font-mono text-sm">
                        {formatCurrency(printDetail.amount)}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={3} className="border border-slate-300 p-2 bg-slate-50/50">
                        <strong>จำนวนเงินตัวอักษร:</strong> {thaiBahtText(printDetail.amount)}
                      </td>
                    </tr>
                  </tfoot>
                </table>

                {/* Signatures */}
                <div className="grid grid-cols-3 gap-6 pt-8 text-center text-xs">
                  <div>
                    <div className="border-b border-slate-400 h-12 mb-1"></div>
                    <p>ผู้รับเงิน (Cashier)</p>
                    <p className="text-[10px] text-slate-400 mt-1">วันที่: ____/____/____</p>
                  </div>
                  <div>
                    <div className="border-b border-slate-400 h-12 mb-1"></div>
                    <p>ผู้ตรวจสอบ (Checker)</p>
                    <p className="text-[10px] text-slate-400 mt-1">วันที่: ____/____/____</p>
                  </div>
                  <div>
                    <div className="border-b border-slate-400 h-12 mb-1"></div>
                    <p>ผู้จัดการ (Manager)</p>
                    <p className="text-[10px] text-slate-400 mt-1">วันที่: ____/____/____</p>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
