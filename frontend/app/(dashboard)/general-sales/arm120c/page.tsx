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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  FileText,
  AlertTriangle,
  Building2,
  Clock,
  UserCheck,
  Ban,
  Eye,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { printElement } from "@/lib/print-utils"

// AGENTS.md Rule: PAGE_SIZE = 10 according to AS/400 screen standard
const PAGE_SIZE = 10

interface SalesOrderItem {
  seq_no: number
  product_code: string
  product_name: string
  warehouse: string
  order_qty: number
  shipped_qty: number
  balance_qty: number
  unit_price: number
  discount_pct: number
  total_amount: number
  status: string
}

interface SalesOrderHeader {
  CMPOM1: string
  BRNOM1: string
  YAROM1: number
  DCDOM1: string
  ORDOM1: number
  SEQOM1: number
  CNOOM1: string
  ODTOM1: number
  NATOM1: number
  SATOM1: number
  STSOM1: string
  DEPOM1: string | null
  PTYOM1: string | null
  CRTOM1: number | null
  DTLOM1: string | null
  SPROM1: string | null
  ETDOM1: number | null
  ETAOM1: number | null
  CYTOM1: string | null
  CYROM1: number | null
  LSTOM1: number | null
  RE1OM1: string | null
  RE2OM1: string | null
  RE3OM1: string | null
  USROM1: string | null
  APPOM1: string | null
  REJOM1: string | null
  NT1OM1: string | null
  NT2OM1: string | null
  NT3OM1: string | null
  customer_name: string
  customer_address1?: string
  customer_address2?: string
  order_date_formatted?: string
  is_approved?: boolean
  is_cancelled?: boolean
}

interface SalesOrderDetailResponse {
  header: SalesOrderHeader
  items: SalesOrderItem[]
  deliveries: any[]
  total_amount: number
}

interface ApproverOption {
  code: string
  name: string
}

interface RejectReasonOption {
  code: string
  name: string
}

