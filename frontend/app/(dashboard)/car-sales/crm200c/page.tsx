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
  Clock,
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
  Calendar,
  Check,
  ArrowRight,
  Ticket,
  DollarSign,
  Fuel,
} from "lucide-react"
import { formatCurrency, cn, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

interface CouponItem {
  order_no: number
  order_date: string
  order_date_raw: number | null
  order_year: number
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  department_code: string
  customer_code: string
  customer_name: string
  model_code: string
  model_name: string
  chassis_no: string
  engine_no: string
  coupon_code: string
  qty: number
  unit_price: number
  amount: number
  is_cut: boolean
  coupon_no: string
  cut_date: string
  cut_date_raw: number | null
  seq_no: number
  doc_code: string
}

export default function CRM200CPage() {
  const router = useRouter()

  // Master List State
  const [coupons, setCoupons] = useState<CouponItem[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [pendingCount, setPendingCount] = useState(0)
  const [cutCount, setCutCount] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(50)

  // Filters
  const [searchTerm, setSearchTerm] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "CUT">("ALL")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")

  // Unique Row Key Helper (Order No + Seq No + Coupon Code)
  const getRowKey = (item: CouponItem) => `${item.order_no}-${item.seq_no}-${item.coupon_code}`

  // Row Selection (Individual row selection, completely unselected on load)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const selectedCoupon = useMemo(
    () => coupons.find((c) => getRowKey(c) === selectedKey) || null,
    [coupons, selectedKey]
  )

  // Cut / Edit Modal State (SCRN03)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<"cut" | "edit">("cut")
  const [modalItem, setModalItem] = useState<CouponItem | null>(null)
  const [inputCouponNo, setInputCouponNo] = useState("")
  const [inputCutDate, setInputCutDate] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [modalError, setModalError] = useState("")

  // Cancel Dialog State (F4)
  const [isCancelDialogOpen, setIsCancelDialogOpen] = useState(false)
  const [cancelTarget, setCancelTarget] = useState<CouponItem | null>(null)
  const [cancelling, setCancelling] = useState(false)

  // Print Preview Modal State (F8 / CRR200PT)
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)
  const [printTarget, setPrintTarget] = useState<CouponItem | null>(null)

  // Toast Notification
  const [toastMessage, setToastMessage] = useState<{ text: string; type: "success" | "error" } | null>(null)

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToastMessage({ text, type })
    setTimeout(() => setToastMessage(null), 4000)
  }

  // Debounce search term
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm)
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchTerm])

  // Get today in DD/MM/YY format
  const getTodayDMY = (): string => {
    const d = new Date()
    const dd = String(d.getDate()).padStart(2, "0")
    const mm = String(d.getMonth() + 1).padStart(2, "0")
    const yy = String(d.getFullYear()).slice(-2)
    return `${dd}/${mm}/${yy}`
  }

  // Fetch Coupons from Backend API
  const fetchCoupons = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (debouncedSearch) params.append("search", debouncedSearch)
      if (statusFilter !== "ALL") params.append("status", statusFilter)
      if (fromDate) params.append("from_date", fromDate)
      if (toDate) params.append("to_date", toDate)
      params.append("page", page.toString())
      params.append("limit", limit.toString())

      const res = await fetch(`/api/v1/car/coupons?${params.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลคูปองได้")
      const data = await res.json()

      setCoupons(data.items || [])
      setTotalCount(data.total_count || 0)
      setPendingCount(data.pending_count || 0)
      setCutCount(data.cut_count || 0)
      setTotalAmount(data.total_amount || 0)

      // Retain selected key only if still valid; DO NOT auto-select on load
      if (selectedKey && !data.items?.some((it: CouponItem) => getRowKey(it) === selectedKey)) {
        setSelectedKey(null)
      }
    } catch (err: any) {
      console.error(err)
      showToast(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล", "error")
    } finally {
      setLoading(false)
    }
  }, [debouncedSearch, statusFilter, fromDate, toDate, page, limit, selectedKey])

  useEffect(() => {
    fetchCoupons()
  }, [fetchCoupons])

  const totalPages = Math.max(1, Math.ceil(totalCount / limit))

  // Open Cut / Edit Modal (SCRN03)
  const handleOpenCutModal = (item?: CouponItem | null) => {
    const target = item || selectedCoupon
    if (!target) {
      showToast("กรุณาคลิกเลือกรายการคูปองที่ต้องการตัดก่อน (หรือดับเบิลคลิกที่แถว)", "error")
      return
    }
    setModalItem(target)
    setModalMode(target.is_cut ? "edit" : "cut")
    setInputCouponNo(target.coupon_no || "")
    setInputCutDate(target.cut_date || getTodayDMY())
    setModalError("")
    setIsModalOpen(true)
  }

  // Submit Cut / Edit Coupon
  const handleSubmitCut = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!modalItem) return

    const trimmedNo = inputCouponNo.trim()
    if (!trimmedNo) {
      setModalError("กรุณาระบุเลขที่คูปอง (Coupon No.)")
      return
    }

    if (!inputCutDate.trim()) {
      setModalError("กรุณาระบุวันที่ตัด/จ่ายคูปอง")
      return
    }

    setSubmitting(true)
    setModalError("")

    try {
      const res = await fetch("/api/v1/car/coupons/cut", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_no: modalItem.order_no,
          order_year: modalItem.order_year,
          doc_code: modalItem.doc_code,
          seq_no: modalItem.seq_no,
          company_code: modalItem.company_code,
          branch_code: modalItem.branch_code,
          department_code: modalItem.department_code,
          coupon_code: modalItem.coupon_code,
          coupon_no: trimmedNo,
          cut_date: inputCutDate.trim(),
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.detail || "เกิดข้อผิดพลาดในการบันทึกตัดคูปอง")
      }

      showToast(data.message || "บันทึกตัดคูปองเรียบร้อยแล้ว", "success")
      setIsModalOpen(false)
      fetchCoupons()
    } catch (err: any) {
      setModalError(err.message || "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSubmitting(false)
    }
  }

  // Open Cancel Dialog (F4)
  const handleOpenCancelDialog = (item?: CouponItem | null) => {
    const target = item || selectedCoupon
    if (!target) {
      showToast("กรุณาเลือกรายการที่ต้องการยกเลิกการตัดคูปอง", "error")
      return
    }
    if (!target.is_cut) {
      showToast("รายการนี้ยังไม่ได้ตัดคูปอง จึงไม่สามารถยกเลิกได้", "error")
      return
    }
    setCancelTarget(target)
    setIsCancelDialogOpen(true)
  }

  // Confirm Cancel Coupon Cut
  const handleConfirmCancel = async () => {
    if (!cancelTarget) return
    setCancelling(true)

    try {
      const res = await fetch("/api/v1/car/coupons/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_no: cancelTarget.order_no,
          order_year: cancelTarget.order_year,
          company_code: cancelTarget.company_code,
          branch_code: cancelTarget.branch_code,
          doc_code: cancelTarget.doc_code,
          seq_no: cancelTarget.seq_no,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.detail || "ไม่สามารถยกเลิกการตัดคูปองได้")
      }

      showToast(data.message || "ยกเลิกการตัดคูปองเรียบร้อยแล้ว", "success")
      setIsCancelDialogOpen(false)
      setCancelTarget(null)
      fetchCoupons()
    } catch (err: any) {
      showToast(err.message || "เกิดข้อผิดพลาดในการยกเลิก", "error")
    } finally {
      setCancelling(false)
    }
  }

  // Open Print Preview Modal (F8)
  const handleOpenPrintPreview = (item?: CouponItem | null) => {
    const target = item || selectedCoupon || (coupons.length > 0 ? coupons[0] : null)
    if (!target) {
      showToast("กรุณาเลือกรายการที่ต้องการพิมพ์", "error")
      return
    }
    setPrintTarget(target)
    setIsPrintModalOpen(true)
  }

  // Print using Isolated Iframe Engine (Rule 28)
  const handlePrintDocument = () => {
    const printContent = document.getElementById("printable-coupon-voucher")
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
          <title>CRR200PT - รายงานการตัดคูปองน้ำมัน/แคมเปญ</title>
          <style>
            @page { size: A4 landscape; margin: 12mm; }
            body { font-family: 'Sarabun', -apple-system, sans-serif; font-size: 12px; color: #1e293b; margin: 0; padding: 15px; }
            .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
            .header h1 { font-size: 16px; margin: 0 0 4px 0; color: #0f172a; }
            .header h2 { font-size: 13px; font-weight: normal; margin: 0; color: #475569; }
            .meta-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; font-size: 11px; background: #f8fafc; padding: 8px 12px; border: 1px solid #e2e8f0; border-radius: 4px; }
            .meta-item { display: flex; flex-direction: column; }
            .meta-label { font-size: 10px; color: #64748b; }
            .meta-val { font-weight: 600; color: #0f172a; }
            table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 11px; }
            th { background-color: #f1f5f9; border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; font-weight: 600; }
            td { border: 1px solid #cbd5e1; padding: 6px 8px; }
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            .font-mono { font-family: monospace; }
            .signatures { display: grid; grid-template-columns: repeat(3, 1fr); gap: 40px; margin-top: 50px; text-align: center; font-size: 11px; }
            .sig-line { border-bottom: 1px dashed #94a3b8; height: 35px; margin-bottom: 6px; }
          </style>
        </head>
        <body>
          ${printContent.innerHTML}
        </body>
      </html>
    `)
    doc.close()

    iframe.contentWindow?.focus()
    setTimeout(() => {
      iframe.contentWindow?.print()
      setTimeout(() => document.body.removeChild(iframe), 1000)
    }, 500)
  }

  // Export to Excel
  const handleExportExcel = () => {
    if (!coupons.length) return
    exportReportToExcel({
      reportCode: "CRM200C",
      reportTitle: "รายงานการตัดคูปองน้ำมันจากใบขอซื้อรถยนต์ (Fuel Coupon Deduction)",
      params: {
        "สถานะ": statusFilter === "ALL" ? "ทั้งหมด" : statusFilter === "PENDING" ? "รอตัดคูปอง" : "ตัดคูปองแล้ว",
        "ค้นหา": searchTerm || "ทั้งหมด",
        "วันที่": fromDate || toDate ? `${fromDate || "เริ่ม"} ถึง ${toDate || "ปัจจุบัน"}` : "ทั้งหมด",
      },
      headers: [
        "เลขที่ใบขอซื้อ",
        "วันที่ขอซื้อ",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "รุ่นรถ",
        "ชื่อรุ่น",
        "เลขคัสซี",
        "เลขเครื่อง",
        "รหัสคูปอง",
        "เลขที่คูปอง",
        "วันที่ตัดคูปอง",
        "จำนวนเงิน (บาท)",
        "สถานะ",
      ],
      rows: coupons.map((c) => [
        c.order_no,
        c.order_date,
        c.customer_code,
        c.customer_name,
        c.model_code,
        c.model_name,
        c.chassis_no,
        c.engine_no,
        c.coupon_code,
        c.coupon_no || "-",
        c.cut_date || "-",
        c.amount,
        c.is_cut ? "ตัดแล้ว" : "รอตัดคูปอง",
      ]),
      summary: {
        "จำนวนรายการ": `${totalCount} รายการ`,
        "ยอดเงินรวม (บาท)": totalAmount,
      },
    })
  }

  // Global Keyboard Shortcuts Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept when writing in inputs (unless F-keys)
      const isInput = ["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement)?.tagName)

      if (e.key === "F6") {
        e.preventDefault()
        handleOpenCutModal()
      } else if (e.key === "F2") {
        e.preventDefault()
        if (selectedCoupon) {
          handleOpenCutModal(selectedCoupon)
        }
      } else if (e.key === "F4") {
        e.preventDefault()
        if (selectedCoupon?.is_cut) {
          handleOpenCancelDialog(selectedCoupon)
        }
      } else if (e.key === "F8") {
        e.preventDefault()
        handleOpenPrintPreview()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/car-sales")
      } else if (e.key === "Enter" && !isInput && !isModalOpen && !isCancelDialogOpen && !isPrintModalOpen) {
        e.preventDefault()
        if (selectedCoupon) {
          handleOpenCutModal(selectedCoupon)
        }
      } else if (e.key === "ArrowDown" && !isInput && !isModalOpen) {
        e.preventDefault()
        const idx = coupons.findIndex((c) => getRowKey(c) === selectedKey)
        if (idx < 0 && coupons.length > 0) {
          setSelectedKey(getRowKey(coupons[0]))
        } else if (idx >= 0 && idx < coupons.length - 1) {
          setSelectedKey(getRowKey(coupons[idx + 1]))
        }
      } else if (e.key === "ArrowUp" && !isInput && !isModalOpen) {
        e.preventDefault()
        const idx = coupons.findIndex((c) => getRowKey(c) === selectedKey)
        if (idx > 0) {
          setSelectedKey(getRowKey(coupons[idx - 1]))
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [coupons, selectedKey, selectedCoupon, isModalOpen, isCancelDialogOpen, isPrintModalOpen, router])

  return (
    <div className="flex flex-col min-h-screen pb-20 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={cn(
            "fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg border text-sm font-medium transition-all duration-300 animate-in fade-in slide-in-from-top-2",
            toastMessage.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/80 border-emerald-300 text-emerald-800 dark:text-emerald-200"
              : "bg-red-50 dark:bg-red-950/80 border-red-300 text-red-800 dark:text-red-200"
          )}
        >
          {toastMessage.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-red-600" />
          )}
          <span>{toastMessage.text}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="ml-2 text-slate-400 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ─── Top Header Hub (AS/400 Banner Standard) ───────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-blue-100 dark:bg-blue-900/40 rounded-lg text-blue-700 dark:text-blue-400">
                <Fuel className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    CRM200C: บันทึก/แก้ไข ตัดคูปองน้ำมันจากใบขอซื้อรถยนต์
                  </h1>
                  <Badge variant="outline" className="font-mono text-xs bg-blue-50 text-blue-700 border-blue-200">
                    CRM200C
                  </Badge>
                  <Badge variant="outline" className="font-mono text-xs bg-slate-100 text-slate-600 border-slate-200">
                    ISZLIB / CARSRC / CRM200
                  </Badge>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  ระบบขายรถยนต์ — ตัดคูปองน้ำมันและแคมเปญจากใบขอซื้อรถยนต์ (DSPF: CRM200S | Table: BIKOM5, BIKCPN)
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchCoupons}
              disabled={loading}
              className="h-8 text-xs text-slate-600 hover:text-slate-900 border-slate-300"
            >
              <RefreshCw className={cn("h-3.5 w-3.5 mr-1.5", loading && "animate-spin text-blue-600")} />
              รีเฟรช
            </Button>
            <Button
              size="sm"
              onClick={() => handleOpenCutModal()}
              className="h-8 text-xs bg-blue-700 hover:bg-blue-800 text-white font-medium shadow-xs"
            >
              <Plus className="h-3.5 w-3.5 mr-1.5" />
              ตัดคูปอง (F6)
            </Button>
          </div>
        </div>
      </div>

      {/* ─── Search, Filters & Status Bar ──────────────────────────────────── */}
      <div className="px-6 py-4 space-y-4">
        <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ค้นหาเลขที่ใบขอซื้อ, รหัส/ชื่อลูกค้า, เลขคัสซี, เลขเครื่อง, รหัสคูปอง..."
                className="pl-9 h-9 text-xs bg-slate-50 dark:bg-slate-800/60 border-slate-300 dark:border-slate-700 focus-visible:ring-blue-500"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Status Filter Chips */}
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("ALL")
                  setPage(1)
                }}
                className={cn(
                  "px-3 py-1.5 text-xs rounded-md font-medium transition-all",
                  statusFilter === "ALL"
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-semibold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                )}
              >
                ทั้งหมด ({totalCount})
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("PENDING")
                  setPage(1)
                }}
                className={cn(
                  "px-3 py-1.5 text-xs rounded-md font-medium transition-all flex items-center gap-1.5",
                  statusFilter === "PENDING"
                    ? "bg-white dark:bg-slate-700 text-amber-700 dark:text-amber-300 shadow-xs font-semibold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                )}
              >
                <Clock className="h-3 w-3 text-amber-500" />
                รอตัดคูปอง ({pendingCount})
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("CUT")
                  setPage(1)
                }}
                className={cn(
                  "px-3 py-1.5 text-xs rounded-md font-medium transition-all flex items-center gap-1.5",
                  statusFilter === "CUT"
                    ? "bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow-xs font-semibold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                )}
              >
                <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                ตัดคูปองแล้ว ({cutCount})
              </button>
            </div>

            {/* Date Range Filters */}
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500">วันที่ขอซื้อ:</span>
              <div className="w-32">
                <AS400DatePicker
                  value={fromDate}
                  onChange={(val) => {
                    setFromDate(val)
                    setPage(1)
                  }}
                  className="h-8 text-xs"
                />
              </div>
              <span className="text-slate-400">-</span>
              <div className="w-32">
                <AS400DatePicker
                  value={toDate}
                  onChange={(val) => {
                    setToDate(val)
                    setPage(1)
                  }}
                  className="h-8 text-xs"
                />
              </div>
              {(fromDate || toDate) && (
                <button
                  onClick={() => {
                    setFromDate("")
                    setToDate("")
                    setPage(1)
                  }}
                  className="text-xs text-blue-600 hover:underline ml-1"
                >
                  ล้างวันที่
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ─── Main Master Table (SFL03 / SFL04) ────────────────────────────── */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800/60">
                <TableRow className="border-b border-slate-200 dark:border-slate-800">
                  <TableHead className="w-10 text-center py-2.5">
                    <span className="sr-only">เลือก</span>
                  </TableHead>
                  <TableHead className="text-left font-semibold text-xs py-2.5">เลขที่ใบขอซื้อ</TableHead>
                  <TableHead className="text-center font-semibold text-xs py-2.5">วันที่ขอซื้อ</TableHead>
                  <TableHead className="text-left font-semibold text-xs py-2.5">รหัสลูกค้า</TableHead>
                  <TableHead className="text-left font-semibold text-xs py-2.5">ชื่อลูกค้า</TableHead>
                  <TableHead className="text-left font-semibold text-xs py-2.5">รุ่นรถยนต์</TableHead>
                  <TableHead className="text-left font-semibold text-xs py-2.5">เลขคัสซี / เลขเครื่อง</TableHead>
                  <TableHead className="text-left font-semibold text-xs py-2.5">รหัสคูปอง / แคมเปญ</TableHead>
                  <TableHead className="text-left font-semibold text-xs py-2.5">เลขที่คูปอง</TableHead>
                  <TableHead className="text-center font-semibold text-xs py-2.5">วันที่ตัดคูปอง</TableHead>
                  <TableHead className="text-right font-semibold text-xs py-2.5">จำนวนเงิน (บาท)</TableHead>
                  <TableHead className="text-center font-semibold text-xs py-2.5">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-48 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-6 w-6 animate-spin text-blue-600" />
                        <span className="text-xs">กำลังโหลดข้อมูลคูปองน้ำมันและแคมเปญ...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : coupons.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-40 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-1.5">
                        <Fuel className="h-8 w-8 text-slate-300" />
                        <span className="text-sm font-medium">ไม่พบรายการคูปองน้ำมันตามเงื่อนไข</span>
                        <span className="text-xs text-slate-400">ลองปรับเปลี่ยนคำค้นหาหรือช่วงวันที่</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  coupons.map((item) => {
                    const rowKey = getRowKey(item)
                    const isSelected = rowKey === selectedKey
                    return (
                      <TableRow
                        key={rowKey}
                        onClick={() => setSelectedKey((prev) => (prev === rowKey ? null : rowKey))}
                        onDoubleClick={() => handleOpenCutModal(item)}
                        className={cn(
                          "cursor-pointer text-xs transition-colors border-b border-slate-100 dark:border-slate-800/60 hover:bg-blue-50/50 dark:hover:bg-blue-950/20",
                          isSelected && "bg-blue-50/80 dark:bg-blue-950/40 ring-1 ring-blue-500/30"
                        )}
                        title="คลิกเพื่อเลือก หรือดับเบิลคลิกเพื่อตัด/แก้ไขข้อมูลคูปอง (Enter)"
                      >
                        <TableCell className="text-center py-2.5" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => setSelectedKey((prev) => (prev === rowKey ? null : rowKey))}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-3.5 w-3.5 cursor-pointer"
                          />
                        </TableCell>

                        <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400 py-2.5">
                          {item.order_no}
                        </TableCell>

                        <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400 py-2.5">
                          {item.order_date || "-"}
                        </TableCell>

                        <TableCell className="font-mono text-slate-600 dark:text-slate-400 py-2.5">
                          {item.customer_code}
                        </TableCell>

                        <TableCell className="font-medium text-slate-900 dark:text-slate-100 max-w-[180px] truncate py-2.5" title={item.customer_name}>
                          {item.customer_name}
                        </TableCell>

                        <TableCell className="text-slate-600 dark:text-slate-400 py-2.5 max-w-[140px] truncate" title={item.model_name || item.model_code}>
                          <span className="font-mono text-slate-800 dark:text-slate-200">{item.model_code}</span>
                          {item.model_name && <span className="text-[11px] text-slate-400 ml-1">({item.model_name})</span>}
                        </TableCell>

                        <TableCell className="font-mono text-slate-600 dark:text-slate-400 py-2.5">
                          <div>{item.chassis_no || "-"}</div>
                          {item.engine_no && <div className="text-[10px] text-slate-400">ENG: {item.engine_no}</div>}
                        </TableCell>

                        <TableCell className="py-2.5">
                          <Badge variant="outline" className="font-mono text-[11px] bg-slate-50 text-slate-700 border-slate-300">
                            {item.coupon_code}
                          </Badge>
                        </TableCell>

                        <TableCell className="py-2.5 font-mono">
                          {item.coupon_no ? (
                            <span className="font-bold text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 px-1.5 py-0.5 rounded border border-purple-200 dark:border-purple-800">
                              {item.coupon_no}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">-</span>
                          )}
                        </TableCell>

                        <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400 py-2.5">
                          {item.cut_date || "-"}
                        </TableCell>

                        <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 py-2.5">
                          {formatCurrency(item.amount)}
                        </TableCell>

                        <TableCell className="text-center py-2.5">
                          {item.is_cut ? (
                            <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 gap-1 text-[11px] px-2 py-0.5">
                              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                              ตัดแล้ว
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 gap-1 text-[11px] px-2 py-0.5">
                              <Clock className="h-3 w-3 text-amber-500" />
                              รอตัดคูปอง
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
      </div>

      {/* ─── Sticky Footer Standard (Matching Image 1 / CRM220C) ───────────── */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-6 py-2.5 flex items-center justify-between shadow-lg">
        {/* Left: Summary Metrics */}
        <div className="flex items-center gap-3 text-xs">
          <span className="text-slate-600 dark:text-slate-400">
            รวมทั้งสิ้น <strong className="text-slate-900 dark:text-slate-100 font-mono">{totalCount}</strong> รายการ
          </span>
          <span className="text-slate-300">|</span>
          <span className="text-slate-600 dark:text-slate-400">
            ยอดเงินรวม <strong className="text-emerald-700 dark:text-emerald-400 font-mono font-bold">{formatCurrency(totalAmount)}</strong> บาท
          </span>
          <span className="text-slate-300 hidden md:inline">|</span>
          <span className="text-slate-500 text-[11px] hidden md:inline">
            (รอตัด: <span className="text-amber-600 font-mono font-bold">{pendingCount}</span> | ตัดแล้ว: <span className="text-emerald-600 font-mono font-bold">{cutCount}</span>)
          </span>
        </div>

        {/* Center: Pagination controls — STRICTLY NO keyboard text in center! */}
        <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
          <span>หน้า</span>
          <strong className="font-mono text-slate-900 dark:text-slate-100">{page}</strong>
          <span>จาก</span>
          <strong className="font-mono text-slate-900 dark:text-slate-100">{totalPages}</strong>
          <div className="flex items-center gap-1 ml-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="h-7 w-7 p-0 border-slate-300"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="h-7 w-7 p-0 border-slate-300"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Right: Action Buttons with AS/400 Function Key hints */}
        <div className="flex items-center gap-2">
          {selectedCoupon?.is_cut ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleOpenCutModal(selectedCoupon)}
                className="h-8 text-xs text-blue-700 border-blue-300 hover:bg-blue-50 font-medium"
              >
                <Edit3 className="h-3.5 w-3.5 mr-1 text-blue-600" />
                แก้ไข (F2)
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleOpenCancelDialog(selectedCoupon)}
                className="h-8 text-xs text-red-700 border-red-300 hover:bg-red-50 font-medium"
              >
                <XCircle className="h-3.5 w-3.5 mr-1 text-red-600" />
                ยกเลิก (F4)
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              onClick={() => handleOpenCutModal()}
              className="h-8 text-xs bg-blue-700 hover:bg-blue-800 text-white font-medium shadow-xs"
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              ตัดคูปอง (F6)
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={() => handleOpenPrintPreview()}
            className="h-8 text-xs text-slate-700 border-slate-300 hover:bg-slate-100"
          >
            <Printer className="h-3.5 w-3.5 mr-1 text-slate-500" />
            พิมพ์ (F8)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-8 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            ส่งออก Excel
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/car-sales")}
            className="h-8 text-xs text-slate-600 border-slate-300 hover:bg-slate-100"
          >
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* ─── Cut / Edit Modal (SCRN03 - AS/400 Direct Blueprint) ───────────── */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-xl p-0 overflow-hidden bg-white dark:bg-slate-900 border-slate-200">
          <DialogHeader className="px-6 py-4 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
            <DialogTitle className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Ticket className="h-5 w-5 text-blue-600" />
              {modalMode === "cut" ? "ตัดคูปองน้ำมัน / แคมเปญ (SCRN03)" : "แก้ไขข้อมูลคูปองน้ำมัน / แคมเปญ (SCRN03)"}
            </DialogTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              บันทึกเลขที่คูปองและวันที่ตัดจ่ายเข้าระบบ (Table: BIKCPN / BIKOM5)
            </p>
          </DialogHeader>

          {modalItem && (
            <form onSubmit={handleSubmitCut} className="p-6 space-y-4 text-xs">
              {modalError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                  <span>{modalError}</span>
                </div>
              )}

              {/* Order Context Card */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="grid grid-cols-2 gap-2 text-slate-600 dark:text-slate-400">
                  <div>
                    <span className="text-[11px] text-slate-400 block">บริษัท / สาขา:</span>
                    <strong className="text-slate-800 dark:text-slate-200 font-medium">
                      99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สนญ.)
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">เลขที่ใบขอซื้อ (Order No):</span>
                    <strong className="text-blue-700 dark:text-blue-400 font-mono text-sm font-bold">
                      {modalItem.order_no}
                    </strong>
                    <span className="text-slate-500 ml-1.5 font-mono">({modalItem.order_date})</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-400">
                  <div>
                    <span className="text-[11px] text-slate-400 block">ลูกค้า:</span>
                    <strong className="text-slate-800 dark:text-slate-200">
                      {modalItem.customer_code} — {modalItem.customer_name}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">คัสซี / เครื่องยนต์:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {modalItem.chassis_no || "-"}
                    </span>
                    {modalItem.engine_no && <span className="font-mono text-slate-500 ml-1">({modalItem.engine_no})</span>}
                  </div>
                </div>

                <div className="pt-1 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-slate-400 block">รหัสแคมเปญ / คูปอง:</span>
                    <Badge variant="outline" className="font-mono font-semibold bg-white text-slate-800 border-slate-300">
                      {modalItem.coupon_code}
                    </Badge>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-slate-400 block">มูลค่าคูปอง:</span>
                    <span className="font-mono font-bold text-base text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(modalItem.amount)} บาท
                    </span>
                  </div>
                </div>

                {/* Thai Baht text */}
                <div className="text-right text-[11px] text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-1 rounded">
                  ({thaiBahtText(modalItem.amount)})
                </div>
              </div>

              {/* Form Input Fields (AS/400 SCRN03) */}
              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 mb-1 font-semibold">
                    เลขที่คูปอง (Coupon No. / RNO#) *
                  </label>
                  <Input
                    autoFocus
                    value={inputCouponNo}
                    onChange={(e) => setInputCouponNo(e.target.value)}
                    maxLength={13}
                    placeholder="เช่น 12784-12785"
                    className="h-9 font-mono text-sm font-semibold tracking-wider text-slate-900 border-slate-300 focus-visible:ring-blue-500"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    ความยาวสูงสุด 13 ตัวอักษรตามมาตรฐาน AS/400 (DNOCPN)
                  </p>
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-300 mb-1 font-semibold">
                    วันที่ตัด / จ่ายคูปอง (Pay Date / IDT#) *
                  </label>
                  <AS400DatePicker
                    value={inputCutDate}
                    onChange={(val) => setInputCutDate(val)}
                    className="h-9 text-xs"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    รูปแบบ วว/ดด/ปป (ปี 2 หลักตามมาตรฐาน AS/400)
                  </p>
                </div>
              </div>

              <DialogFooter className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsModalOpen(false)}
                  disabled={submitting}
                  className="h-8 text-xs border-slate-300"
                >
                  ยกเลิก (Esc)
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={submitting}
                  className="h-8 text-xs bg-blue-700 hover:bg-blue-800 text-white font-medium"
                >
                  {submitting && <RefreshCw className="h-3 w-3 mr-1 animate-spin" />}
                  {modalMode === "cut" ? "บันทึกตัดคูปอง (Enter)" : "บันทึกแก้ไข (Enter)"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* ─── Cancel Coupon Deduction Confirmation Dialog (F4) ──────────────── */}
      <Dialog open={isCancelDialogOpen} onOpenChange={setIsCancelDialogOpen}>
        <DialogContent className="max-w-md bg-white dark:bg-slate-900 p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-red-700 dark:text-red-400 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-red-600" />
              ยืนยันยกเลิกการตัดคูปองน้ำมัน / แคมเปญ
            </DialogTitle>
          </DialogHeader>

          {cancelTarget && (
            <div className="space-y-3 py-2 text-xs text-slate-600 dark:text-slate-400">
              <p>คุณต้องการยกเลิกการตัดคูปองของใบขอซื้อนี้ใช่หรือไม่?</p>
              <div className="p-3 bg-red-50 dark:bg-red-950/30 rounded-lg border border-red-200 dark:border-red-900/60 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขที่ใบขอซื้อ:</span>
                  <strong className="text-slate-900 dark:text-slate-100 font-mono">{cancelTarget.order_no}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ลูกค้า:</span>
                  <span className="text-slate-800 dark:text-slate-200">{cancelTarget.customer_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขที่คูปองที่ตัดไว้:</span>
                  <strong className="text-red-700 font-mono">{cancelTarget.coupon_no || "-"}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">มูลค่าคูปอง:</span>
                  <strong className="text-slate-900 dark:text-slate-100 font-mono">{formatCurrency(cancelTarget.amount)} บาท</strong>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 italic">
                * เมื่อยกเลิกแล้ว ข้อมูลในตาราง BIKCPN จะถูกลบออก และสถานะใน BIKOM5 จะถูกเปลี่ยนกลับเป็น &quot;รอตัดคูปอง&quot; ทันที
              </p>
            </div>
          )}

          <DialogFooter className="pt-2 flex items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsCancelDialogOpen(false)}
              disabled={cancelling}
              className="h-8 text-xs border-slate-300"
            >
              ปิดหน้าต่าง
            </Button>
            <Button
              size="sm"
              onClick={handleConfirmCancel}
              disabled={cancelling}
              className="h-8 text-xs bg-red-700 hover:bg-red-800 text-white font-medium"
            >
              {cancelling && <RefreshCw className="h-3 w-3 mr-1 animate-spin" />}
              ยืนยันยกเลิกตัดคูปอง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Print Preview Modal (F8 / CRR200PT) ────────────────────────────── */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent className="max-w-3xl p-0 overflow-hidden bg-white text-slate-900">
          <DialogHeader className="px-6 py-3.5 bg-slate-100 border-b border-slate-200 flex flex-row items-center justify-between">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Printer className="h-4 w-4 text-slate-700" />
              พิมพ์รายงาน / ใบตัดคูปองน้ำมัน (CRR200PT)
            </DialogTitle>
            <Button
              size="sm"
              onClick={handlePrintDocument}
              className="h-7 text-xs bg-blue-700 hover:bg-blue-800 text-white font-medium"
            >
              <Printer className="h-3.5 w-3.5 mr-1" />
              สั่งพิมพ์เอกสาร
            </Button>
          </DialogHeader>

          <div className="p-6 overflow-y-auto max-h-[75vh]">
            <div id="printable-coupon-voucher">
              {/* Document Header */}
              <div className="header">
                <h1>บริษัท ระยองอีซูซุเซลส์ จำกัด (RAYONG ISUZU SALES CO., LTD.)</h1>
                <h2>รายงานการตัดคูปองน้ำมันและแคมเปญจากใบขอซื้อรถยนต์ (CRR200PT)</h2>
                <div style={{ fontSize: "10px", color: "#64748b", marginTop: "4px" }}>
                  พิมพ์เมื่อวันที่: {getTodayDMY()} | เวลา: {new Date().toLocaleTimeString("th-TH")}
                </div>
              </div>

              {printTarget && (
                <>
                  <div className="meta-grid">
                    <div className="meta-item">
                      <span className="meta-label">เลขที่ใบขอซื้อ:</span>
                      <span className="meta-val font-mono">{printTarget.order_no}</span>
                    </div>
                    <div className="meta-item">
                      <span className="meta-label">วันที่ขอซื้อ:</span>
                      <span className="meta-val font-mono">{printTarget.order_date}</span>
                    </div>
                    <div className="meta-item">
                      <span className="meta-label">รหัสลูกค้า:</span>
                      <span className="meta-val font-mono">{printTarget.customer_code}</span>
                    </div>
                    <div className="meta-item">
                      <span className="meta-label">ชื่อลูกค้า:</span>
                      <span className="meta-val">{printTarget.customer_name}</span>
                    </div>
                    <div className="meta-item">
                      <span className="meta-label">รุ่นรถยนต์:</span>
                      <span className="meta-val">{printTarget.model_name || printTarget.model_code}</span>
                    </div>
                    <div className="meta-item">
                      <span className="meta-label">เลขคัสซี / ตัวถัง:</span>
                      <span className="meta-val font-mono">{printTarget.chassis_no || "-"}</span>
                    </div>
                    <div className="meta-item">
                      <span className="meta-label">เลขเครื่องยนต์:</span>
                      <span className="meta-val font-mono">{printTarget.engine_no || "-"}</span>
                    </div>
                    <div className="meta-item">
                      <span className="meta-label">สถานะการตัดคูปอง:</span>
                      <span className="meta-val" style={{ color: printTarget.is_cut ? "#059669" : "#d97706" }}>
                        {printTarget.is_cut ? "ตัดเรียบร้อยแล้ว" : "รอตัดคูปอง"}
                      </span>
                    </div>
                  </div>

                  {/* Coupon Details Table */}
                  <table>
                    <thead>
                      <tr>
                        <th className="text-center" style={{ width: "40px" }}>ลำดับ</th>
                        <th>รหัสแคมเปญ / คูปอง</th>
                        <th>เลขที่คูปอง (Coupon No.)</th>
                        <th className="text-center" style={{ width: "100px" }}>วันที่ตัดคูปอง</th>
                        <th className="text-center" style={{ width: "60px" }}>จำนวน</th>
                        <th className="text-right" style={{ width: "120px" }}>มูลค่า (บาท)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="text-center font-mono">1</td>
                        <td>
                          <strong>{printTarget.coupon_code}</strong>
                          <div style={{ fontSize: "10px", color: "#64748b" }}>คูปองน้ำมัน / แคมเปญส่งเสริมการขาย</div>
                        </td>
                        <td className="font-mono">
                          <strong>{printTarget.coupon_no || "-"}</strong>
                        </td>
                        <td className="text-center font-mono">{printTarget.cut_date || "-"}</td>
                        <td className="text-center font-mono">{printTarget.qty}</td>
                        <td className="text-right font-mono" style={{ fontWeight: "bold" }}>
                          {formatCurrency(printTarget.amount)}
                        </td>
                      </tr>
                      <tr style={{ background: "#f8fafc", fontWeight: "bold" }}>
                        <td colSpan={5} className="text-right">จำนวนเงินรวมทั้งสิ้น (Total Amount):</td>
                        <td className="text-right font-mono" style={{ color: "#059669" }}>
                          {formatCurrency(printTarget.amount)}
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={6} style={{ background: "#f1f5f9" }}>
                          <strong>จำนวนเงินตัวอักษร:</strong> {thaiBahtText(printTarget.amount)}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Signatures */}
                  <div className="signatures">
                    <div>
                      <div className="sig-line"></div>
                      <div>ผู้ขอเบิกคูปอง</div>
                      <div style={{ fontSize: "9px", color: "#94a3b8" }}>วันที่: ____/____/____</div>
                    </div>
                    <div>
                      <div className="sig-line"></div>
                      <div>ผู้จ่ายคูปอง / เจ้าหน้าที่</div>
                      <div style={{ fontSize: "9px", color: "#94a3b8" }}>วันที่: ____/____/____</div>
                    </div>
                    <div>
                      <div className="sig-line"></div>
                      <div>ผู้อนุมัติ / ผู้จัดการฝ่ายขาย</div>
                      <div style={{ fontSize: "9px", color: "#94a3b8" }}>วันที่: ____/____/____</div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
