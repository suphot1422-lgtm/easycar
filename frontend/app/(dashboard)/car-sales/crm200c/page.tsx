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
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  Building2,
  X,
  Edit3,
  Ticket,
  Fuel,
} from "lucide-react"
import { formatCurrency, cn, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

// AGENTS.md Rule 12: Default 10 rows per page according to AS/400 screen standard
const PAGE_SIZE = 10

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
  const [limit] = useState(PAGE_SIZE)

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

  // Get today in DD/MM/YY format (AS/400 2-digit year standard)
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
      setModalError("กรุณาระบุเลขที่คูปอง")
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
      // Handle modal shortcuts first
      if (isModalOpen) {
        if (e.key === "F12" || e.key === "Escape") {
          e.preventDefault()
          setIsModalOpen(false)
        }
        return
      }

      if (isCancelDialogOpen) {
        if (e.key === "F12" || e.key === "Escape") {
          e.preventDefault()
          setIsCancelDialogOpen(false)
        }
        return
      }

      if (isPrintModalOpen) {
        if (e.key === "F12" || e.key === "Escape") {
          e.preventDefault()
          setIsPrintModalOpen(false)
        }
        return
      }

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
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchCoupons()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/car-sales")
      } else if (e.key === "Enter" && !isInput) {
        e.preventDefault()
        if (selectedCoupon) {
          handleOpenCutModal(selectedCoupon)
        }
      } else if (e.key === "ArrowDown" && !isInput) {
        e.preventDefault()
        const idx = coupons.findIndex((c) => getRowKey(c) === selectedKey)
        if (idx < 0 && coupons.length > 0) {
          setSelectedKey(getRowKey(coupons[0]))
        } else if (idx >= 0 && idx < coupons.length - 1) {
          setSelectedKey(getRowKey(coupons[idx + 1]))
        }
      } else if (e.key === "ArrowUp" && !isInput) {
        e.preventDefault()
        const idx = coupons.findIndex((c) => getRowKey(c) === selectedKey)
        if (idx > 0) {
          setSelectedKey(getRowKey(coupons[idx - 1]))
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [coupons, selectedKey, selectedCoupon, isModalOpen, isCancelDialogOpen, isPrintModalOpen, router, fetchCoupons])

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-background text-foreground">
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
            className="ml-2 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ─── Top Header Banner (Exact AS/400 Standard - ARM120C / ARM150C Blueprint) ─── */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/60 bg-muted/20 shrink-0">
        <div className="flex items-center gap-2">
          <Badge className="font-mono text-xs bg-slate-900 text-white hover:bg-slate-800 shadow-sm">
            CRM200C
          </Badge>
          <span className="font-bold text-sm text-slate-800 dark:text-slate-200">
            บันทึก/แก้ไข ตัดคูปองน้ำมันจากใบขอซื้อรถยนต์ (Process Fuel Coupon Deduction)
          </span>
          <span className="text-xs text-muted-foreground hidden md:inline">
            [AS/400: CRM200 / BIKOM5, BIKCPN]
          </span>
        </div>

        {/* Company & Branch Standard */}
        <div className="flex items-center gap-3 text-xs">
          <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 text-slate-700 dark:text-slate-300">
            <Building2 className="h-3 w-3 text-slate-500" />
            <span>99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</span>
            <span className="font-mono text-[10px] text-slate-400">งวด 01/26 (ปี 2569)</span>
          </div>

          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 text-slate-600 gap-1 border-slate-300 cursor-pointer"
            onClick={fetchCoupons}
            disabled={loading}
            title="รีเฟรชข้อมูล (F5)"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin text-blue-600")} />
            <span className="hidden sm:inline">รีเฟรช (F5)</span>
          </Button>
        </div>
      </div>

      {/* ─── Filter Row (Compact Single Line - AS/400 Standard) ───────────── */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border/40 bg-muted/10 shrink-0 text-xs flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="ค้นหาเลขที่ใบขอซื้อ, ลูกค้า, คัสซี, คูปอง..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-7 pl-8 text-xs bg-background"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as "ALL" | "PENDING" | "CUT")
            setPage(1)
          }}
          className="h-7 px-2.5 border border-border rounded text-xs bg-background outline-none font-medium cursor-pointer"
        >
          <option value="ALL">สถานะ: ทั้งหมด ({totalCount})</option>
          <option value="PENDING">สถานะ: รอตัดคูปอง ({pendingCount})</option>
          <option value="CUT">สถานะ: ตัดคูปองแล้ว ({cutCount})</option>
        </select>

        <div className="flex items-center gap-1.5">
          <span className="text-muted-foreground">วันที่ขอซื้อ:</span>
          <div className="w-28">
            <AS400DatePicker
              value={fromDate}
              onChange={(val) => {
                setFromDate(val)
                setPage(1)
              }}
              className="h-7 text-xs"
            />
          </div>
          <span className="text-muted-foreground">-</span>
          <div className="w-28">
            <AS400DatePicker
              value={toDate}
              onChange={(val) => {
                setToDate(val)
                setPage(1)
              }}
              className="h-7 text-xs"
            />
          </div>
        </div>

        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-3 border-slate-300 cursor-pointer"
          onClick={fetchCoupons}
        >
          ค้นหา (Enter)
        </Button>

        {(searchTerm || fromDate || toDate) && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs px-2 text-muted-foreground cursor-pointer"
            onClick={() => {
              setSearchTerm("")
              setFromDate("")
              setToDate("")
              setPage(1)
            }}
          >
            ล้างตัวกรอง
          </Button>
        )}

        {/* Quick action helper hint */}
        <div className="ml-auto text-[11px] text-muted-foreground hidden lg:flex items-center gap-2">
          <span>💡 ดับเบิลคลิกแถวเพื่อตัด/แก้ไข</span>
          <span>•</span>
          <span>F6: ตัดคูปอง</span>
          <span>•</span>
          <span>F8: พิมพ์</span>
          <span>•</span>
          <span>F3: ออก</span>
        </div>
      </div>

      {/* ─── Main Subfile Table (SFL03 / SFL04) ───────────────────────────── */}
      <div className="flex-1 overflow-auto p-2">
        <div className="border border-border rounded overflow-hidden bg-card shadow-sm">
          <Table>
            <TableHeader className="bg-muted/70">
              <TableRow className="h-7 border-b border-border/80">
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-12 text-center">
                  #
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 font-mono">
                  เลขที่ใบขอซื้อ
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center font-mono">
                  วันที่ขอซื้อ
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 font-mono">
                  รหัสลูกค้า
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 min-w-[180px]">
                  ชื่อลูกค้า
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-36">
                  รุ่นรถยนต์
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-44 font-mono">
                  เลขคัสซี / เครื่องยนต์
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center font-mono">
                  รหัสคูปอง
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-32 font-mono">
                  เลขที่คูปอง
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center font-mono">
                  วันที่ตัดคูปอง
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 text-right font-mono">
                  มูลค่า (บาท)
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center">
                  สถานะ
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-40 text-center text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="h-5 w-5 animate-spin text-blue-600" />
                      <span className="text-xs">กำลังโหลดข้อมูลคูปองน้ำมัน...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : coupons.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-40 text-center text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-1.5">
                      <Fuel className="h-8 w-8 text-slate-300" />
                      <span className="text-sm font-medium">ไม่พบรายการคูปองน้ำมันตามเงื่อนไข</span>
                      <span className="text-xs text-slate-400">ลองปรับเปลี่ยนคำค้นหาหรือช่วงวันที่</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                coupons.map((item, idx) => {
                  const rowKey = getRowKey(item)
                  const isSelected = rowKey === selectedKey
                  return (
                    <TableRow
                      key={rowKey}
                      onClick={() => setSelectedKey((prev) => (prev === rowKey ? null : rowKey))}
                      onDoubleClick={() => handleOpenCutModal(item)}
                      className={cn(
                        "h-8 py-1 px-2.5 text-xs border-b border-border/60 hover:bg-muted/50 cursor-pointer select-none transition-colors",
                        isSelected && "bg-blue-50 dark:bg-blue-950/40 ring-1 ring-blue-500/40 font-medium"
                      )}
                      title="คลิกเพื่อเลือก หรือดับเบิลคลิกเพื่อตัด/แก้ไขข้อมูลคูปอง (Enter)"
                    >
                      <TableCell className="h-8 py-1 px-2.5 text-center font-mono text-[11px] text-muted-foreground">
                        {(page - 1) * limit + idx + 1}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                        {item.order_no}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center font-mono text-slate-600 dark:text-slate-400">
                        {item.order_date || "-"}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono text-slate-600 dark:text-slate-400">
                        {item.customer_code}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-medium truncate max-w-[200px]" title={item.customer_name}>
                        {item.customer_name}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 truncate max-w-[150px]" title={item.model_name || item.model_code}>
                        <span className="font-mono">{item.model_code}</span>
                        {item.model_name && <span className="text-[11px] text-muted-foreground ml-1">({item.model_name})</span>}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono text-[11px]">
                        <div>{item.chassis_no || "-"}</div>
                        {item.engine_no && <div className="text-[10px] text-muted-foreground">ENG: {item.engine_no}</div>}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center">
                        <Badge variant="outline" className="font-mono text-[10px] px-1.5 py-0">
                          {item.coupon_code}
                        </Badge>
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono">
                        {item.coupon_no ? (
                          <span className="font-bold text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 px-1.5 py-0.5 rounded border border-purple-200 dark:border-purple-800">
                            {item.coupon_no}
                          </span>
                        ) : (
                          <span className="text-muted-foreground italic">-</span>
                        )}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center font-mono text-slate-600 dark:text-slate-400">
                        {item.cut_date || "-"}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(item.amount)}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center">
                        {item.is_cut ? (
                          <Badge className="bg-emerald-600 text-white text-[10px] px-1.5 py-0.5 gap-1">
                            <CheckCircle2 className="h-3 w-3" />
                            ตัดแล้ว
                          </Badge>
                        ) : (
                          <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 text-[10px] px-1.5 py-0.5 gap-1">
                            <Clock className="h-3 w-3" />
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

      {/* ─── Bottom Sticky Footer (Exact AS/400 Standard - ARM120C / ARM150C Blueprint) ─── */}
      <div className="flex items-center justify-between px-3 py-1.5 border-t border-border/80 bg-muted/40 shrink-0 text-xs select-none">
        {/* Left: Summary Metrics */}
        <div className="flex items-center gap-3 text-muted-foreground flex-wrap">
          <span>
            รวมทั้งหมด: <strong className="text-foreground font-mono">{totalCount}</strong> รายการ
          </span>
          <span>•</span>
          <span className="text-amber-700">
            รอตัดคูปอง: <strong className="font-mono">{pendingCount}</strong>
          </span>
          <span>•</span>
          <span className="text-emerald-700">
            ตัดแล้ว: <strong className="font-mono">{cutCount}</strong>
          </span>
          <span>•</span>
          <span>
            ยอดเงินรวม:{" "}
            <strong className="text-emerald-800 font-mono font-semibold">
              {formatCurrency(totalAmount)}
            </strong>{" "}
            บาท
          </span>
        </div>

        {/* Center: Pagination controls */}
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-muted-foreground cursor-pointer"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="text-[11px] font-mono px-1">
            {page} / {totalPages}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-muted-foreground cursor-pointer"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* Right: Action Buttons */}
        <div className="flex items-center gap-2">
          {selectedCoupon?.is_cut ? (
            <>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs px-2.5 gap-1 border-blue-300 text-blue-700 hover:bg-blue-50 cursor-pointer"
                onClick={() => handleOpenCutModal(selectedCoupon)}
                title="แก้ไขข้อมูลคูปอง (F2)"
              >
                <Edit3 className="h-3.5 w-3.5 text-blue-600" />
                แก้ไข (F2)
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs px-2.5 gap-1 border-red-300 text-red-700 hover:bg-red-50 cursor-pointer"
                onClick={() => handleOpenCancelDialog(selectedCoupon)}
                title="ยกเลิกการตัดคูปอง (F4)"
              >
                <XCircle className="h-3.5 w-3.5 text-red-600" />
                ยกเลิก (F4)
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              className="h-7 text-xs px-2.5 gap-1 bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
              onClick={() => handleOpenCutModal()}
              title="ตัดคูปอง (F6)"
            >
              <Plus className="h-3.5 w-3.5" />
              ตัดคูปอง (F6)
            </Button>
          )}

          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-slate-300 cursor-pointer"
            onClick={() => handleOpenPrintPreview()}
            title="พิมพ์รายงาน / ใบตัดคูปอง (F8)"
          >
            <Printer className="h-3.5 w-3.5 text-slate-600" />
            พิมพ์เอกสาร (F8)
          </Button>

          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50 cursor-pointer"
            onClick={handleExportExcel}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            ส่งออก Excel (.xlsx)
          </Button>

          <Button
            size="sm"
            variant="default"
            className="h-7 text-xs px-3 gap-1 bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
            onClick={() => router.push("/car-sales")}
          >
            <LogOut className="h-3.5 w-3.5" />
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
            <p className="text-xs text-muted-foreground mt-0.5">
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
                    <span className="text-[11px] text-muted-foreground block">บริษัท / สาขา:</span>
                    <strong className="text-slate-800 dark:text-slate-200 font-medium">
                      99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-muted-foreground block">เลขที่ใบขอซื้อ (Order No):</span>
                    <strong className="text-red-700 dark:text-red-400 font-mono text-sm font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]">
                      {modalItem.order_no}
                    </strong>
                    <span className="text-muted-foreground ml-1.5 font-mono">({modalItem.order_date})</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-400">
                  <div>
                    <span className="text-[11px] text-muted-foreground block">ลูกค้า:</span>
                    <strong className="text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]">
                      {modalItem.customer_code} — {modalItem.customer_name}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-muted-foreground block">คัสซี / เครื่องยนต์:</span>
                    <span className="font-mono text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]">
                      {modalItem.chassis_no || "-"}
                    </span>
                    {modalItem.engine_no && <span className="font-mono text-slate-500 ml-1">({modalItem.engine_no})</span>}
                  </div>
                </div>

                <div className="pt-1 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-muted-foreground block">รหัสแคมเปญ / คูปอง:</span>
                    <Badge variant="outline" className="font-mono font-semibold bg-white text-slate-800 border-slate-300">
                      {modalItem.coupon_code}
                    </Badge>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-muted-foreground block">มูลค่าคูปอง:</span>
                    <span className="font-mono font-bold text-base text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]">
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
                    เลขที่คูปอง *
                  </label>
                  <Input
                    autoFocus
                    value={inputCouponNo}
                    onChange={(e) => setInputCouponNo(e.target.value)}
                    maxLength={13}
                    placeholder=""
                    onFocus={(e) => e.target.select()}
                    className="h-9 font-mono text-sm font-semibold tracking-wider text-slate-900 border-slate-300 focus-visible:ring-blue-500"
                  />
                  <p className="text-[10px] text-muted-foreground mt-1">
                    ความยาวสูงสุด 13 ตัวอักษรตามมาตรฐาน AS/400
                  </p>
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-300 mb-1 font-semibold">
                    วันที่ตัด / จ่ายคูปอง *
                  </label>
                  <AS400DatePicker
                    value={inputCutDate}
                    onChange={(val) => setInputCutDate(val)}
                    className="h-9 text-xs"
                  />
                  <p className="text-[10px] text-muted-foreground mt-1">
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
                  className="h-8 text-xs border-slate-300 cursor-pointer"
                >
                  ยกเลิก (F12)
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={submitting}
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium cursor-pointer"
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
              className="h-8 text-xs border-slate-300 cursor-pointer"
            >
              ปิดหน้าต่าง (F12)
            </Button>
            <Button
              size="sm"
              onClick={handleConfirmCancel}
              disabled={cancelling}
              className="h-8 text-xs bg-red-700 hover:bg-red-800 text-white font-medium cursor-pointer"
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
              className="h-7 text-xs bg-blue-700 hover:bg-blue-800 text-white font-medium cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5 mr-1" />
              สั่งพิมพ์เอกสาร
            </Button>
          </DialogHeader>

          <div className="p-6 overflow-y-auto max-h-[75vh] bg-slate-100 dark:bg-slate-900/60 flex justify-center">
            <div
              id="printable-coupon-voucher"
              className="bg-white text-slate-900 p-8 rounded shadow-md border border-slate-300 w-full max-w-4xl"
              style={{ fontFamily: "'Sarabun', -apple-system, sans-serif" }}
            >
              {/* Document Header */}
              <div className="header text-center border-b-2 border-slate-900 pb-2.5 mb-3">
                <h1 className="text-base font-bold text-slate-900 m-0 mb-1">
                  บริษัท ระยองอีซูซุเซลส์ จำกัด (RAYONG ISUZU SALES CO., LTD.)
                </h1>
                <h2 className="text-xs font-semibold text-slate-700 m-0">
                  รายงานการตัดคูปองน้ำมันและแคมเปญจากใบขอซื้อรถยนต์ (CRR200PT)
                </h2>
                <div className="text-[10px] text-slate-500 mt-1">
                  พิมพ์เมื่อวันที่: {getTodayDMY()} | เวลา: {new Date().toLocaleTimeString("th-TH")}
                </div>
              </div>

              {printTarget && (
                <>
                  <div className="meta-grid grid grid-cols-4 gap-2 mb-3.5 text-[11px] bg-slate-50 p-2.5 rounded border border-slate-200">
                    <div className="meta-item flex flex-col">
                      <span className="meta-label text-[10px] text-slate-500">เลขที่ใบขอซื้อ:</span>
                      <span className="meta-val font-mono font-semibold text-slate-900">{printTarget.order_no}</span>
                    </div>
                    <div className="meta-item flex flex-col">
                      <span className="meta-label text-[10px] text-slate-500">วันที่ขอซื้อ:</span>
                      <span className="meta-val font-mono font-semibold text-slate-900">{printTarget.order_date}</span>
                    </div>
                    <div className="meta-item flex flex-col">
                      <span className="meta-label text-[10px] text-slate-500">รหัสลูกค้า:</span>
                      <span className="meta-val font-mono font-semibold text-slate-900">{printTarget.customer_code}</span>
                    </div>
                    <div className="meta-item flex flex-col">
                      <span className="meta-label text-[10px] text-slate-500">ชื่อลูกค้า:</span>
                      <span className="meta-val font-semibold text-slate-900">{printTarget.customer_name}</span>
                    </div>
                    <div className="meta-item flex flex-col">
                      <span className="meta-label text-[10px] text-slate-500">รุ่นรถยนต์:</span>
                      <span className="meta-val font-semibold text-slate-900">{printTarget.model_name || printTarget.model_code}</span>
                    </div>
                    <div className="meta-item flex flex-col">
                      <span className="meta-label text-[10px] text-slate-500">เลขคัสซี / ตัวถัง:</span>
                      <span className="meta-val font-mono font-semibold text-slate-900">{printTarget.chassis_no || "-"}</span>
                    </div>
                    <div className="meta-item flex flex-col">
                      <span className="meta-label text-[10px] text-slate-500">เลขเครื่องยนต์:</span>
                      <span className="meta-val font-mono font-semibold text-slate-900">{printTarget.engine_no || "-"}</span>
                    </div>
                    <div className="meta-item flex flex-col">
                      <span className="meta-label text-[10px] text-slate-500">สถานะการตัดคูปอง:</span>
                      <span className="meta-val font-semibold" style={{ color: printTarget.is_cut ? "#059669" : "#d97706" }}>
                        {printTarget.is_cut ? "ตัดเรียบร้อยแล้ว" : "รอตัดคูปอง"}
                      </span>
                    </div>
                  </div>

                  {/* Coupon Details Table */}
                  <table className="w-full border-collapse mt-2 text-[11px]">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-slate-300 p-2 text-center font-semibold text-[10px] w-10">ลำดับ</th>
                        <th className="border border-slate-300 p-2 text-left font-semibold text-[10px]">รหัสแคมเปญ / คูปอง</th>
                        <th className="border border-slate-300 p-2 text-left font-semibold text-[10px]">เลขที่คูปอง (Coupon No.)</th>
                        <th className="border border-slate-300 p-2 text-center font-semibold text-[10px] w-24">วันที่ตัดคูปอง</th>
                        <th className="border border-slate-300 p-2 text-center font-semibold text-[10px] w-16">จำนวน</th>
                        <th className="border border-slate-300 p-2 text-right font-semibold text-[10px] w-28">มูลค่า (บาท)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-slate-300 p-2 text-center font-mono text-slate-600">1</td>
                        <td className="border border-slate-300 p-2">
                          <strong className="text-slate-900">{printTarget.coupon_code}</strong>
                          <div className="text-[10px] text-slate-500">คูปองน้ำมัน / แคมเปญส่งเสริมการขาย</div>
                        </td>
                        <td className="border border-slate-300 p-2 font-mono font-semibold text-slate-900">
                          {printTarget.coupon_no || "-"}
                        </td>
                        <td className="border border-slate-300 p-2 text-center font-mono">{printTarget.cut_date || "-"}</td>
                        <td className="border border-slate-300 p-2 text-center font-mono">{printTarget.qty}</td>
                        <td className="border border-slate-300 p-2 text-right font-mono font-bold text-slate-900">
                          {formatCurrency(printTarget.amount)}
                        </td>
                      </tr>
                      <tr className="bg-slate-50 font-bold border-t-2 border-slate-300">
                        <td colSpan={5} className="border border-slate-300 p-2 text-right">จำนวนเงินรวมทั้งสิ้น (Total Amount):</td>
                        <td className="border border-slate-300 p-2 text-right font-mono text-emerald-700 font-bold">
                          {formatCurrency(printTarget.amount)}
                        </td>
                      </tr>
                      <tr className="bg-slate-100 border border-slate-300">
                        <td colSpan={6} className="border border-slate-300 p-2 text-slate-800">
                          <strong>จำนวนเงินตัวอักษร:</strong> <span className="text-slate-700">{thaiBahtText(printTarget.amount)}</span>
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Signatures */}
                  <div className="signatures grid grid-cols-3 gap-10 mt-12 text-center text-[11px] text-slate-700">
                    <div>
                      <div className="sig-line border-b border-dashed border-slate-400 h-9 mb-1.5"></div>
                      <div>ผู้ขอเบิกคูปอง</div>
                      <div className="text-[9px] text-slate-400 mt-0.5">วันที่: ____/____/____</div>
                    </div>
                    <div>
                      <div className="sig-line border-b border-dashed border-slate-400 h-9 mb-1.5"></div>
                      <div>ผู้จ่ายคูปอง / เจ้าหน้าที่</div>
                      <div className="text-[9px] text-slate-400 mt-0.5">วันที่: ____/____/____</div>
                    </div>
                    <div>
                      <div className="sig-line border-b border-dashed border-slate-400 h-9 mb-1.5"></div>
                      <div>ผู้จัดการฝ่ายขาย / ผู้อนุมัติ</div>
                      <div className="text-[9px] text-slate-400 mt-0.5">วันที่: ____/____/____</div>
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