export default function ARM120CPage() {
  const router = useRouter()
  const [orders, setOrders] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // Options from BIKCDE
  const [approverOptions, setApproverOptions] = useState<ApproverOption[]>([])
  const [rejectReasonOptions, setRejectReasonOptions] = useState<RejectReasonOption[]>([])

  // Detail Modal State (F5 / Double click)
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState<SalesOrderDetailResponse | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailTab, setDetailTab] = useState("voucher")

  // Approval Modal Dialog State (SCRN04 / F1)
  const [approveDialogOpen, setApproveDialogOpen] = useState(false)
  const [approveTargetOrderNo, setApproveTargetOrderNo] = useState<number | null>(null)
  const [approveCode, setApproveCode] = useState<"Y" | "N">("Y")
  const [approverUser, setApproverUser] = useState("POS1")
  const [rejectReason, setRejectReason] = useState("01")
  const [note1, setNote1] = useState("")
  const [note2, setNote2] = useState("")
  const [note3, setNote3] = useState("")
  const [submittingApprove, setSubmittingApprove] = useState(false)

  // Cancel Modal Dialog State (SCRN06 / F4)
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false)
  const [cancelTargetOrderNo, setCancelTargetOrderNo] = useState<number | null>(null)
  const [cancelReason, setCancelReason] = useState("01")
  const [cancelUser, setCancelUser] = useState("Admin")
  const [submittingCancel, setSubmittingCancel] = useState(false)

  // Fetch Orders List
  const fetchOrders = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/general-sales/orders", window.location.origin)
      url.searchParams.set("limit", "500")
      if (searchQuery.trim()) {
        url.searchParams.set("search", searchQuery.trim())
      }
      if (statusFilter !== "ALL") {
        url.searchParams.set("status", statusFilter)
      }

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch")
      const data = await res.json()
      setOrders(data.items || [])
    } catch (err) {
      console.error(err)
      setOrders([])
    } finally {
      setLoading(false)
    }
  }, [searchQuery, statusFilter])

  // Fetch BIKCDE Options (Approvers 'AP', Reject reasons 'RS')
  const fetchApprovalOptions = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/general-sales/approval-options")
      if (res.ok) {
        const data = await res.json()
        setApproverOptions(data.approvers || [])
        setRejectReasonOptions(data.reject_reasons || [])
        if (data.approvers?.length > 0) {
          setApproverUser(data.approvers[0].code)
        }
        if (data.reject_reasons?.length > 0) {
          setRejectReason(data.reject_reasons[0].code)
          setCancelReason(data.reject_reasons[0].code)
        }
      }
    } catch (err) {
      console.error("Failed to load approval options", err)
    }
  }, [])

  useEffect(() => {
    fetchOrders()
    fetchApprovalOptions()
  }, [fetchOrders, fetchApprovalOptions])

  useEffect(() => {
    setPage(1)
    setSelectedRowIndex(null)
  }, [searchQuery, statusFilter])

  // Fetch Order Detail
  const handleOpenDetail = async (orderNo: number) => {
    setDetailLoading(true)
    setDetailModalOpen(true)
    setDetailTab("voucher")
    try {
      const res = await fetch(`/api/v1/general-sales/orders/${orderNo}`)
      if (!res.ok) throw new Error("Failed to load order details")
      const data = await res.json()
      setSelectedOrder(data)
    } catch (err: any) {
      console.error(err)
      alert(`ไม่สามารถดึงข้อมูลคำสั่งซื้อได้: ${err.message}`)
      setDetailModalOpen(false)
    } finally {
      setDetailLoading(false)
    }
  }

  // Open Approval Dialog (SCRN04)
  const handleOpenApproveDialog = (orderNo: number) => {
    setApproveTargetOrderNo(orderNo)
    setApproveCode("Y")
    setNote1("")
    setNote2("")
    setNote3("")
    setApproveDialogOpen(true)
  }

  // Submit Approval (SCRN04)
  const handleSubmitApprove = async () => {
    if (!approveTargetOrderNo) return
    setSubmittingApprove(true)
    try {
      const payload = {
        approved_by: approverUser,
        approve_code: approveCode,
        reject_reason: approveCode === "N" ? rejectReason : null,
        note1: note1.trim() || null,
        note2: note2.trim() || null,
        note3: note3.trim() || null,
      }

      const res = await fetch(`/api/v1/general-sales/orders/${approveTargetOrderNo}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const errData = await res.json()
        throw new Error(errData.detail || "Approval failed")
      }

      alert(
        approveCode === "Y"
          ? `อนุมัติคำสั่งซื้อเลขที่ ${approveTargetOrderNo} สำเร็จแล้ว`
          : `บันทึกปฏิเสธคำสั่งซื้อเลขที่ ${approveTargetOrderNo} เรียบร้อยแล้ว`
      )

      setApproveDialogOpen(false)
      fetchOrders()
      if (detailModalOpen && selectedOrder?.header?.ORDOM1 === approveTargetOrderNo) {
        handleOpenDetail(approveTargetOrderNo)
      }
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setSubmittingApprove(false)
    }
  }

  // Open Cancel Dialog (SCRN06)
  const handleOpenCancelDialog = (orderNo: number) => {
    setCancelTargetOrderNo(orderNo)
    setCancelDialogOpen(true)
  }

  // Submit Cancel (SCRN06)
  const handleSubmitCancel = async () => {
    if (!cancelTargetOrderNo) return
    setSubmittingCancel(true)
    try {
      const res = await fetch(`/api/v1/general-sales/orders/${cancelTargetOrderNo}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cancelled_by: cancelUser,
          reason: cancelReason,
        }),
      })

      if (!res.ok) {
        const errData = await res.json()
        throw new Error(errData.detail || "Cancellation failed")
      }

      alert(`ยกเลิกคำสั่งซื้อเลขที่ ${cancelTargetOrderNo} เรียบร้อยแล้ว`)
      setCancelDialogOpen(false)
      fetchOrders()
      if (detailModalOpen && selectedOrder?.header?.ORDOM1 === cancelTargetOrderNo) {
        handleOpenDetail(cancelTargetOrderNo)
      }
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setSubmittingCancel(false)
    }
  }

  // Reprint voucher using printElement (AGENTS.md Section 23 standard)
  const handleReprintVoucher = () => {
    const orderNo = selectedOrder?.header?.ORDOM1 || "ARM120P"
    printElement(
      "printable-area",
      `ใบคำสั่งซื้อจากลูกค้าเลขที่_${orderNo}_ARM120P`
    )
  }

  // Sorting
  const sortedOrders = useMemo(() => {
    return [...orders].sort((a, b) =>
      as400SortCompare(String(a.order_no), String(b.order_no))
    )
  }, [orders])

  // Pagination
  const totalPages = Math.max(1, Math.ceil(sortedOrders.length / PAGE_SIZE))
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sortedOrders.slice(start, start + PAGE_SIZE)
  }, [sortedOrders, page])

  // Counts & Totals
  const summaryCounts = useMemo(() => {
    let approved = 0
    let pending = 0
    let cancelled = 0
    let totalAmt = 0

    orders.forEach((o) => {
      totalAmt += o.total_amount || 0
      if (o.is_approved) approved++
      else if (o.is_cancelled) cancelled++
      else pending++
    })

    return { approved, pending, cancelled, totalAmt }
  }, [orders])

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (approveDialogOpen) {
          setApproveDialogOpen(false)
        } else if (cancelDialogOpen) {
          setCancelDialogOpen(false)
        } else if (detailModalOpen) {
          setDetailModalOpen(false)
        } else {
          router.push("/general-sales")
        }
      } else if (e.key === "F1") {
        e.preventDefault()
        if (detailModalOpen && selectedOrder?.header?.ORDOM1 && !selectedOrder.header.is_approved) {
          handleOpenApproveDialog(selectedOrder.header.ORDOM1)
        } else if (selectedRowIndex !== null && paginatedOrders[selectedRowIndex]) {
          const ord = paginatedOrders[selectedRowIndex]
          if (!ord.is_approved && !ord.is_cancelled) {
            handleOpenApproveDialog(ord.order_no)
          }
        }
      } else if (e.key === "F2") {
        e.preventDefault()
        if (detailModalOpen) {
          handleReprintVoucher()
        } else if (selectedRowIndex !== null && paginatedOrders[selectedRowIndex]) {
          handleOpenDetail(paginatedOrders[selectedRowIndex].order_no)
        }
      } else if (e.key === "F4") {
        e.preventDefault()
        if (detailModalOpen && selectedOrder?.header?.ORDOM1 && !selectedOrder.header.is_cancelled) {
          handleOpenCancelDialog(selectedOrder.header.ORDOM1)
        } else if (selectedRowIndex !== null && paginatedOrders[selectedRowIndex]) {
          const ord = paginatedOrders[selectedRowIndex]
          if (!ord.is_cancelled) {
            handleOpenCancelDialog(ord.order_no)
          }
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedRowIndex !== null && paginatedOrders[selectedRowIndex]) {
          handleOpenDetail(paginatedOrders[selectedRowIndex].order_no)
        }
      } else if (e.key === "F10") {
        e.preventDefault()
        fetchOrders()
      } else if (e.key === "ArrowDown") {
        if (!detailModalOpen && !approveDialogOpen && !cancelDialogOpen) {
          e.preventDefault()
          setSelectedRowIndex((prev) => {
            if (prev === null) return 0
            return Math.min(prev + 1, paginatedOrders.length - 1)
          })
        }
      } else if (e.key === "ArrowUp") {
        if (!detailModalOpen && !approveDialogOpen && !cancelDialogOpen) {
          e.preventDefault()
          setSelectedRowIndex((prev) => {
            if (prev === null) return 0
            return Math.max(prev - 1, 0)
          })
        }
      } else if (e.key === "Enter") {
        if (!detailModalOpen && !approveDialogOpen && !cancelDialogOpen) {
          if (selectedRowIndex !== null && paginatedOrders[selectedRowIndex]) {
            e.preventDefault()
            handleOpenDetail(paginatedOrders[selectedRowIndex].order_no)
          }
        }
      } else if (e.key === "Escape") {
        if (approveDialogOpen) setApproveDialogOpen(false)
        else if (cancelDialogOpen) setCancelDialogOpen(false)
        else if (detailModalOpen) setDetailModalOpen(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    router,
    detailModalOpen,
    approveDialogOpen,
    cancelDialogOpen,
    selectedOrder,
    selectedRowIndex,
    paginatedOrders,
    fetchOrders,
  ])

  // Export to Excel
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "ARM120C",
      reportTitle: "อนุมัติหรือพิมพ์ใหม่หรือยกเลิกใบคำสั่งซื้อจากลูกค้า (Approval / Reprint / Cancel Workflow)",
      params: { "บริษัท": "99 — บ.ระยองอีซูซุเซลส์ จก.", "สาขา": "00 — สนญ.", "สถานะ": statusFilter },
      headers: [
        "ลำดับ",
        "เลขที่คำสั่งซื้อ",
        "วันที่สั่งซื้อ",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "สินค้าหลัก",
        "จำนวนสั่ง",
        "ค้างส่ง",
        "ยอดเงินรวม",
        "สถานะ",
      ],
      rows: sortedOrders.map((o, idx) => [
        idx + 1,
        o.order_no,
        o.order_date_formatted || "-",
        o.customer_code,
        o.customer_name || "-",
        o.product_code || "-",
        o.total_order_qty || 0,
        o.total_balance_qty || 0,
        o.total_amount || 0,
        o.is_approved ? "อนุมัติแล้ว" : o.is_cancelled ? "ยกเลิกแล้ว" : "รออนุมัติ",
      ]),
      summary: {
        "จำนวนคำสั่งซื้อทั้งหมด": `${orders.length} รายการ`,
        "อนุมัติแล้ว": `${summaryCounts.approved} รายการ`,
        "รออนุมัติ": `${summaryCounts.pending} รายการ`,
        "ยกเลิกแล้ว": `${summaryCounts.cancelled} รายการ`,
        "ยอดเงินสุทธิรวม": summaryCounts.totalAmt,
      },
    })
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-background text-foreground">
      {/* Top Header Banner (AS/400 Standard) */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/60 bg-muted/20 shrink-0">
        <div className="flex items-center gap-2">
          <Badge className="font-mono text-xs bg-slate-900 text-white hover:bg-slate-800 shadow-sm">
            ARM120C
          </Badge>
          <span className="font-bold text-sm text-slate-800 dark:text-slate-200">
            อนุมัติหรือพิมพ์ใหม่หรือยกเลิกใบคำสั่งซื้อจากลูกค้า (Approval / Reprint / Cancel)
          </span>
          <span className="text-xs text-muted-foreground hidden md:inline">
            [AS/400: BIKOM1 / BIKOT1]
          </span>
        </div>

        {/* Company & Branch Lock Display Standard */}
        <div className="flex items-center gap-3 text-xs">
          <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 text-slate-700 dark:text-slate-300">
            <Building2 className="h-3 w-3 text-slate-500" />
            <span>99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</span>
            <span className="font-mono text-[10px] text-slate-400">ปี 26</span>
          </div>

          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 text-slate-600 gap-1 border-slate-300"
            onClick={fetchOrders}
            title="รีเฟรชข้อมูล (F10)"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            <span className="hidden sm:inline">รีเฟรช (F10)</span>
          </Button>
        </div>
      </div>

      {/* Filter Row */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border/40 bg-muted/10 shrink-0 text-xs flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="ค้นหาเลขที่คำสั่งซื้อ, ลูกค้า, สินค้า..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") fetchOrders()
            }}
            className="h-7 pl-8 text-xs bg-background"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-7 px-2.5 border border-border rounded text-xs bg-background outline-none font-medium"
        >
          <option value="ALL">สถานะ: ทั้งหมด ({orders.length})</option>
          <option value="PENDING">สถานะ: รออนุมัติ ({summaryCounts.pending})</option>
          <option value="APPROVED">สถานะ: อนุมัติแล้ว ({summaryCounts.approved})</option>
          <option value="CANCELLED">สถานะ: ยกเลิกแล้ว ({summaryCounts.cancelled})</option>
        </select>

        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-3 border-slate-300"
          onClick={fetchOrders}
        >
          ค้นหา (Enter)
        </Button>

        {(searchQuery || statusFilter !== "ALL") && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs px-2 text-muted-foreground"
            onClick={() => {
              setSearchQuery("")
              setStatusFilter("ALL")
            }}
          >
            ล้างตัวกรอง
          </Button>
        )}

        {/* Quick action helper hint */}
        <div className="ml-auto text-[11px] text-muted-foreground hidden lg:flex items-center gap-2">
          <span>💡 ดับเบิลคลิกแถวเพื่อดูรายละเอียด/พิมพ์ใหม่</span>
          <span>•</span>
          <span>F1: อนุมัติ</span>
          <span>•</span>
          <span>F2: พิมพ์ใหม่</span>
          <span>•</span>
          <span>F4: ยกเลิก</span>
          <span>•</span>
          <span>F5: ดูรายละเอียด</span>
        </div>
      </div>

      {/* Main Table */}
      <div className="flex-1 overflow-auto p-2">
        <div className="border border-border rounded overflow-hidden bg-card shadow-sm">
          <Table>
            <TableHeader className="bg-muted/70">
              <TableRow className="h-7 border-b border-border/80">
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-12 text-center">
                  #
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 font-mono">
                  เลขที่คำสั่งซื้อ
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center font-mono">
                  วันที่สั่งซื้อ
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 font-mono">
                  รหัสลูกค้า
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 min-w-[180px]">
                  ชื่อลูกค้า
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 font-mono">
                  รหัสสินค้าหลัก
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-20 text-right">
                  จำนวนสั่ง
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-20 text-right">
                  ค้างส่ง
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 text-right font-mono">
                  ยอดเงินรวม
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center">
                  สถานะ
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-36 text-center">
                  การดำเนินการ
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={11} className="text-center py-12 text-xs text-muted-foreground">
                    <RefreshCw className="h-4 w-4 animate-spin inline-block mr-2" />
                    กำลังโหลดข้อมูลคำสั่งซื้อ...
                  </TableCell>
                </TableRow>
              ) : paginatedOrders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="text-center py-12 text-xs text-muted-foreground">
                    ไม่พบรายการคำสั่งซื้อจากลูกค้าที่ตรงกับเงื่อนไข
                  </TableCell>
                </TableRow>
              ) : (
                paginatedOrders.map((o, idx) => {
                  const globalIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === globalIdx
                  return (
                    <TableRow
                      key={o.order_no}
                      className={cn(
                        "h-8 border-b border-border/40 text-xs transition-colors hover:bg-muted/40 cursor-pointer select-none",
                        isSelected && "bg-blue-50/90 dark:bg-blue-950/40 font-medium ring-1 ring-inset ring-blue-300"
                      )}
                      onClick={() => setSelectedRowIndex(globalIdx)}
                      onDoubleClick={() => handleOpenDetail(o.order_no)}
                      title="ดับเบิลคลิกเพื่อดูรายละเอียดและพิมพ์เอกสาร (Enter)"
                    >
                      <TableCell className="h-8 py-1 px-2.5 text-center text-muted-foreground font-mono text-[11px]">
                        {globalIdx + 1}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                        {o.order_no}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center font-mono text-slate-700">
                        {o.order_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono text-slate-600">
                        {o.customer_code}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 truncate max-w-[220px]" title={o.customer_name}>
                        {o.customer_name}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono text-slate-700">
                        {o.product_code || "-"}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-medium">
                        {Number(o.total_order_qty || 0).toLocaleString()}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-medium text-amber-700">
                        {Number(o.total_balance_qty || 0).toLocaleString()}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-semibold text-slate-800">
                        {formatCurrency(o.total_amount)}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center">
                        <Badge
                          variant={o.is_approved ? "default" : "secondary"}
                          className={cn(
                            "text-[10px] px-1.5 py-0 font-normal",
                            o.is_approved
                              ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                              : o.is_cancelled
                              ? "bg-red-600 hover:bg-red-700 text-white"
                              : "bg-amber-100 text-amber-900 border border-amber-300"
                          )}
                        >
                          {o.is_approved ? "อนุมัติแล้ว" : o.is_cancelled ? "ยกเลิกแล้ว" : "รออนุมัติ"}
                        </Badge>
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2 text-center">
                        <div className="flex items-center justify-center gap-1">
                          {/* Quick Detail / View */}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 w-6 p-0 text-slate-600 hover:text-blue-600"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenDetail(o.order_no)
                            }}
                            title="ดูรายละเอียด (F5)"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>

                          {/* Quick Approve Button */}
                          {!o.is_approved && !o.is_cancelled && (
                            <Button
                              size="sm"
                              variant="default"
                              className="h-6 text-[10px] px-2 bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenApproveDialog(o.order_no)
                              }}
                              title="อนุมัติคำสั่งซื้อ (F1)"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              อนุมัติ
                            </Button>
                          )}

                          {/* Quick Cancel Button */}
                          {!o.is_cancelled && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 text-[10px] px-1.5 text-red-600 hover:bg-red-50 border-red-200 gap-0.5"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenCancelDialog(o.order_no)
                              }}
                              title="ยกเลิกคำสั่งซื้อ (F4)"
                            >
                              <XCircle className="h-3 w-3" />
                              ยกเลิก
                            </Button>
                          )}

                          {/* Quick Reprint Button */}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 text-[10px] px-1.5 text-slate-600 hover:text-slate-900 gap-0.5"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenDetail(o.order_no)
                            }}
                            title="พิมพ์ใหม่ (F2)"
                          >
                            <Printer className="h-3 w-3 text-slate-500" />
                            พิมพ์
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

      {/* Bottom Sticky Footer */}
      <div className="flex items-center justify-between px-3 py-1.5 border-t border-border/80 bg-muted/40 shrink-0 text-xs select-none">
        <div className="flex items-center gap-3 text-muted-foreground flex-wrap">
          <span>
            รวมทั้งหมด: <strong className="text-foreground font-mono">{orders.length}</strong> รายการ
          </span>
          <span>•</span>
          <span className="text-emerald-700">
            อนุมัติแล้ว: <strong className="font-mono">{summaryCounts.approved}</strong>
          </span>
          <span>•</span>
          <span className="text-amber-700">
            รออนุมัติ: <strong className="font-mono">{summaryCounts.pending}</strong>
          </span>
          <span>•</span>
          <span className="text-red-700">
            ยกเลิกแล้ว: <strong className="font-mono">{summaryCounts.cancelled}</strong>
          </span>
          <span>•</span>
          <span>
            ยอดเงินสุทธิรวม:{" "}
            <strong className="text-emerald-800 font-mono font-semibold">
              {formatCurrency(summaryCounts.totalAmt)}
            </strong>{" "}
            บาท
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-muted-foreground"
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
            className="h-6 w-6 p-0 text-muted-foreground"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-slate-300"
            onClick={() => {
              if (selectedRowIndex !== null && paginatedOrders[selectedRowIndex]) {
                handleOpenDetail(paginatedOrders[selectedRowIndex].order_no)
              } else if (paginatedOrders.length > 0) {
                handleOpenDetail(paginatedOrders[0].order_no)
              } else {
                alert("ไม่มีรายการคำสั่งซื้อสำหรับพิมพ์")
              }
            }}
          >
            <Printer className="h-3.5 w-3.5 text-slate-600" />
            พิมพ์เอกสาร (F2)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50"
            onClick={handleExportExcel}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            ส่งออก Excel (.xlsx)
          </Button>
          <Button
            size="sm"
            variant="default"
            className="h-7 text-xs px-3 gap-1 bg-slate-900 hover:bg-slate-800 text-white"
            onClick={() => router.push("/general-sales")}
          >
            <LogOut className="h-3.5 w-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* Detail & Voucher Preview Modal (SCRN03 / SCRN05 / SCRN07)                 */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto p-4 bg-background text-foreground shadow-2xl">
          <DialogHeader className="border-b pb-2 flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-blue-600" />
              <DialogTitle className="text-sm font-bold">
                ใบคำสั่งซื้อจากลูกค้าเลขที่:{" "}
                <span className="font-mono text-blue-700">
                  {selectedOrder?.header?.ORDOM1 || "กำลังโหลด..."}
                </span>
              </DialogTitle>
              {selectedOrder?.header?.is_approved && (
                <Badge className="bg-emerald-600 text-white text-[10px] ml-2">
                  อนุมัติแล้ว
                </Badge>
              )}
              {selectedOrder?.header?.is_cancelled && (
                <Badge className="bg-red-600 text-white text-[10px] ml-2">
                  ยกเลิกแล้ว
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-2 mr-6">
              {/* Modal Action Buttons */}
              {selectedOrder?.header && !selectedOrder.header.is_approved && !selectedOrder.header.is_cancelled && (
                <Button
                  size="sm"
                  className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                  onClick={() => handleOpenApproveDialog(selectedOrder.header.ORDOM1)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  อนุมัติคำสั่งซื้อ (F1)
                </Button>
              )}

              {selectedOrder?.header && !selectedOrder.header.is_cancelled && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs border-red-300 text-red-700 hover:bg-red-50 gap-1"
                  onClick={() => handleOpenCancelDialog(selectedOrder.header.ORDOM1)}
                >
                  <XCircle className="h-3.5 w-3.5" />
                  ยกเลิกคำสั่งซื้อ (F4)
                </Button>
              )}

              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1 border-slate-300"
                onClick={handleReprintVoucher}
              >
                <Printer className="h-3.5 w-3.5 text-slate-600" />
                พิมพ์ (ARM110P/F2)
              </Button>
            </div>
          </DialogHeader>

          {detailLoading ? (
            <div className="text-center py-12 text-xs text-muted-foreground">
              <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2" />
              กำลังโหลดข้อมูลรายละเอียดคำสั่งซื้อ...
            </div>
          ) : selectedOrder ? (
            <Tabs value={detailTab} onValueChange={setDetailTab} className="w-full mt-2">
              <TabsList className="grid grid-cols-4 h-8 bg-muted/60 p-0.5">
                <TabsTrigger value="voucher" className="text-xs h-7 gap-1">
                  <Printer className="h-3.5 w-3.5" />
                  แบบพิมพ์ (ARM110P)
                </TabsTrigger>
                <TabsTrigger value="header" className="text-xs h-7 gap-1">
                  <Building2 className="h-3.5 w-3.5" />
                  1. ข้อมูลคำสั่งซื้อ
                </TabsTrigger>
                <TabsTrigger value="items" className="text-xs h-7 gap-1">
                  <FileText className="h-3.5 w-3.5" />
                  2. รายการสินค้า ({selectedOrder.items?.length || 0})
                </TabsTrigger>
                <TabsTrigger value="approval" className="text-xs h-7 gap-1">
                  <UserCheck className="h-3.5 w-3.5" />
                  3. ข้อมูลการอนุมัติ / หมายเหตุ
                </TabsTrigger>
              </TabsList>

              {/* ───────────────────────────────────────────────────────────── */}
              {/* TAB 1: Voucher Preview (ARM110P / Printable Area)             */}
              {/* ───────────────────────────────────────────────────────────── */}
              <TabsContent value="voucher" className="pt-3">
                <div
                  id="printable-area"
                  className="p-6 bg-white text-slate-900 border border-slate-300 rounded shadow-sm text-xs font-sans"
                >
                  {/* Company Header */}
                  <div className="text-center border-b border-slate-400 pb-3 mb-3">
                    <div className="text-base font-bold tracking-wide">
                      บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)
                    </div>
                    <div className="text-[11px] text-slate-600">RAYONG ISUZU SALES CO., LTD.</div>
                    <div className="text-sm font-bold mt-2 text-slate-800 underline decoration-slate-400">
                      ใบคำสั่งซื้อจากลูกค้า / CUSTOMER SALES ORDER
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono mt-0.5">แบบฟอร์ม: ARM110P</div>
                  </div>

                  {/* Header Meta Info Box */}
                  <div className="grid grid-cols-2 gap-4 border border-slate-300 p-3 rounded mb-3 bg-slate-50/50">
                    <div className="space-y-1">
                      <div className="flex">
                        <span className="w-24 text-slate-600">เลขที่คำสั่งซื้อ:</span>
                        <strong className="font-mono text-blue-800">{selectedOrder.header.ORDOM1}</strong>
                      </div>
                      <div className="flex">
                        <span className="w-24 text-slate-600">วันที่สั่งซื้อ:</span>
                        <span className="font-mono">{selectedOrder.header.order_date_formatted || "-"}</span>
                      </div>
                      <div className="flex">
                        <span className="w-24 text-slate-600">รหัสลูกค้า:</span>
                        <span className="font-mono font-bold text-red-700">{selectedOrder.header.CNOOM1}</span>
                      </div>
                      <div className="flex">
                        <span className="w-24 text-slate-600">ชื่อลูกค้า:</span>
                        <span className="font-semibold text-slate-900">{selectedOrder.header.customer_name}</span>
                      </div>
                      {selectedOrder.header.customer_address1 && (
                        <div className="flex">
                          <span className="w-24 text-slate-600">ที่อยู่:</span>
                          <span className="text-slate-700 flex-1">
                            {selectedOrder.header.customer_address1} {selectedOrder.header.customer_address2}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="space-y-1">
                      <div className="flex">
                        <span className="w-28 text-slate-600">บริษัท / สาขา:</span>
                        <span>99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สนญ.)</span>
                      </div>
                      <div className="flex">
                        <span className="w-28 text-slate-600">แผนกงาน:</span>
                        <span>{selectedOrder.header.DEPOM1 || "62 — ฝ่ายขายทั่วไป"}</span>
                      </div>
                      <div className="flex">
                        <span className="w-28 text-slate-600">เงื่อนไขชำระเงิน:</span>
                        <span>เครดิต {selectedOrder.header.CRTOM1 || 30} วัน</span>
                      </div>
                      <div className="flex">
                        <span className="w-28 text-slate-600">วิธีการส่งของ:</span>
                        <span>
                          {selectedOrder.header.SPROM1 === "A"
                            ? "ทางอากาศ"
                            : selectedOrder.header.SPROM1 === "S"
                            ? "ทางเรือ"
                            : "รถยนต์ขนส่ง (Land)"}
                        </span>
                      </div>
                      <div className="flex">
                        <span className="w-28 text-slate-600">ผู้บันทึกข้อมูล:</span>
                        <span className="font-mono">{selectedOrder.header.USROM1 || "SYSTEM"}</span>
                      </div>
                    </div>
                  </div>

                  {/* Items Table */}
                  <div className="border border-slate-300 rounded overflow-hidden mb-3">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-100 border-b border-slate-300">
                        <tr className="h-7 text-[11px] text-slate-700">
                          <th className="py-1 px-2 text-center w-10">ลำดับ</th>
                          <th className="py-1 px-2 font-mono w-28">รหัสสินค้า</th>
                          <th className="py-1 px-2">รายการสินค้า</th>
                          <th className="py-1 px-2 text-center w-14 font-mono">คลัง</th>
                          <th className="py-1 px-2 text-right w-16">จำนวน</th>
                          <th className="py-1 px-2 text-right w-16">ค้างส่ง</th>
                          <th className="py-1 px-2 text-right w-24">ราคา/หน่วย</th>
                          <th className="py-1 px-2 text-right w-14">ส่วนลด</th>
                          <th className="py-1 px-2 text-right w-28">จำนวนเงิน</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedOrder.items?.map((it: any, i: number) => (
                          <tr key={i} className="h-7">
                            <td className="py-1 px-2 text-center font-mono text-[11px]">{it.seq_no}</td>
                            <td className="py-1 px-2 font-mono font-medium text-slate-800">{it.product_code}</td>
                            <td className="py-1 px-2">{it.product_name}</td>
                            <td className="py-1 px-2 text-center font-mono">{it.warehouse || "MKS"}</td>
                            <td className="py-1 px-2 text-right font-mono font-medium">{it.order_qty}</td>
                            <td className="py-1 px-2 text-right font-mono text-amber-700">{it.balance_qty}</td>
                            <td className="py-1 px-2 text-right font-mono">{formatCurrency(it.unit_price)}</td>
                            <td className="py-1 px-2 text-right font-mono">
                              {it.discount_pct ? `${it.discount_pct}%` : "-"}
                            </td>
                            <td className="py-1 px-2 text-right font-mono font-semibold">
                              {formatCurrency(it.total_amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Summary & Thai Baht Text */}
                  <div className="grid grid-cols-2 gap-4 border border-slate-300 p-3 rounded mb-4 bg-slate-50/50 summary-container">
                    <div className="flex flex-col justify-center">
                      <span className="text-slate-500 text-[11px] mb-1">จำนวนเงินตัวอักษร:</span>
                      <strong className="text-slate-800 text-xs">
                        ( {thaiBahtText(selectedOrder.total_amount)} )
                      </strong>
                    </div>
                    <div className="space-y-1 text-right">
                      <div className="flex justify-between">
                        <span className="text-slate-600">ยอดเงินรวมทั้งสิ้น:</span>
                        <strong className="font-mono text-base text-emerald-800">
                          {formatCurrency(selectedOrder.total_amount)} บาท
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* 4 Signature Blocks (AGENTS.md Rule 15) */}
                  <div className="grid grid-cols-4 gap-2 pt-6 border-t border-slate-300 text-center text-[11px] signature-container">
                    <div className="space-y-8">
                      <div>ผู้จัดทำ (Prepared By)</div>
                      <div className="border-b border-dotted border-slate-400 mx-4"></div>
                      <div className="text-[10px] text-slate-500">วันที่ ...../...../.....</div>
                    </div>
                    <div className="space-y-8">
                      <div>ผู้ตรวจสอบ (Checked By)</div>
                      <div className="border-b border-dotted border-slate-400 mx-4"></div>
                      <div className="text-[10px] text-slate-500">วันที่ ...../...../.....</div>
                    </div>
                    <div className="space-y-8">
                      <div>ผู้อนุมัติ (Approved By)</div>
                      <div className="border-b border-dotted border-slate-400 mx-4"></div>
                      <div className="text-[10px] text-slate-500">
                        {selectedOrder.header.APPOM1 === "Y"
                          ? `(อนุมัติแล้ว: ${selectedOrder.header.USROM1 || ""})`
                          : "วันที่ ...../...../....."}
                      </div>
                    </div>
                    <div className="space-y-8">
                      <div>ลูกค้า / ผู้รับของ (Customer)</div>
                      <div className="border-b border-dotted border-slate-400 mx-4"></div>
                      <div className="text-[10px] text-slate-500">วันที่ ...../...../.....</div>
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* ───────────────────────────────────────────────────────────── */}
              {/* TAB 2: Order Header Details (SCRN03)                         */}
              {/* ───────────────────────────────────────────────────────────── */}
              <TabsContent value="header" className="pt-3 space-y-3">
                <div className="grid grid-cols-2 gap-3 border p-3 rounded bg-muted/20 text-xs">
                  <div>
                    <label className="text-muted-foreground block mb-0.5">บริษัท</label>
                    <div className="font-medium text-slate-800">99 — บ.ระยองอีซูซุเซลส์ จก.</div>
                  </div>
                  <div>
                    <label className="text-muted-foreground block mb-0.5">สาขา</label>
                    <div className="font-medium text-slate-800">00 — สำนักงานใหญ่</div>
                  </div>
                  <div>
                    <label className="text-muted-foreground block mb-0.5">เลขที่คำสั่งซื้อ</label>
                    <div className="font-mono font-bold text-red-700 dark:text-red-400 text-sm">
                      {selectedOrder.header.ORDOM1}
                    </div>
                  </div>
                  <div>
                    <label className="text-muted-foreground block mb-0.5">วันที่สั่งซื้อ</label>
                    <div className="font-mono">{selectedOrder.header.order_date_formatted || "-"}</div>
                  </div>
                  <div>
                    <label className="text-muted-foreground block mb-0.5">รหัสลูกค้า</label>
                    <div className="font-mono font-bold text-red-700 dark:text-red-400">
                      {selectedOrder.header.CNOOM1}
                    </div>
                  </div>
                  <div>
                    <label className="text-muted-foreground block mb-0.5">ชื่อลูกค้า</label>
                    <div className="font-semibold text-slate-900">{selectedOrder.header.customer_name}</div>
                  </div>
                  <div>
                    <label className="text-muted-foreground block mb-0.5">ประเภทการชำระเงิน</label>
                    <div>{selectedOrder.header.PTYOM1 === "S" ? "เงินสด (Cash)" : "เงินเชื่อ (Credit)"}</div>
                  </div>
                  <div>
                    <label className="text-muted-foreground block mb-0.5">เงื่อนไขเครดิต</label>
                    <div>{selectedOrder.header.CRTOM1 || 30} วัน</div>
                  </div>
                  <div>
                    <label className="text-muted-foreground block mb-0.5">วิธีการจัดส่งสินค้า</label>
                    <div>
                      {selectedOrder.header.SPROM1 === "A"
                        ? "ทางอากาศ"
                        : selectedOrder.header.SPROM1 === "S"
                        ? "ทางเรือ"
                        : "รถยนต์ขนส่ง (Land)"}
                    </div>
                  </div>
                  <div>
                    <label className="text-muted-foreground block mb-0.5">แผนกงาน</label>
                    <div>{selectedOrder.header.DEPOM1 || "62 — ฝ่ายขายทั่วไป"}</div>
                  </div>
                  <div className="col-span-2">
                    <label className="text-muted-foreground block mb-0.5">บันทึกเพิ่มเติม 1 (NAR#1)</label>
                    <div className="p-1.5 bg-background rounded border text-slate-700">
                      {selectedOrder.header.RE1OM1 || "-"}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <label className="text-muted-foreground block mb-0.5">บันทึกเพิ่มเติม 2 (NAR#2)</label>
                    <div className="p-1.5 bg-background rounded border text-slate-700">
                      {selectedOrder.header.RE2OM1 || "-"}
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* ───────────────────────────────────────────────────────────── */}
              {/* TAB 3: Line Items (DSPSFL)                                   */}
              {/* ───────────────────────────────────────────────────────────── */}
              <TabsContent value="items" className="pt-3">
                <div className="border rounded overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/70">
                      <TableRow className="h-7 text-[11px]">
                        <TableHead className="w-10 text-center">ลำดับ</TableHead>
                        <TableHead className="w-28 font-mono">รหัสสินค้า</TableHead>
                        <TableHead>รายการสินค้า</TableHead>
                        <TableHead className="w-16 text-center font-mono">คลัง</TableHead>
                        <TableHead className="w-20 text-right">จำนวนสั่ง</TableHead>
                        <TableHead className="w-20 text-right">ส่งมอบแล้ว</TableHead>
                        <TableHead className="w-20 text-right">ค้างส่ง</TableHead>
                        <TableHead className="w-24 text-right">ราคา/หน่วย</TableHead>
                        <TableHead className="w-16 text-right">ส่วนลด</TableHead>
                        <TableHead className="w-28 text-right font-mono">ยอดเงินสุทธิ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedOrder.items?.map((it: any, i: number) => (
                        <TableRow key={i} className="h-7 text-xs">
                          <TableCell className="text-center font-mono text-[11px]">{it.seq_no}</TableCell>
                          <TableCell className="font-mono font-medium text-slate-800">{it.product_code}</TableCell>
                          <TableCell>{it.product_name}</TableCell>
                          <TableCell className="text-center font-mono">{it.warehouse || "MKS"}</TableCell>
                          <TableCell className="text-right font-mono font-medium">{it.order_qty}</TableCell>
                          <TableCell className="text-right font-mono text-emerald-700">{it.shipped_qty}</TableCell>
                          <TableCell className="text-right font-mono text-amber-700">{it.balance_qty}</TableCell>
                          <TableCell className="text-right font-mono">{formatCurrency(it.unit_price)}</TableCell>
                          <TableCell className="text-right font-mono">
                            {it.discount_pct ? `${it.discount_pct}%` : "-"}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold">
                            {formatCurrency(it.total_amount)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>

              {/* ───────────────────────────────────────────────────────────── */}
              {/* TAB 4: Approval Information / Notes (SCRN04 / SCRN06)         */}
              {/* ───────────────────────────────────────────────────────────── */}
              <TabsContent value="approval" className="pt-3 space-y-3">
                <div className="border p-4 rounded bg-muted/20 space-y-3 text-xs">
                  <div className="flex items-center gap-2 pb-2 border-b">
                    <span className="font-semibold text-slate-800">สถานะการอนุมัติคำสั่งซื้อ:</span>
                    <Badge
                      className={cn(
                        "text-xs px-2 py-0.5",
                        selectedOrder.header.is_approved
                          ? "bg-emerald-600 text-white"
                          : selectedOrder.header.is_cancelled
                          ? "bg-red-600 text-white"
                          : "bg-amber-100 text-amber-900 border border-amber-300"
                      )}
                    >
                      {selectedOrder.header.is_approved
                        ? "อนุมัติแล้ว (Approved)"
                        : selectedOrder.header.is_cancelled
                        ? "ยกเลิกแล้ว (Cancelled)"
                        : "รออนุมัติ (Pending Approval)"}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-muted-foreground block mb-0.5">ผู้อนุมัติ / ดำเนินการ (USROM1):</span>
                      <strong className="font-mono text-slate-800">
                        {selectedOrder.header.USROM1 || "-"}
                      </strong>
                    </div>

                    {selectedOrder.header.REJOM1 && (
                      <div>
                        <span className="text-muted-foreground block mb-0.5">
                          รหัสเหตุผลปฏิเสธ / ยกเลิก (REJOM1):
                        </span>
                        <strong className="font-mono text-red-700">
                          {selectedOrder.header.REJOM1} —{" "}
                          {rejectReasonOptions.find((r) => r.code === selectedOrder.header.REJOM1)?.name || ""}
                        </strong>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 pt-2 border-t">
                    <div>
                      <span className="text-muted-foreground block mb-0.5">บันทึกช่วยจำ 1 (Note 1 - NT1#4):</span>
                      <div className="p-1.5 bg-background rounded border font-mono">
                        {selectedOrder.header.NT1OM1 || "-"}
                      </div>
                    </div>
                    <div>
                      <span className="text-muted-foreground block mb-0.5">บันทึกช่วยจำ 2 (Note 2 - NT2#4):</span>
                      <div className="p-1.5 bg-background rounded border font-mono">
                        {selectedOrder.header.NT2OM1 || "-"}
                      </div>
                    </div>
                    <div>
                      <span className="text-muted-foreground block mb-0.5">บันทึกช่วยจำ 3 (Note 3 - NT3#4):</span>
                      <div className="p-1.5 bg-background rounded border font-mono">
                        {selectedOrder.header.NT3OM1 || "-"}
                      </div>
                    </div>
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          ) : null}

          <DialogFooter className="border-t pt-2 mt-2">
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={() => setDetailModalOpen(false)}
            >
              ปิด (F3 / Esc)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* Approval Dialog Modal (AS/400 SCRN04)                                     */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      <Dialog open={approveDialogOpen} onOpenChange={setApproveDialogOpen}>
        <DialogContent className="max-w-md p-4 bg-background text-foreground shadow-2xl">
          <DialogHeader className="border-b pb-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <DialogTitle className="text-sm font-bold">
                พิจารณาอนุมัติคำสั่งซื้อเลขที่:{" "}
                <span className="font-mono text-blue-700">{approveTargetOrderNo}</span>
              </DialogTitle>
            </div>
            <div className="text-[11px] text-muted-foreground">[AS/400: SCRN04 - APPROVAL/REJECT]</div>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            {/* Approval Decision (APP#4) */}
            <div>
              <label className="font-semibold block mb-1">ผลการพิจารณา (APP#4):</label>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant={approveCode === "Y" ? "default" : "outline"}
                  className={cn(
                    "h-8 text-xs font-medium justify-center",
                    approveCode === "Y" && "bg-emerald-600 hover:bg-emerald-700 text-white"
                  )}
                  onClick={() => setApproveCode("Y")}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                  อนุมัติ (Y - Yes)
                </Button>
                <Button
                  type="button"
                  variant={approveCode === "N" ? "default" : "outline"}
                  className={cn(
                    "h-8 text-xs font-medium justify-center",
                    approveCode === "N" && "bg-red-600 hover:bg-red-700 text-white"
                  )}
                  onClick={() => setApproveCode("N")}
                >
                  <Ban className="h-3.5 w-3.5 mr-1" />
                  ปฏิเสธ (N - No)
                </Button>
              </div>
            </div>

            {/* Approver Selection (BIKCDE 'AP') */}
            <div>
              <label className="font-semibold block mb-1">ผู้มีอำนาจอนุมัติ (Approver Code):</label>
              <select
                value={approverUser}
                onChange={(e) => setApproverUser(e.target.value)}
                className="w-full h-8 px-2 border border-border rounded text-xs bg-background outline-none font-medium"
              >
                {approverOptions.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.code} — {opt.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Reject Reason (REJ#4 - BIKCDE 'RS') if rejected */}
            {approveCode === "N" && (
              <div className="p-2.5 bg-red-50 dark:bg-red-950/30 rounded border border-red-200">
                <label className="font-semibold text-red-800 dark:text-red-400 block mb-1">
                  เหตุผลการปฏิเสธ (Reject Reason Code - REJ#4):
                </label>
                <select
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="w-full h-8 px-2 border border-red-300 rounded text-xs bg-background outline-none font-medium"
                >
                  {rejectReasonOptions.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.code} — {opt.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Notes 1, 2, 3 (NT1#4, NT2#4, NT3#4 max 30) */}
            <div className="space-y-1.5 pt-1">
              <label className="font-semibold text-muted-foreground block">
                บันทึกช่วยจำ (Note Description - NT1/NT2/NT3):
              </label>
              <Input
                placeholder="บันทึกข้อความ 1"
                maxLength={30}
                value={note1}
                onChange={(e) => setNote1(e.target.value)}
                className="h-7 text-xs"
              />
              <Input
                placeholder="บันทึกข้อความ 2"
                maxLength={30}
                value={note2}
                onChange={(e) => setNote2(e.target.value)}
                className="h-7 text-xs"
              />
              <Input
                placeholder="บันทึกข้อความ 3"
                maxLength={30}
                value={note3}
                onChange={(e) => setNote3(e.target.value)}
                className="h-7 text-xs"
              />
            </div>
          </div>

          <DialogFooter className="border-t pt-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={() => setApproveDialogOpen(false)}
              disabled={submittingApprove}
            >
              ยกเลิก (Esc)
            </Button>
            <Button
              size="sm"
              className={cn(
                "text-xs gap-1",
                approveCode === "Y"
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-red-600 hover:bg-red-700 text-white"
              )}
              onClick={handleSubmitApprove}
              disabled={submittingApprove}
            >
              {submittingApprove && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              {approveCode === "Y" ? "ยืนยันการอนุมัติ (Enter)" : "ยืนยันการปฏิเสธ (Enter)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* Cancellation Dialog Modal (AS/400 SCRN06)                                */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <DialogContent className="max-w-md p-4 bg-background text-foreground shadow-2xl">
          <DialogHeader className="border-b pb-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-600" />
              <DialogTitle className="text-sm font-bold text-red-700">
                ยกเลิกใบคำสั่งซื้อเลขที่:{" "}
                <span className="font-mono text-slate-900">{cancelTargetOrderNo}</span>
              </DialogTitle>
            </div>
            <div className="text-[11px] text-muted-foreground">[AS/400: SCRN06 - CANCEL ORDER]</div>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="p-2.5 bg-red-50 dark:bg-red-950/20 border border-red-200 rounded text-red-800 dark:text-red-300">
              ท่านต้องการยกเลิกคำสั่งซื้อนี้ใช่หรือไม่? เมื่อยกเลิกแล้วสถานะเอกสารจะเปลี่ยนเป็นยกเลิก (Cancelled)
            </div>

            <div>
              <label className="font-semibold block mb-1">เหตุผลการยกเลิก (Cancel Reason):</label>
              <select
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full h-8 px-2 border border-border rounded text-xs bg-background outline-none font-medium"
              >
                {rejectReasonOptions.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.code} — {opt.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="font-semibold block mb-1">ผู้บันทึกการยกเลิก:</label>
              <Input
                value={cancelUser}
                onChange={(e) => setCancelUser(e.target.value)}
                className="h-7 text-xs font-mono"
              />
            </div>
          </div>

          <DialogFooter className="border-t pt-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={() => setCancelDialogOpen(false)}
              disabled={submittingCancel}
            >
              ยกเลิก (Esc)
            </Button>
            <Button
              variant="destructive"
              size="sm"
              className="text-xs gap-1"
              onClick={handleSubmitCancel}
              disabled={submittingCancel}
            >
              {submittingCancel && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              ยืนยันการยกเลิกเอกสาร
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
