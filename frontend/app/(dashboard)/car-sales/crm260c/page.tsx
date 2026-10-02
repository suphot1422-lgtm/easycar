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
  ShieldCheck,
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
  SlidersHorizontal,
  Check,
  Calendar,
} from "lucide-react"
import { formatCurrency, cn, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

interface AccessoryOrderItem {
  doc_no: number
  order_no: number
  booking_order_no: number
  doc_code: string
  doc_type_name: string
  customer_code: string
  customer_name: string
  company_code: string
  branch_code: string
  department_code: string
  install_date: number
  install_date_formatted: string
  invoice_no: number
  chassis_no: string
  amount: number
  balance: number
  detail: string
  status: string
  status_name: string
}

interface AccessoryLineItem {
  seq: number
  item_code: string
  item_name: string
  qty: number
  unit_cost: number
  line_amount: number
  vendor_code: string
  vendor_name: string
  vendor_address?: string
  item_status: string
  app_code: string
  rej_code: string
  note1: string
  note2: string
  note3: string
}

interface AccessoryOrderDetail {
  doc_no: number
  booking_order_no: number
  doc_code: string
  doc_type_name: string
  customer_code: string
  customer_name: string
  customer_address1?: string
  customer_address2?: string
  company_code: string
  branch_code: string
  department_code: string
  install_date: number
  install_date_formatted: string
  invoice_no: number
  chassis_no: string
  model_code: string
  model_name: string
  color_code: string
  color_name: string
  engine_no: string
  amount: number
  balance: number
  detail: string
  status: string
  status_name?: string
  vendor_code: string
  vendor_name: string
  vendor_address: string
  items: AccessoryLineItem[]
  subtotal: number
  vat_amount: number
  grand_total: number
  app_code?: string
  rej_code?: string
  note1?: string
  note2?: string
  note3?: string
}

interface RejectReason {
  code: string
  name: string
}

const PAGE_SIZE = 12

export default function CRM260CPage() {
  const router = useRouter()

  // Main data state
  const [items, setItems] = useState<AccessoryOrderItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [docTypeFilter, setDocTypeFilter] = useState("ALL") // ALL, 503, 502, 504
  const [statusFilter, setStatusFilter] = useState("ALL") // ALL, A (Pending), P (Approved), C (Cancelled)
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [page, setPage] = useState(1)

  // Selection
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [activeRow, setActiveRow] = useState<AccessoryOrderItem | null>(null)

  // Reject reasons lookup from AS/400 BIKCDE CID='RS'
  const [rejectReasons, setRejectReasons] = useState<RejectReason[]>([])

  // Detail & Approval Modal (SCRN04 / SCRN06 / SCRN07)
  const [openDetailModal, setOpenDetailModal] = useState(false)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [currentDetail, setCurrentDetail] = useState<AccessoryOrderDetail | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)

  // Approval Form Inputs (SCRN04)
  const [approveCode, setApproveCode] = useState<"Y" | "N">("Y")
  const [rejectReason, setRejectReason] = useState("")
  const [note1, setNote1] = useState("")
  const [note2, setNote2] = useState("")
  const [note3, setNote3] = useState("")

  // Cancel Confirmation Dialog (SCRN06)
  const [openCancelConfirm, setOpenCancelConfirm] = useState(false)
  const [cancelTargetNo, setCancelTargetNo] = useState<number | null>(null)
  const [cancelRemarks, setCancelRemarks] = useState("")

  // Print Preview Voucher Modal
  const [openPrintModal, setOpenPrintModal] = useState(false)
  const [printDetail, setPrintDetail] = useState<AccessoryOrderDetail | null>(null)
  const [loadingPrint, setLoadingPrint] = useState(false)

  // Notification Toast state
  const [toastMessage, setToastMessage] = useState<{ text: string; type: "success" | "error" } | null>(null)

  const showToast = useCallback((text: string, type: "success" | "error" = "success") => {
    setToastMessage({ text, type })
    setTimeout(() => setToastMessage(null), 3500)
  }, [])

  // 1. Fetch reject reasons from BIKCDE
  useEffect(() => {
    const fetchReasons = async () => {
      try {
        const res = await fetch("/api/v1/car/lookups/reject-reasons")
        if (res.ok) {
          const data = await res.json()
          setRejectReasons(data)
        }
      } catch (err) {
        console.error("Failed to load reject reasons", err)
      }
    }
    fetchReasons()
  }, [])

  // 2. Fetch list of accessory orders
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.append("limit", "500")
      if (docTypeFilter !== "ALL") params.append("doc_type", docTypeFilter)
      if (statusFilter !== "ALL") params.append("status", statusFilter)
      if (fromDate) params.append("from_date", fromDate)
      if (toDate) params.append("to_date", toDate)
      if (search.trim()) params.append("search", search.trim())

      const res = await fetch(`/api/v1/car/accessories?${params.toString()}`)
      if (!res.ok) throw new Error("Failed to fetch accessories")
      const data = await res.json()
      setItems(data.items || [])
      setPage(1)
      setSelectedIds(new Set())
    } catch (err: any) {
      console.error(err)
      showToast("ไม่สามารถโหลดข้อมูลใบสั่งติดตั้งได้", "error")
    } finally {
      setLoading(false)
    }
  }, [docTypeFilter, statusFilter, fromDate, toDate, search, showToast])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Filtered & Paginated items
  const filteredItems = useMemo(() => {
    return items
  }, [items])

  const totalPages = Math.ceil(filteredItems.length / PAGE_SIZE) || 1
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  const totalAmount = useMemo(() => {
    return filteredItems.reduce((acc, it) => acc + (it.amount || 0), 0)
  }, [filteredItems])

  // Toggle selection
  const handleToggleSelectAll = () => {
    if (selectedIds.size === paginatedItems.length && paginatedItems.length > 0) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(paginatedItems.map((i) => i.doc_no)))
    }
  }

  const handleToggleSelectRow = (docNo: number, e: React.MouseEvent) => {
    e.stopPropagation()
    const next = new Set(selectedIds)
    if (next.has(docNo)) {
      next.delete(docNo)
    } else {
      next.add(docNo)
    }
    setSelectedIds(next)
  }

  // Open detail / approval modal
  const handleOpenDetailModal = async (docNo: number) => {
    setLoadingDetail(true)
    setOpenDetailModal(true)
    try {
      const res = await fetch(`/api/v1/car/accessories/${docNo}`)
      if (!res.ok) throw new Error("Failed to fetch detail")
      const data: AccessoryOrderDetail = await res.json()
      setCurrentDetail(data)

      // Set initial approval fields from record
      setApproveCode(data.app_code === "N" ? "N" : "Y")
      setRejectReason(data.rej_code || "")
      setNote1(data.note1 || "")
      setNote2(data.note2 || "")
      setNote3(data.note3 || "")
    } catch (err) {
      console.error(err)
      showToast("ไม่สามารถเปิดรายละเอียดเอกสารได้", "error")
      setOpenDetailModal(false)
    } finally {
      setLoadingDetail(false)
    }
  }

  // Handle Approve Order (F1)
  const handleApproveOrder = async (orderNo: number) => {
    setIsProcessing(true)
    try {
      const res = await fetch(`/api/v1/car/accessories/${orderNo}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approve_code: approveCode,
          reject_reason: rejectReason || null,
          note1: note1 || null,
          note2: note2 || null,
          note3: note3 || null,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "Approval failed")

      showToast(data.message || `อนุมัติใบสั่งเลขที่ ${orderNo} สำเร็จ`)
      setOpenDetailModal(false)
      fetchData()
    } catch (err: any) {
      console.error(err)
      showToast(err.message || "เกิดข้อผิดพลาดในการอนุมัติ", "error")
    } finally {
      setIsProcessing(false)
    }
  }

  // Handle Cancel Order (F4)
  const handleCancelOrder = async () => {
    if (!cancelTargetNo) return
    setIsProcessing(true)
    try {
      const res = await fetch(`/api/v1/car/accessories/${cancelTargetNo}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: cancelRemarks || null,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "Cancel failed")

      showToast(data.message || `ยกเลิกใบสั่งเลขที่ ${cancelTargetNo} เรียบร้อยแล้ว`)
      setOpenCancelConfirm(false)
      setOpenDetailModal(false)
      fetchData()
    } catch (err: any) {
      console.error(err)
      showToast(err.message || "เกิดข้อผิดพลาดในการยกเลิก", "error")
    } finally {
      setIsProcessing(false)
    }
  }

  // Batch Approve (F1 from Footer)
  const handleBatchApprove = async () => {
    if (selectedIds.size === 0) {
      if (activeRow) {
        handleOpenDetailModal(activeRow.doc_no)
        return
      }
      showToast("กรุณาเลือกรายการที่ต้องการอนุมัติ", "error")
      return
    }

    setIsProcessing(true)
    try {
      const orderNos = Array.from(selectedIds)
      const res = await fetch("/api/v1/car/accessories/batch-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_nos: orderNos,
          action: "APPROVE",
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "Batch approve failed")

      showToast(data.message || `อนุมัติรายการที่เลือกสำเร็จ`)
      fetchData()
    } catch (err: any) {
      console.error(err)
      showToast(err.message || "เกิดข้อผิดพลาดในการอนุมัติกลุ่ม", "error")
    } finally {
      setIsProcessing(false)
    }
  }

  // Batch Cancel (F4 from Footer)
  const handleBatchCancel = async () => {
    if (selectedIds.size === 0) {
      if (activeRow) {
        setCancelTargetNo(activeRow.doc_no)
        setCancelRemarks("")
        setOpenCancelConfirm(true)
        return
      }
      showToast("กรุณาเลือกรายการที่ต้องการยกเลิก", "error")
      return
    }

    if (!confirm(`คุณต้องการยกเลิกรายการที่เลือกจำนวน ${selectedIds.size} รายการใช่หรือไม่?`)) {
      return
    }

    setIsProcessing(true)
    try {
      const orderNos = Array.from(selectedIds)
      const res = await fetch("/api/v1/car/accessories/batch-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_nos: orderNos,
          action: "CANCEL",
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "Batch cancel failed")

      showToast(data.message || `ยกเลิกรายการที่เลือกสำเร็จ`)
      fetchData()
    } catch (err: any) {
      console.error(err)
      showToast(err.message || "เกิดข้อผิดพลาดในการยกเลิกกลุ่ม", "error")
    } finally {
      setIsProcessing(false)
    }
  }

  // Open Print Preview Modal
  const handleOpenPrintModal = async (docNo: number) => {
    setLoadingPrint(true)
    setOpenPrintModal(true)
    try {
      const res = await fetch(`/api/v1/car/accessories/${docNo}`)
      if (!res.ok) throw new Error("Failed to load print data")
      const data = await res.json()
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
    const printContent = document.getElementById("accessory-approval-print-sheet")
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
          <title>CRM260C_${printDetail?.doc_no || "AccessoryOrder"}</title>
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
              padding: 5px 8px;
              font-size: 11px;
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
      reportCode: "CRM260C",
      reportTitle: "รายงานอนุมัติติดตั้งอุปกรณ์ตกแต่ง",
      params: {
        "ประเภทเอกสาร": docTypeFilter,
        "สถานะ": statusFilter,
        "ค้นหา": search || "ทั้งหมด",
      },
      headers: [
        "เลขที่เอกสาร",
        "เลขที่ใบจอง",
        "วันที่ติดตั้ง",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "เลขตัวถัง",
        "ประเภท",
        "รายการอุปกรณ์",
        "มูลค่า (บาท)",
        "สถานะ",
      ],
      rows: items.map((r) => [
        r.doc_no,
        r.booking_order_no,
        r.install_date_formatted,
        r.customer_code,
        r.customer_name,
        r.chassis_no,
        r.doc_type_name,
        r.detail,
        r.amount,
        r.status_name,
      ]),
    })
    showToast("ส่งออกไฟล์ Excel สำเร็จ")
  }

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // F1 = Approve
      if (e.key === "F1") {
        e.preventDefault()
        handleBatchApprove()
      }
      // F4 = Cancel
      else if (e.key === "F4") {
        e.preventDefault()
        handleBatchCancel()
      }
      // F8 = Print
      else if (e.key === "F8") {
        e.preventDefault()
        const target = activeRow || (paginatedItems.length > 0 ? paginatedItems[0] : null)
        if (target) handleOpenPrintModal(target.doc_no)
      }
      // F3 = Exit
      else if (e.key === "F3") {
        e.preventDefault()
        router.push("/car-sales")
      }
      // Enter = Open detail
      else if (e.key === "Enter" && activeRow && !openDetailModal && !openPrintModal && !openCancelConfirm) {
        e.preventDefault()
        handleOpenDetailModal(activeRow.doc_no)
      }
      // Escape = Close modals
      else if (e.key === "Escape") {
        if (openPrintModal) setOpenPrintModal(false)
        else if (openCancelConfirm) setOpenCancelConfirm(false)
        else if (openDetailModal) setOpenDetailModal(false)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [activeRow, paginatedItems, openDetailModal, openPrintModal, openCancelConfirm, router])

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
        {/* Header Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 bg-gradient-to-br from-blue-600 to-indigo-700 text-white rounded-xl shadow-md">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  CRM260C: บันทึก/แก้ไข อนุมัติติดตั้งอุปกรณ์ตกแต่ง
                </h1>
                <Badge
                  variant="outline"
                  className="font-mono text-xs bg-blue-50 text-blue-700 border-blue-200 font-bold"
                >
                  CRM260C
                </Badge>
                <Badge
                  variant="outline"
                  className="font-mono text-xs bg-slate-100 text-slate-700 border-slate-300"
                >
                  ISZLIB/CARSRC/CRM260
                </Badge>
                <Badge
                  variant="secondary"
                  className="text-xs bg-slate-100 text-slate-600 border-slate-200 font-medium"
                >
                  {items.length} รายการ
                </Badge>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                ระบบขายรถยนต์ — ตรวจสอบ อนุมัติ และยกเลิกใบสั่งซื้อ/ใบสั่งติดตั้งอุปกรณ์ตกแต่งรถยนต์ (DSPF: CRM260S | Table: BIKAM4, BIKOM3)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end md:self-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchData}
              disabled={loading}
              className="h-9 px-3 gap-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin text-blue-600")} />
              <span>รีเฟรช</span>
            </Button>
          </div>
        </div>

        {/* Filters Toolbar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[260px] max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onFocus={(e) => e.target.select()}
                className="pl-9 h-9.5 text-xs rounded-xl border-slate-200 bg-slate-50/50 focus:bg-white transition-colors"
              />
            </div>

            {/* Document Type Pills */}
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-800/60 p-1 rounded-xl">
              {[
                { id: "ALL", label: "ทั้งหมด" },
                { id: "503", label: "ใบสั่งซื้อ (P.O.)" },
                { id: "502", label: "ใบสั่งติดตั้ง" },
                { id: "504", label: "ของแถม TIS" },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setDocTypeFilter(t.id)}
                  className={cn(
                    "px-3 py-1.5 text-xs font-semibold rounded-lg transition-all",
                    docTypeFilter === t.id
                      ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Status Pills */}
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-800/60 p-1 rounded-xl">
              {[
                { id: "ALL", label: "ทุกสถานะ" },
                { id: "A", label: "รออนุมัติ", badgeColor: "bg-amber-100 text-amber-800" },
                { id: "P", label: "อนุมัติแล้ว", badgeColor: "bg-emerald-100 text-emerald-800" },
                { id: "C", label: "ยกเลิก", badgeColor: "bg-rose-100 text-rose-800" },
              ].map((s) => (
                <button
                  key={s.id}
                  onClick={() => setStatusFilter(s.id)}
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

            {/* Date Filters */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">วันที่:</span>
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

          {/* Selection Banner if multiple rows checked */}
          {selectedIds.size > 0 && (
            <div className="flex items-center justify-between px-3.5 py-2 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/50 rounded-xl text-xs text-blue-900 dark:text-blue-200 animate-in fade-in duration-200">
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-blue-600" />
                <span>
                  เลือกไว้ <strong>{selectedIds.size}</strong> รายการ
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={handleBatchApprove}
                  disabled={isProcessing}
                  className="h-7.5 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1 rounded-lg"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>อนุมัติที่เลือก</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleBatchCancel}
                  disabled={isProcessing}
                  className="h-7.5 px-3 text-xs border-red-300 text-red-700 hover:bg-red-50 gap-1 rounded-lg"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>ยกเลิกที่เลือก</span>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedIds(new Set())}
                  className="h-7.5 px-2 text-xs text-slate-500 hover:text-slate-800"
                >
                  ล้าง
                </Button>
              </div>
            </div>
          )}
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
                  <TableHead className="w-28 font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    เลขที่เอกสาร
                  </TableHead>
                  <TableHead className="w-24 text-center font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    วันที่ติดตั้ง
                  </TableHead>
                  <TableHead className="w-28 font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    รหัสลูกค้า
                  </TableHead>
                  <TableHead className="min-w-[160px] font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    ชื่อลูกค้า
                  </TableHead>
                  <TableHead className="w-40 font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    เลขตัวถัง/คัสซี
                  </TableHead>
                  <TableHead className="w-32 font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    ประเภทเอกสาร
                  </TableHead>
                  <TableHead className="min-w-[180px] font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    รายการอุปกรณ์ตกแต่ง
                  </TableHead>
                  <TableHead className="w-32 text-right font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    มูลค่า (บาท)
                  </TableHead>
                  <TableHead className="w-28 text-center font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    สถานะอนุมัติ
                  </TableHead>
                  <TableHead className="w-28 text-center font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    จัดการ
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-44 text-center">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
                        <span className="text-xs text-slate-500">กำลังโหลดข้อมูล...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-40 text-center">
                      <div className="flex flex-col items-center justify-center gap-1.5 text-slate-400">
                        <FileText className="w-8 h-8 opacity-40" />
                        <span className="text-xs">ไม่พบข้อมูลตามเงื่อนไขที่เลือก</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedItems.map((row) => {
                    const isSelected = selectedIds.has(row.doc_no)
                    const isActive = activeRow?.doc_no === row.doc_no

                    return (
                      <TableRow
                        key={row.doc_no}
                        onClick={() => setActiveRow(row)}
                        onDoubleClick={() => handleOpenDetailModal(row.doc_no)}
                        className={cn(
                          "cursor-pointer transition-colors text-xs border-b border-slate-100 dark:border-slate-800/60 select-none",
                          isActive
                            ? "bg-blue-50/80 dark:bg-blue-950/40"
                            : isSelected
                            ? "bg-slate-50/90 dark:bg-slate-800/40"
                            : "hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                        )}
                        title="ดับเบิลคลิกเพื่อดูรายละเอียดและอนุมัติ (F1 / Enter)"
                      >
                        <TableCell className="text-center" onClick={(e) => handleToggleSelectRow(row.doc_no, e)}>
                          <input
                            type="checkbox"
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                            checked={isSelected}
                            onChange={() => {}}
                          />
                        </TableCell>

                        {/* Order No */}
                        <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                          {row.doc_no}
                        </TableCell>

                        {/* Install Date */}
                        <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300">
                          {row.install_date_formatted || "-"}
                        </TableCell>

                        {/* Customer Code */}
                        <TableCell className="font-mono text-slate-700 dark:text-slate-300 font-semibold">
                          {row.customer_code}
                        </TableCell>

                        {/* Customer Name */}
                        <TableCell className="font-medium text-slate-900 dark:text-white max-w-[200px] truncate">
                          {row.customer_name}
                        </TableCell>

                        {/* Chassis No */}
                        <TableCell className="font-mono text-slate-700 dark:text-slate-300">
                          {row.chassis_no || "-"}
                        </TableCell>

                        {/* Doc Type Badge */}
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] font-semibold border",
                              row.doc_code === "503"
                                ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                                : row.doc_code === "502"
                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                : "bg-emerald-50 text-emerald-700 border-emerald-200"
                            )}
                          >
                            {row.doc_type_name}
                          </Badge>
                        </TableCell>

                        {/* Detail */}
                        <TableCell className="text-slate-600 dark:text-slate-300 max-w-[220px] truncate font-normal">
                          {row.detail || "-"}
                        </TableCell>

                        {/* Amount */}
                        <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(row.amount)}
                        </TableCell>

                        {/* Status Badge */}
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] font-semibold border",
                              row.status === "P"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : row.status === "C"
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                            )}
                          >
                            {row.status === "P"
                              ? "อนุมัติแล้ว"
                              : row.status === "C"
                              ? "ยกเลิก"
                              : "รออนุมัติ"}
                          </Badge>
                        </TableCell>

                        {/* Actions */}
                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="w-7 h-7 text-blue-600 hover:bg-blue-50"
                              onClick={() => handleOpenDetailModal(row.doc_no)}
                              title="ดูรายละเอียดและอนุมัติ (F1 / Enter)"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="w-7 h-7 text-slate-600 hover:bg-slate-100"
                              onClick={() => handleOpenPrintModal(row.doc_no)}
                              title="พิมพ์ใบสั่ง (F8)"
                            >
                              <Printer className="w-3.5 h-3.5" />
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
      </div>

      {/* Detail & Approval Modal (SCRN04 / SCRN06 / SCRN07) */}
      <Dialog open={openDetailModal} onOpenChange={setOpenDetailModal}>
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto p-0 rounded-2xl border-slate-200 shadow-2xl">
          <DialogHeader className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 sticky top-0 z-10 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-600 text-white rounded-lg">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <DialogTitle className="text-base font-bold text-slate-900 dark:text-white">
                    รายละเอียดและอนุมัติติดตั้งอุปกรณ์ตกแต่ง
                  </DialogTitle>
                  <p className="text-xs text-slate-500 mt-0.5">
                    AS/400 CRM260: SCRN04 Approval & Installation Line Items
                  </p>
                </div>
              </div>

              {currentDetail && (
                <div className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className="font-mono text-xs bg-blue-50 text-blue-700 border-blue-200 font-bold"
                  >
                    เลขที่ {currentDetail.doc_no}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-xs font-semibold border",
                      currentDetail.status === "P"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : currentDetail.status === "C"
                        ? "bg-rose-50 text-rose-700 border-rose-200"
                        : "bg-amber-50 text-amber-800 border-amber-200"
                    )}
                  >
                    {currentDetail.status === "P"
                      ? "อนุมัติแล้ว"
                      : currentDetail.status === "C"
                      ? "ยกเลิก"
                      : "รออนุมัติ"}
                  </Badge>
                </div>
              )}
            </div>
          </DialogHeader>

          {loadingDetail || !currentDetail ? (
            <div className="p-12 text-center flex flex-col items-center justify-center gap-2">
              <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
              <span className="text-xs text-slate-500">กำลังดึงข้อมูลรายละเอียด...</span>
            </div>
          ) : (
            <div className="p-6 space-y-5">
              {/* Header Info Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Card 1: Customer */}
                <div className="p-3.5 bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 rounded-xl space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <User className="w-3.5 h-3.5 text-blue-600" />
                    <span>ข้อมูลลูกค้า</span>
                  </div>
                  <div className="text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-500">รหัสลูกค้า:</span>
                      <span className="font-mono font-bold text-red-700 dark:text-red-400">
                        {currentDetail.customer_code}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">ชื่อลูกค้า:</span>
                      <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[150px]">
                        {currentDetail.customer_name}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {currentDetail.customer_address1 || "-"}
                    </div>
                  </div>
                </div>

                {/* Card 2: Vehicle */}
                <div className="p-3.5 bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 rounded-xl space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <Car className="w-3.5 h-3.5 text-indigo-600" />
                    <span>ข้อมูลรถยนต์</span>
                  </div>
                  <div className="text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-500">เลขตัวถัง:</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {currentDetail.chassis_no || "-"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">รุ่นรถ:</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[150px]">
                        {currentDetail.model_name || "-"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">ใบขอซื้ออ้างอิง:</span>
                      <span className="font-mono text-blue-700">
                        {currentDetail.booking_order_no ? `เลขที่ ${currentDetail.booking_order_no}` : "-"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card 3: Vendor & Order Type */}
                <div className="p-3.5 bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 rounded-xl space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>ผู้รับงาน / อู่ติดตั้ง</span>
                  </div>
                  <div className="text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-500">ประเภท:</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {currentDetail.doc_type_name}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">วันที่ติดตั้ง:</span>
                      <span className="font-mono text-slate-800 dark:text-slate-200">
                        {currentDetail.install_date_formatted}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">ร้านค้า/ผู้จัด:</span>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400 truncate max-w-[150px]">
                        {currentDetail.vendor_name || "-"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Items Subfile (OM3SFL / DSPSFL) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-blue-600" />
                    <span>รายการอุปกรณ์ตกแต่ง (BIKOM3 Subfile)</span>
                  </h3>
                  <span className="text-xs text-slate-500">
                    จำนวน {currentDetail.items.length} รายการ
                  </span>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-100/80 text-slate-700 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-3 text-center w-12">ลำดับ</th>
                        <th className="py-2 px-3 text-left w-28">รหัสอุปกรณ์</th>
                        <th className="py-2 px-3 text-left">รายละเอียดอุปกรณ์ตกแต่ง</th>
                        <th className="py-2 px-3 text-right w-20">จำนวน</th>
                        <th className="py-2 px-3 text-right w-28">ทุน/หน่วย</th>
                        <th className="py-2 px-3 text-right w-32">รวมเป็นเงิน</th>
                        <th className="py-2 px-3 text-center w-20">สถานะ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {currentDetail.items.map((it) => (
                        <tr key={it.seq} className="hover:bg-slate-50/60">
                          <td className="py-2 px-3 text-center font-mono text-slate-500">
                            {it.seq}
                          </td>
                          <td className="py-2 px-3 font-mono font-semibold text-blue-700">
                            {it.item_code}
                          </td>
                          <td className="py-2 px-3 text-slate-800 font-medium">
                            {it.item_name}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">
                            {it.qty}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-600">
                            {formatCurrency(it.unit_cost)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">
                            {formatCurrency(it.line_amount)}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[9px] px-1.5 py-0",
                                it.item_status === "P"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : it.item_status === "C"
                                  ? "bg-rose-50 text-rose-700 border-rose-200"
                                  : "bg-slate-100 text-slate-700"
                              )}
                            >
                              {it.item_status === "P"
                                ? "อนุมัติ"
                                : it.item_status === "C"
                                ? "ยกเลิก"
                                : "ปกติ"}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Amount Box with Thai Text (AMTNAM / AM0N1) */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <div>
                    <span className="text-[11px] text-slate-500">จำนวนเงินตัวอักษร:</span>
                    <p className="text-xs font-semibold text-slate-800 italic mt-0.5">
                      ( {thaiBahtText(currentDetail.amount)} )
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-slate-500">ยอดรวมทั้งสิ้น:</span>
                    <p className="text-base font-bold font-mono text-emerald-700">
                      {formatCurrency(currentDetail.amount)} บาท
                    </p>
                  </div>
                </div>
              </div>

              {/* Approval & Reject Section (SCRN04 Form) */}
              <div className="p-4 bg-blue-50/40 border border-blue-100 rounded-xl space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  <span>ผลการพิจารณาอนุมัติ (SCRN04 Input Controls)</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Approve Code (APP#4) */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      รหัสการอนุมัติ (Y - อนุมัติ / N - ปฏิเสธ)
                    </label>
                    <div className="flex items-center gap-4 pt-1">
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-800">
                        <input
                          type="radio"
                          name="approveCode"
                          checked={approveCode === "Y"}
                          onChange={() => setApproveCode("Y")}
                          className="text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="flex items-center gap-1 text-emerald-700 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> อนุมัติดำเนินการ (Y)
                        </span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-800">
                        <input
                          type="radio"
                          name="approveCode"
                          checked={approveCode === "N"}
                          onChange={() => setApproveCode("N")}
                          className="text-rose-600 focus:ring-rose-500"
                        />
                        <span className="flex items-center gap-1 text-rose-700 font-semibold">
                          <XCircle className="w-3.5 h-3.5" /> ไม่อนุมัติ / รอตรวจสอบ (N)
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* Reject Reason (REJ#4 from BIKCDE CID='RS') */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      รหัสเหตุผลการปฏิเสธ / หมายเหตุผล (Reject Reason)
                    </label>
                    <select
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2.5 bg-white text-slate-800 focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="">-- ไม่ระบุเหตุผล --</option>
                      {rejectReasons.map((r) => (
                        <option key={r.code} value={r.code}>
                          {r.code} — {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Notes Description (NT1#4, NT2#4, NT3#4) */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
                  <div className="space-y-1">
                    <label className="text-[11px] text-slate-600 font-medium">
                      บันทึกเพิ่มเติม 1
                    </label>
                    <Input
                      value={note1}
                      onChange={(e) => setNote1(e.target.value)}
                      maxLength={30}
                      className="h-8.5 text-xs bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-slate-600 font-medium">
                      บันทึกเพิ่มเติม 2
                    </label>
                    <Input
                      value={note2}
                      onChange={(e) => setNote2(e.target.value)}
                      maxLength={30}
                      className="h-8.5 text-xs bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-slate-600 font-medium">
                      บันทึกเพิ่มเติม 3
                    </label>
                    <Input
                      value={note3}
                      onChange={(e) => setNote3(e.target.value)}
                      maxLength={30}
                      className="h-8.5 text-xs bg-white"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="px-6 py-3.5 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between sm:justify-between sticky bottom-0">
            <div className="flex items-center gap-2">
              {currentDetail && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenPrintModal(currentDetail.doc_no)}
                  className="h-8.5 text-xs gap-1.5 text-slate-700"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์ใบสั่ง (F8)</span>
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {currentDetail && currentDetail.status !== "C" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCancelTargetNo(currentDetail.doc_no)
                    setCancelRemarks("")
                    setOpenCancelConfirm(true)
                  }}
                  disabled={isProcessing}
                  className="h-8.5 text-xs border-red-200 text-red-700 hover:bg-red-50 gap-1.5"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>ยกเลิกใบสั่ง (F4)</span>
                </Button>
              )}

              {currentDetail && (
                <Button
                  size="sm"
                  onClick={() => handleApproveOrder(currentDetail.doc_no)}
                  disabled={isProcessing}
                  className="h-8.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 font-semibold px-4"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>บันทึกผลอนุมัติ (F1)</span>
                </Button>
              )}

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setOpenDetailModal(false)}
                className="h-8.5 text-xs text-slate-500"
              >
                ปิด
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Order Confirmation Dialog (SCRN06) */}
      <Dialog open={openCancelConfirm} onOpenChange={setOpenCancelConfirm}>
        <DialogContent className="max-w-md p-6 rounded-2xl border-slate-200 shadow-2xl">
          <DialogHeader>
            <div className="flex items-center gap-2.5 text-red-600">
              <AlertTriangle className="w-5 h-5" />
              <DialogTitle className="text-base font-bold text-slate-900">
                ยืนยันการยกเลิกใบสั่งติดตั้ง (SCRN06)
              </DialogTitle>
            </div>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs text-slate-600">
            <p>
              คุณต้องการยกเลิกใบสั่งเลขที่{" "}
              <strong className="text-slate-900 font-mono text-sm">{cancelTargetNo}</strong>{" "}
              ใช่หรือไม่? เมื่อยกเลิกแล้วระบบจะปรับสถานะเป็น Cancelled และถอนรายการออกจากระบบ
            </p>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">
                เหตุผลการยกเลิก (ถ้ามี)
              </label>
              <Input
                value={cancelRemarks}
                onChange={(e) => setCancelRemarks(e.target.value)}
                maxLength={30}
                className="h-9 text-xs"
              />
            </div>
          </div>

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
              onClick={handleCancelOrder}
              disabled={isProcessing}
              className="h-8.5 text-xs bg-red-600 hover:bg-red-700 text-white font-semibold gap-1.5"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>ยืนยันยกเลิกใบสั่ง</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Print Voucher Modal & Isolated Print Preview */}
      <Dialog open={openPrintModal} onOpenChange={setOpenPrintModal}>
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto p-0 rounded-2xl border-slate-200 shadow-2xl">
          <DialogHeader className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between sticky top-0 z-10">
            <div className="flex items-center gap-2">
              <Printer className="w-5 h-5 text-blue-600" />
              <DialogTitle className="text-base font-bold text-slate-900">
                พิมพ์ใบสั่งซื้อ/ติดตั้งอุปกรณ์ตกแต่ง (CRM251P / CRM260)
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
              {/* Printed Sheet Preview */}
              <div
                id="accessory-approval-print-sheet"
                className="bg-white p-8 rounded-lg shadow-sm border border-slate-200 max-w-2xl mx-auto space-y-5 text-slate-900 font-sans"
              >
                {/* Header */}
                <div className="text-center space-y-1 border-b border-slate-300 pb-4">
                  <h2 className="text-lg font-bold">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                  <p className="text-xs text-slate-600">
                    สำนักงานใหญ่: 88 ถนนสุขุมวิท ต.เนินพระ อ.เมือง จ.ระยอง 21000
                  </p>
                  <h3 className="text-base font-bold text-blue-900 pt-1">
                    {printDetail.doc_type_name}
                  </h3>
                  <div className="flex justify-between text-xs text-slate-600 pt-1 font-mono">
                    <span>เลขที่เอกสาร: <strong>{printDetail.doc_no}</strong></span>
                    <span>วันที่: {printDetail.install_date_formatted}</span>
                  </div>
                </div>

                {/* Two Column Details */}
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1">
                    <p><strong>ผู้รับงาน/อู่:</strong> {printDetail.vendor_name || "-"}</p>
                    <p><strong>ที่อยู่:</strong> {printDetail.vendor_address || "-"}</p>
                    <p><strong>ประเภทงาน:</strong> {printDetail.doc_type_name}</p>
                  </div>
                  <div className="space-y-1">
                    <p><strong>ชื่อลูกค้า:</strong> {printDetail.customer_name}</p>
                    <p><strong>เลขตัวถัง:</strong> <span className="font-mono">{printDetail.chassis_no || "-"}</span></p>
                    <p><strong>รุ่นรถ/สี:</strong> {printDetail.model_name || "-"} / {printDetail.color_name || "-"}</p>
                    <p><strong>ใบขอซื้ออ้างอิง:</strong> {printDetail.booking_order_no ? `เลขที่ ${printDetail.booking_order_no}` : "-"}</p>
                  </div>
                </div>

                {/* Items Table */}
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-300 p-1.5 text-center w-10">ลำดับ</th>
                      <th className="border border-slate-300 p-1.5 text-left w-24">รหัส</th>
                      <th className="border border-slate-300 p-1.5 text-left">รายการอุปกรณ์ตกแต่ง</th>
                      <th className="border border-slate-300 p-1.5 text-right w-14">จำนวน</th>
                      <th className="border border-slate-300 p-1.5 text-right w-24">หน่วยละ</th>
                      <th className="border border-slate-300 p-1.5 text-right w-28">จำนวนเงิน</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printDetail.items.map((it) => (
                      <tr key={it.seq}>
                        <td className="border border-slate-300 p-1.5 text-center font-mono">{it.seq}</td>
                        <td className="border border-slate-300 p-1.5 font-mono">{it.item_code}</td>
                        <td className="border border-slate-300 p-1.5">{it.item_name}</td>
                        <td className="border border-slate-300 p-1.5 text-right font-mono">{it.qty}</td>
                        <td className="border border-slate-300 p-1.5 text-right font-mono">{formatCurrency(it.unit_cost)}</td>
                        <td className="border border-slate-300 p-1.5 text-right font-mono font-bold">{formatCurrency(it.line_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={4} className="border border-slate-300 p-2 text-xs italic">
                        ( {thaiBahtText(printDetail.amount)} )
                      </td>
                      <td className="border border-slate-300 p-2 text-right font-bold text-xs">ยอดรวม:</td>
                      <td className="border border-slate-300 p-2 text-right font-mono font-bold text-sm">
                        {formatCurrency(printDetail.amount)}
                      </td>
                    </tr>
                  </tfoot>
                </table>

                {/* Approval Signature Block */}
                <div className="grid grid-cols-3 gap-6 pt-6 text-center text-xs">
                  <div className="space-y-10">
                    <p className="border-b border-dotted border-slate-400 pb-8"></p>
                    <p>ผู้สั่งทำ / ผู้จัดทำ</p>
                    <p className="text-[10px] text-slate-500">วันที่ ...../...../.....</p>
                  </div>
                  <div className="space-y-10">
                    <p className="border-b border-dotted border-slate-400 pb-8"></p>
                    <p>ผู้ตรวจสอบ / หน.แผนก</p>
                    <p className="text-[10px] text-slate-500">วันที่ ...../...../.....</p>
                  </div>
                  <div className="space-y-10">
                    <p className="border-b border-dotted border-slate-400 pb-8"></p>
                    <p><strong>ผู้อนุมัติการสั่งซื้อ/ติดตั้ง</strong></p>
                    <p className="text-[10px] text-slate-500">วันที่ ...../...../.....</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Sticky Bottom Footer (Strictly Adheres to Image 1 / ICM210C Standard) */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 shadow-lg">
        <div className="max-w-[1700px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Left Metrics */}
          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            <span>
              รวมทั้งสิ้น <strong className="text-slate-900 dark:text-white font-mono">{filteredItems.length}</strong> รายการ
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span>
              มูลค่ารวม{" "}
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

          {/* Center Pagination (NO redundant function key text!) */}
          <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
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

          {/* Right Action Buttons */}
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleBatchApprove}
              disabled={isProcessing}
              className="h-8.5 px-3.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl shadow-xs gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>อนุมัติติดตั้ง (F1)</span>
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={handleBatchCancel}
              disabled={isProcessing}
              className="h-8.5 px-3 text-xs border-red-200 text-red-700 hover:bg-red-50 font-medium rounded-xl gap-1.5"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>ยกเลิกใบสั่ง (F4)</span>
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const target = activeRow || (paginatedItems.length > 0 ? paginatedItems[0] : null)
                if (target) handleOpenPrintModal(target.doc_no)
                else showToast("กรุณาเลือกรายการที่ต้องการพิมพ์", "error")
              }}
              className="h-8.5 px-3 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 rounded-xl gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์ (F8)</span>
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={handleExportExcel}
              className="h-8.5 px-3 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 rounded-xl gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>ส่งออก Excel</span>
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={() => router.push("/car-sales")}
              className="h-8.5 px-3 text-xs text-slate-700 dark:text-slate-200 hover:bg-red-50 hover:text-red-700 rounded-xl gap-1.5 ml-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออก (F3)</span>
            </Button>
          </div>
        </div>
      </footer>
    </div>
  )
}
