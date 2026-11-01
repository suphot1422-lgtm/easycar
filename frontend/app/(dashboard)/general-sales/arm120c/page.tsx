"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search,
  RefreshCw,
  Printer,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  FileText,
  Building2,
  ShoppingCart,
  Check,
  UserCheck,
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { formatCurrency, cn, thaiBahtText } from "@/lib/utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { printElement } from "@/lib/print-utils"

const PAGE_SIZE = 10

interface DepartmentItem {
  code: string
  name: string
}

interface ApproverOption {
  code: string
  name: string
}

interface RejectReasonOption {
  code: string
  name: string
}

const DEFAULT_DEPARTMENTS: DepartmentItem[] = [
  { code: "62", name: "ฝ่ายขายทั่วไป" },
  { code: "01", name: "รถยนต์" },
  { code: "02", name: "อะไหล่" },
  { code: "03", name: "บริการรถเล็ก" },
  { code: "04", name: "รถใหญ่" },
  { code: "05", name: "บริการรถใหญ่" },
  { code: "12", name: "แผนกรถใหม่" },
  { code: "19", name: "แผนกอะไหล่" },
  { code: "00", name: "ส่วนกลาง" },
]

export default function ARM120CPage() {
  const router = useRouter()

  // ── View Mode: Full-Width In-Page Switching ("list" <-> "detail") ──
  const [viewMode, setViewMode] = useState<"list" | "detail">("list")
  const [actionTargetMode, setActionTargetMode] = useState<"approve" | "reprint" | "cancel">("approve")

  // ── Screen 1: Filter & Listing State ──
  const [orders, setOrders] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [departmentFilter, setDepartmentFilter] = useState("ALL")
  const [filterDocCode, setFilterDocCode] = useState("101")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [filterAction, setFilterAction] = useState<"ALL" | "APPROVE" | "REPRINT" | "CANCEL">("ALL")
  const [searchQuery, setSearchQuery] = useState("")
  const [departments, setDepartments] = useState<DepartmentItem[]>(DEFAULT_DEPARTMENTS)

  // Pagination & Subfile Selection
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number>(0)

  // ── Screen 2: Full-Width Detail & Approval/Cancel State (SCRN03, SCRN04, SCRN05, SCRN06) ──
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [itemSearchText, setItemSearchText] = useState("")

  // AS/400 SCRN04 Approval Form Fields
  const [approverOptions, setApproverOptions] = useState<ApproverOption[]>([
    { code: "POS1", name: "ผู้จัดการฝ่ายขาย" },
    { code: "ADM1", name: "ผู้อำนวยการสายงานการเงิน" },
    { code: "MGR1", name: "กรรมการผู้จัดการ" },
  ])
  const [rejectReasonOptions, setRejectReasonOptions] = useState<RejectReasonOption[]>([
    { code: "01", name: "วงเงินเครดิตไม่เพียงพอ / เกินกำหนด" },
    { code: "02", name: "สินค้าในคลังไม่เพียงพอจัดส่ง" },
    { code: "03", name: "เงื่อนไขการค้าและส่วนลดไม่ถูกต้อง" },
    { code: "04", name: "เอกสารประกอบคำสั่งซื้อไม่ครบถ้วน" },
  ])
  const [approveCode, setApproveCode] = useState<"Y" | "N">("Y")
  const [approverUser, setApproverUser] = useState("POS1")
  const [rejectReason, setRejectReason] = useState("01")
  const [note1, setNote1] = useState("")
  const [note2, setNote2] = useState("")
  const [note3, setNote3] = useState("")
  const [submittingApprove, setSubmittingApprove] = useState(false)

  // AS/400 SCRN06 Cancel Confirmation Modal
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState("ลูกค้ายกเลิกคำสั่งซื้อ")
  const [submittingCancel, setSubmittingCancel] = useState(false)

  // Print Preview Modal (ARM120P)
  const [printModalOpen, setPrintModalOpen] = useState(false)

  // Load department & approval options
  useEffect(() => {
    fetch("/api/v1/general-sales/lookups/departments")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: DepartmentItem[]) => {
        if (data && data.length > 0) setDepartments(data)
      })
      .catch(() => {})

    fetch("/api/v1/general-sales/approval-options")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.approvers?.length > 0) {
          setApproverOptions(data.approvers)
          setApproverUser(data.approvers[0].code)
        }
        if (data?.reject_reasons?.length > 0) {
          setRejectReasonOptions(data.reject_reasons)
          setRejectReason(data.reject_reasons[0].code)
        }
      })
      .catch(() => {})
  }, [])

  // Fetch Orders
  const fetchOrders = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/general-sales/orders", window.location.origin)
      url.searchParams.set("limit", "500")
      if (filterCompany !== "ALL") url.searchParams.set("company_code", filterCompany)
      if (filterBranch !== "ALL") url.searchParams.set("branch_code", filterBranch)
      if (departmentFilter !== "ALL") url.searchParams.set("department_code", departmentFilter)
      if (statusFilter !== "ALL") url.searchParams.set("status", statusFilter)
      if (filterAction !== "ALL") url.searchParams.set("action_mode", filterAction)
      if (searchQuery.trim()) url.searchParams.set("search", searchQuery.trim())
      if (dateFrom.trim()) url.searchParams.set("date_from", dateFrom.trim())
      if (dateTo.trim()) url.searchParams.set("date_to", dateTo.trim())

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch orders")
      const data = await res.json()
      setOrders(data.items || [])
    } catch (err) {
      console.error(err)
      setOrders([])
    } finally {
      setLoading(false)
    }
  }, [filterCompany, filterBranch, departmentFilter, statusFilter, filterAction, searchQuery, dateFrom, dateTo])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  useEffect(() => {
    setPage(1)
    setSelectedRowIndex(0)
  }, [filterCompany, filterBranch, departmentFilter, statusFilter, filterAction, searchQuery, dateFrom, dateTo])

  // Pagination
  const totalPages = Math.max(1, Math.ceil(orders.length / PAGE_SIZE))
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return orders.slice(start, start + PAGE_SIZE)
  }, [orders, page])

  useEffect(() => {
    if (paginatedOrders.length > 0 && selectedRowIndex >= paginatedOrders.length) {
      setSelectedRowIndex(0)
    }
  }, [paginatedOrders, selectedRowIndex])

  const selectedOrderRow = useMemo(() => {
    if (paginatedOrders.length === 0) return null
    return paginatedOrders[selectedRowIndex] || paginatedOrders[0]
  }, [paginatedOrders, selectedRowIndex])

  const totalAmountSum = useMemo(() => {
    return orders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0)
  }, [orders])

  // Open Full-Width Detail View (Screen 2)
  const handleOpenDetailView = async (
    orderNo: number,
    mode?: "approve" | "reprint" | "cancel"
  ) => {
    setDetailLoading(true)
    try {
      const res = await fetch(`/api/v1/general-sales/orders/${orderNo}`)
      if (!res.ok) throw new Error("Failed to load order details")
      const data = await res.json()
      setSelectedOrder(data)
      const h = data.header || {}
      setApproveCode((h.APPOM1 || "Y").trim() === "N" ? "Y" : "Y")
      setRejectReason((h.REJOM1 || "01").trim() || "01")
      setNote1((h.NT1OM1 || "").trim())
      setNote2((h.NT2OM1 || "").trim())
      setNote3((h.NT3OM1 || "").trim())

      if (mode) {
        setActionTargetMode(mode)
      } else if (filterAction === "CANCEL") {
        setActionTargetMode("cancel")
      } else if (filterAction === "REPRINT") {
        setActionTargetMode("reprint")
      } else if (data.can_approve) {
        setActionTargetMode("approve")
      } else {
        setActionTargetMode("reprint")
      }

      setItemSearchText("")
      setViewMode("detail")
    } catch (e: any) {
      console.error(e)
      alert(`ไม่สามารถดึงข้อมูลใบคำสั่งซื้อได้: ${e.message}`)
    } finally {
      setDetailLoading(false)
    }
  }

  // Submit Approval (AS/400 SCRN04 / F1)
  const handleSubmitApprove = async () => {
    const orderNo = selectedOrder?.header?.ORDOM1
    if (!orderNo) return
    setSubmittingApprove(true)
    try {
      const res = await fetch(`/api/v1/general-sales/orders/${orderNo}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approved_by: approverUser,
          approve_code: approveCode,
          reject_reason: approveCode === "N" ? rejectReason : null,
          note1: note1.trim() || null,
          note2: note2.trim() || null,
          note3: note3.trim() || null,
        }),
      })
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || "ไม่สามารถบันทึกผลการอนุมัติได้")
      }
      await fetchOrders()
      await handleOpenDetailView(orderNo, "reprint")
      alert(
        approveCode === "Y"
          ? `อนุมัติใบคำสั่งซื้อเลขที่ ${orderNo} สำเร็จเรียบร้อยแล้ว`
          : `บันทึกไม่อนุมัติใบคำสั่งซื้อเลขที่ ${orderNo} เรียบร้อยแล้ว`
      )
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setSubmittingApprove(false)
    }
  }

  // Submit Cancel (AS/400 SCRN06 / F4)
  const handleSubmitCancel = async () => {
    const orderNo = selectedOrder?.header?.ORDOM1
    if (!orderNo) return
    setSubmittingCancel(true)
    try {
      const res = await fetch(`/api/v1/general-sales/orders/${orderNo}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cancelled_by: "Admin",
          reason: cancelReason,
        }),
      })
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || "ไม่สามารถยกเลิกใบคำสั่งซื้อได้")
      }
      setCancelDialogOpen(false)
      await fetchOrders()
      setViewMode("list")
      alert(`ยกเลิกใบคำสั่งซื้อเลขที่ ${orderNo} เรียบร้อยแล้ว`)
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setSubmittingCancel(false)
    }
  }

  // Trigger Reprint (AS/400 F2 -> PRTOM1='N' + Open Print Modal)
  const handleReprintOrder = async () => {
    const orderNo = selectedOrder?.header?.ORDOM1
    if (!orderNo) return
    try {
      await fetch(`/api/v1/general-sales/orders/${orderNo}/reprint`, {
        method: "POST",
      })
    } catch {}
    setPrintModalOpen(true)
  }

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (cancelDialogOpen) setCancelDialogOpen(false)
        else if (printModalOpen) setPrintModalOpen(false)
        else if (viewMode === "detail") setViewMode("list")
        else router.push("/general-sales")
        return
      }
      if (e.key === "Escape") {
        if (cancelDialogOpen) setCancelDialogOpen(false)
        else if (printModalOpen) setPrintModalOpen(false)
        else if (viewMode === "detail") setViewMode("list")
        return
      }
      if (cancelDialogOpen || printModalOpen) return

      if (viewMode === "detail") {
        if (e.key === "F1" && selectedOrder?.can_approve) {
          e.preventDefault()
          handleSubmitApprove()
        } else if (e.key === "F2") {
          e.preventDefault()
          handleReprintOrder()
        } else if (e.key === "F4" && selectedOrder?.can_cancel) {
          e.preventDefault()
          setCancelDialogOpen(true)
        }
        return
      }

      // List view navigation
      if (e.key === "ArrowDown") {
        e.preventDefault()
        setSelectedRowIndex((prev) =>
          prev < paginatedOrders.length - 1 ? prev + 1 : prev
        )
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setSelectedRowIndex((prev) => (prev > 0 ? prev - 1 : 0))
      } else if (e.key === "Enter" && selectedOrderRow) {
        const tag = (e.target as HTMLElement)?.tagName
        if (tag !== "INPUT" && tag !== "SELECT") {
          e.preventDefault()
          handleOpenDetailView(selectedOrderRow.order_no)
        }
      } else if (e.key === "F1" && selectedOrderRow?.can_approve) {
        e.preventDefault()
        handleOpenDetailView(selectedOrderRow.order_no, "approve")
      } else if (e.key === "F2" && selectedOrderRow) {
        e.preventDefault()
        handleOpenDetailView(selectedOrderRow.order_no, "reprint")
      } else if (e.key === "F4" && selectedOrderRow?.can_cancel) {
        e.preventDefault()
        handleOpenDetailView(selectedOrderRow.order_no, "cancel")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchOrders()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    viewMode,
    cancelDialogOpen,
    printModalOpen,
    selectedOrder,
    selectedOrderRow,
    paginatedOrders,
    fetchOrders,
    router,
  ])

  const detailTotals = useMemo(() => {
    const tot = Number(selectedOrder?.total_amount) || 0
    const beforeVat =
      selectedOrder?.before_vat !== undefined
        ? Number(selectedOrder.before_vat)
        : Math.round((tot / 1.07) * 100) / 100
    const vat =
      selectedOrder?.vat_amount !== undefined
        ? Number(selectedOrder.vat_amount)
        : Math.round((tot - beforeVat) * 100) / 100
    return { beforeVat, discount: 0, vat, grandTotal: tot }
  }, [selectedOrder])

  const displayedDetailItems = useMemo(() => {
    const items = selectedOrder?.items || []
    if (!itemSearchText.trim()) return items
    const q = itemSearchText.trim().toLowerCase()
    return items.filter(
      (it: any) =>
        (it.product_code || "").toLowerCase().includes(q) ||
        (it.product_name || "").toLowerCase().includes(q)
    )
  }, [selectedOrder, itemSearchText])

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-background text-slate-800 dark:text-slate-200 overflow-hidden select-none">
      {/* ========================================================================= */}
      {/* SCREEN 1: ผังงาน-อนุมัติ/พิมพ์ซ้ำ/ยกเลิกใบคำสั่งซื้อลูกค้า (List View)        */}
      {/* ========================================================================= */}
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          {/* Top Title Banner */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-blue-600/10 text-blue-600 rounded">
                <ShoppingCart className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground tracking-tight">
                    ผังงาน-อนุมัติ/พิมพ์ซ้ำ/ยกเลิกใบคำสั่งซื้อลูกค้า (ARM120C — Approve / Reprint / Cancel SO Workflow)
                  </span>
                  <Badge
                    variant="outline"
                    className="font-mono text-[10px] text-blue-600 bg-blue-500/10 border-blue-500/30"
                  >
                    ARM120C
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{orders.length}</strong> รายการ · ยอดรวมสะสม{" "}
                  <strong className="font-mono text-foreground">{formatCurrency(totalAmountSum)}</strong> บาท
                </div>
              </div>
            </div>

            {/* Quick-Filter Action Mode Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: "ALL", label: "ทั้งหมด" },
                  { key: "APPROVE", label: "รออนุมัติ (F1)" },
                  { key: "REPRINT", label: "พิมพ์ซ้ำ (F2)" },
                  { key: "CANCEL", label: "ยกเลิก (F4)" },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setFilterAction(pill.key)}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer",
                    filterAction === pill.key
                      ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                      : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-blue-50 hover:text-blue-700"
                  )}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {/* 2-Row Filter Panel (APM120 Gold Standard) */}
          <div className="bg-card border-b border-border p-2.5 text-xs shrink-0">
            {/* Row 1: บริษัท, สาขา, แผนก, ประเภทใบสั่งขาย */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 mb-2">
              <div className="flex items-center gap-2">
                <span className="w-16 font-medium text-muted-foreground text-right shrink-0">บริษัท:</span>
                <select
                  value={filterCompany}
                  onChange={(e) => setFilterCompany(e.target.value)}
                  className="flex-1 h-7 bg-background border border-border rounded px-2 text-xs text-foreground"
                >
                  <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
                  <option value="ALL">ทุกบริษัท (ALL)</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">สาขา:</span>
                <select
                  value={filterBranch}
                  onChange={(e) => setFilterBranch(e.target.value)}
                  className="flex-1 h-7 bg-background border border-border rounded px-2 text-xs text-foreground"
                >
                  <option value="00">00 — สำนักงานใหญ่</option>
                  <option value="ALL">ทุกสาขา (ALL)</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">แผนก:</span>
                <select
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  className="flex-1 h-7 bg-background border border-border rounded px-2 text-xs text-foreground"
                >
                  <option value="ALL">ทุกแผนก (ALL)</option>
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="w-24 font-medium text-muted-foreground text-right shrink-0">ประเภทใบสั่งขาย:</span>
                <select
                  value={filterDocCode}
                  onChange={(e) => setFilterDocCode(e.target.value)}
                  className="flex-1 h-7 bg-background border border-border rounded px-2 text-xs text-foreground"
                >
                  <option value="101">101 — ใบคำสั่งซื้อลูกค้า</option>
                </select>
              </div>
            </div>

            {/* Row 2: สถานะเอกสาร, จากวันที่-ถึง, การจัดการ (Action Mode Selector) */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-2 border-t border-border">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <span className="w-20 font-medium text-muted-foreground text-right shrink-0">สถานะเอกสาร:</span>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-7 bg-background border border-border rounded px-2 text-xs text-foreground w-36"
                  >
                    <option value="ALL">-- ทุกสถานะ --</option>
                    <option value="A">ปกติ</option>
                    <option value="I">ยกเลิก</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-medium text-muted-foreground shrink-0">จากวันที่:</span>
                  <div className="w-28">
                    <AS400DatePicker value={dateFrom} onChange={setDateFrom} className="w-full text-xs h-7" />
                  </div>
                  <span className="text-muted-foreground shrink-0">ถึง:</span>
                  <div className="w-28">
                    <AS400DatePicker value={dateTo} onChange={setDateTo} className="w-full text-xs h-7" />
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="relative w-44">
                    <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="h-7 pl-7 text-xs bg-background"
                    />
                  </div>
                </div>
              </div>

              {/* การจัดการ (Action Mode Dropdown matching APM120 Screenshot 2 & 7) */}
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs">การจัดการ:</span>
                <select
                  value={filterAction}
                  onChange={(e) =>
                    setFilterAction(e.target.value as "ALL" | "APPROVE" | "REPRINT" | "CANCEL")
                  }
                  className="h-7 w-44 bg-white dark:bg-slate-900 border border-blue-400 dark:border-blue-600 rounded px-2.5 text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer shadow-xs"
                >
                  <option value="ALL">ทั้งหมด (All Actions)</option>
                  <option value="APPROVE">รออนุมัติ (F1)</option>
                  <option value="REPRINT">พิมพ์ซ้ำ (F2)</option>
                  <option value="CANCEL">ยกเลิก (F4)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Subfile Table Container */}
          <div className="flex-1 overflow-auto min-h-0">
            <Table className="text-xs border-collapse">
              <TableHeader className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-800/95 backdrop-blur-xs border-b">
                <TableRow className="h-8 hover:bg-transparent">
                  <TableHead className="w-12 text-center font-semibold">ลำดับ</TableHead>
                  <TableHead className="w-20 text-center font-semibold">สถานะ</TableHead>
                  <TableHead className="w-28 text-center font-semibold">ประเภทใบสั่งขาย</TableHead>
                  <TableHead className="w-24 text-center font-semibold">เลขที่ใบสั่งขาย</TableHead>
                  <TableHead className="w-20 text-center font-semibold">วันที่</TableHead>
                  <TableHead className="w-24 text-center font-semibold">แผนก</TableHead>
                  <TableHead className="w-24 text-center font-semibold">รหัสลูกค้า</TableHead>
                  <TableHead className="font-semibold">ชื่อลูกค้า</TableHead>
                  <TableHead className="w-16 text-center font-semibold">คลัง</TableHead>
                  <TableHead className="w-24 text-center font-semibold">สถานะส่งของ</TableHead>
                  <TableHead className="w-28 text-right font-semibold">ก่อนภาษี</TableHead>
                  <TableHead className="w-28 text-right font-semibold">หลังภาษี</TableHead>
                  <TableHead className="w-32 text-center font-semibold">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={13} className="text-center py-16 text-xs text-muted-foreground">
                      <RefreshCw className="h-4 w-4 animate-spin inline-block mr-1.5" />
                      กำลังโหลดข้อมูลใบคำสั่งซื้อลูกค้า...
                    </TableCell>
                  </TableRow>
                ) : paginatedOrders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={13} className="text-center py-16 text-xs text-muted-foreground">
                      ไม่พบรายการใบคำสั่งซื้อตามโหมดการจัดการที่เลือก
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedOrders.map((ord, idx) => {
                    const globalIdx = (page - 1) * PAGE_SIZE + idx + 1
                    const isSelected = selectedRowIndex === idx
                    const isCancelled = ord.status === "I" || ord.status === "C" || ord.is_cancelled
                    const deptName =
                      departments.find((d) => d.code === (ord.department_code || "62"))?.name ||
                      ord.department_code ||
                      "ฝ่ายขายทั่วไป"
                    const beforeVat =
                      ord.before_vat !== undefined
                        ? Number(ord.before_vat)
                        : Math.round(((Number(ord.total_amount) || 0) / 1.07) * 100) / 100
                    const afterVat = Number(ord.total_amount) || 0

                    return (
                      <TableRow
                        key={ord.order_no}
                        onClick={() => setSelectedRowIndex(idx)}
                        onDoubleClick={() => handleOpenDetailView(ord.order_no)}
                        title="ดับเบิลคลิกเพื่อดูรายละเอียด / อนุมัติ / พิมพ์ซ้ำ / ขอยกเลิก (Enter)"
                        className={cn(
                          "h-10 border-b border-border/50 cursor-pointer transition-colors",
                          isSelected
                            ? "bg-blue-50/70 dark:bg-blue-950/30 font-medium"
                            : "hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                        )}
                      >
                        <TableCell className="text-center font-mono text-muted-foreground">
                          {globalIdx}
                        </TableCell>

                        {/* Column #2: สถานะ (ปกติ / ยกเลิก) */}
                        <TableCell className="text-center">
                          {isCancelled ? (
                            <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ยกเลิก
                            </span>
                          ) : (
                            <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ปกติ
                            </span>
                          )}
                        </TableCell>

                        <TableCell className="text-center">
                          <span className="px-2 py-0.5 rounded border border-purple-200 bg-purple-50 text-purple-700 text-[10px] font-medium">
                            ใบสั่งขาย (101)
                          </span>
                        </TableCell>

                        <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                          {ord.order_no}
                        </TableCell>

                        <TableCell className="text-center font-mono">
                          {ord.order_date_formatted || "-"}
                        </TableCell>

                        <TableCell className="text-center text-slate-700 dark:text-slate-300">
                          {deptName}
                        </TableCell>

                        <TableCell className="text-center font-mono text-slate-600">
                          {ord.customer_code}
                        </TableCell>

                        <TableCell className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[220px]">
                          {ord.customer_name}
                        </TableCell>

                        <TableCell className="text-center font-mono text-slate-600">
                          {ord.warehouse || "MKS"}
                        </TableCell>

                        <TableCell className="text-center">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded text-[10px] font-semibold border",
                              ord.so_status_label === "ส่งของแล้ว"
                                ? "bg-slate-100 text-slate-700 border-slate-300"
                                : ord.so_status_label === "อนุมัติรอส่ง"
                                ? "bg-blue-50 text-blue-700 border-blue-200"
                                : ord.so_status_label === "ยกเลิก"
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : "bg-amber-50 text-amber-800 border-amber-300"
                            )}
                          >
                            {ord.so_status_label || (ord.is_approved ? "อนุมัติรอส่ง" : "รออนุมัติ")}
                          </span>
                        </TableCell>

                        <TableCell className="text-right font-mono text-slate-700 dark:text-slate-300">
                          {formatCurrency(beforeVat)}
                        </TableCell>

                        <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                          {formatCurrency(afterVat)}
                        </TableCell>

                        <TableCell className="text-center">
                          {filterAction === "CANCEL" || (filterAction === "ALL" && !ord.can_approve && ord.can_cancel) ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenDetailView(ord.order_no, "cancel")
                              }}
                              className="h-6 px-2.5 text-[11px] gap-1 border-red-300 text-red-700 hover:bg-red-50 font-semibold"
                            >
                              <XCircle className="w-3.5 h-3.5" /> ยกเลิก
                            </Button>
                          ) : filterAction === "APPROVE" || (filterAction === "ALL" && ord.can_approve) ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenDetailView(ord.order_no, "approve")
                              }}
                              className="h-6 px-2.5 text-[11px] gap-1 border-emerald-400 text-emerald-700 hover:bg-emerald-50 font-semibold"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> อนุมัติ (F1)
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenDetailView(ord.order_no, "reprint")
                              }}
                              className="h-6 px-2.5 text-[11px] gap-1 border-blue-300 text-blue-700 hover:bg-blue-50 font-semibold"
                            >
                              <Printer className="w-3.5 h-3.5" /> พิมพ์ซ้ำ
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Bottom Bar */}
          <div className="border-t bg-muted/5 shrink-0">
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
              <span className="text-muted-foreground">
                ทั้งหมด: <strong className="text-foreground font-mono">{orders.length}</strong> รายการ (แสดงหน้าละ{" "}
                {PAGE_SIZE} แถว) · ยอดรวมสะสม{" "}
                <strong className="text-slate-800 dark:text-slate-200 font-mono">
                  {formatCurrency(totalAmountSum)}
                </strong>{" "}
                บาท
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-muted-foreground font-mono">
                  หน้า {page} / {totalPages}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-6 w-6 p-0"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="h-6 w-6 p-0"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 px-3 py-2">
              <span className="text-[11px] text-muted-foreground">
                (ดับเบิลคลิกแถวในตารางเพื่อดูข้อมูล / อนุมัติ (F1) / พิมพ์ซ้ำ (F2) / ขอยกเลิก (F4))
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push("/general-sales")}
                className="h-7 text-xs bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 border-slate-300"
              >
                <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SCREEN 2: รายละเอียดใบคำสั่งซื้อลูกค้า (Full-Width Detail / Approve / Cancel) */}
      {/* ========================================================================= */}
      {viewMode === "detail" && selectedOrder && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          {/* Detail Top Bar (APM120 Gold Standard) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-7 text-xs gap-1 border-slate-300"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าเดิม
              </Button>
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                รายละเอียดใบคำสั่งซื้อลูกค้า #{selectedOrder.header?.ORDOM1}
              </span>
              <span className="text-xs text-slate-500 font-mono">[ARM120C]</span>
              {selectedOrder.header?.is_cancelled ? (
                <Badge className="bg-rose-100 text-rose-800 border-rose-300 text-[11px]">
                  ยกเลิก (Cancelled)
                </Badge>
              ) : (
                <Badge className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[11px]">
                  ปกติ (Active)
                </Badge>
              )}
              <Badge
                variant="outline"
                className={cn(
                  "text-[11px]",
                  selectedOrder.header?.is_approved
                    ? "border-blue-300 text-blue-700 bg-blue-50"
                    : "border-amber-300 text-amber-800 bg-amber-50"
                )}
              >
                {selectedOrder.header?.so_status_label ||
                  (selectedOrder.header?.is_approved ? "อนุมัติรอส่ง" : "รออนุมัติ")}
              </Badge>
            </div>

            <div className="flex items-center gap-2">
              {selectedOrder.can_approve && (
                <Button
                  size="sm"
                  disabled={submittingApprove}
                  onClick={handleSubmitApprove}
                  className="h-7 text-xs px-3 bg-emerald-600 hover:bg-emerald-700 text-white gap-1 font-semibold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> บันทึกผลอนุมัติ (F1)
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={handleReprintOrder}
                className="h-7 text-xs gap-1 border-blue-300 text-blue-700 hover:bg-blue-50 font-semibold"
              >
                <Printer className="w-3.5 h-3.5" /> พิมพ์เอกสาร (F2)
              </Button>
              {selectedOrder.can_cancel && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCancelDialogOpen(true)}
                  className="h-7 text-xs gap-1 border-red-300 text-red-700 hover:bg-red-50 font-semibold"
                >
                  <XCircle className="w-3.5 h-3.5" /> ขอยกเลิก (F4)
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push("/general-sales")}
                className="h-7 text-xs border-slate-300"
              >
                ออก (F3)
              </Button>
            </div>
          </div>

          {/* Card 1: ข้อมูลหัวเอกสารและเงื่อนไขการสั่งขาย (Read-only) */}
          <div className="px-3 sm:px-4 pt-2 pb-1 shrink-0">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between pb-1.5 border-b border-slate-200 dark:border-slate-800">
                <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-blue-600" />
                  <span>1. ข้อมูลหัวเอกสารและเงื่อนไขการสั่งขาย (SCRN03 / SCRN05)</span>
                </div>
                <Badge
                  variant="outline"
                  className="text-[11px] font-mono text-blue-600 border-blue-300 bg-blue-50/50"
                >
                  101 — ใบคำสั่งซื้อลูกค้า (Sales Order)
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5">
                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">ประเภทใบสั่งขาย</label>
                  <Input
                    disabled
                    value="101 — ใบคำสั่งซื้อลูกค้า"
                    className="h-7 text-xs bg-slate-50 font-semibold text-slate-900 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">รหัสบริษัท</label>
                  <Input
                    disabled
                    value="99 — บ.ระยองอีซูซุเซลส์ จก."
                    className="h-7 text-xs bg-slate-50 text-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">รหัสสาขา</label>
                  <Input
                    disabled
                    value="00 — สำนักงานใหญ่"
                    className="h-7 text-xs bg-slate-50 text-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">แผนก</label>
                  <Input
                    disabled
                    value={`${selectedOrder.header?.DEPOM1 || "62"} — ฝ่ายขายทั่วไป`}
                    className="h-7 text-xs bg-slate-50 text-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">เลขที่เอกสาร</label>
                  <Input
                    disabled
                    value={selectedOrder.header?.ORDOM1}
                    className="h-7 text-xs font-mono font-bold text-red-700 bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">วันที่ (DD/MM/YY)</label>
                  <Input
                    disabled
                    value={selectedOrder.header?.order_date_formatted || "-"}
                    className="h-7 text-xs font-mono bg-slate-50 text-slate-900 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5">
                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">ลูกค้า / ผู้ซื้อ</label>
                  <div className="flex gap-1.5">
                    <Input
                      disabled
                      value={selectedOrder.header?.CNOOM1}
                      className="h-7 w-28 text-xs font-mono font-bold text-red-700 bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                    <Input
                      disabled
                      value={selectedOrder.header?.customer_name}
                      className="h-7 flex-1 text-xs font-semibold text-slate-800 bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">เงื่อนไขชำระ (วัน)</label>
                  <Input
                    disabled
                    value={selectedOrder.header?.CRTOM1 ?? 30}
                    className="h-7 text-xs font-mono bg-slate-50 text-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">วันครบกำหนดส่ง</label>
                  <Input
                    disabled
                    value={selectedOrder.header?.etd_date_formatted || selectedOrder.header?.order_date_formatted || "-"}
                    className="h-7 text-xs font-mono bg-slate-50 text-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">หมายเหตุ (Note Description)</label>
                  <Input
                    disabled
                    value={selectedOrder.header?.RE1OM1 || "-"}
                    className="h-7 text-xs bg-slate-50 text-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: AS/400 SCRN04 การพิจารณาอนุมัติใบคำสั่งซื้อลูกค้า (Shown when Approvable or Approved) */}
          <div className="px-3 sm:px-4 pb-1 shrink-0">
            <div className="bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 rounded-lg p-2.5 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5 items-end">
                <div className="flex flex-col gap-0.5">
                  <label className="font-semibold text-emerald-900 dark:text-emerald-300 flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5" /> ผลการอนุมัติ (SCRN04)
                  </label>
                  <select
                    value={approveCode}
                    disabled={!selectedOrder.can_approve}
                    onChange={(e) => setApproveCode(e.target.value as "Y" | "N")}
                    className="h-7 bg-white dark:bg-slate-900 border border-emerald-300 rounded px-2 text-xs font-bold text-emerald-800"
                  >
                    <option value="Y">Y — อนุมัติคำสั่งซื้อ (Approve)</option>
                    <option value="N">N — ไม่อนุมัติ / ปฏิเสธ (Reject)</option>
                  </select>
                </div>

                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">ผู้อนุมัติ (Approver)</label>
                  <select
                    value={approverUser}
                    disabled={!selectedOrder.can_approve}
                    onChange={(e) => setApproverUser(e.target.value)}
                    className="h-7 bg-white dark:bg-slate-900 border border-slate-300 rounded px-2 text-xs"
                  >
                    {approverOptions.map((ap) => (
                      <option key={ap.code} value={ap.code}>
                        {ap.code} — {ap.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">เหตุผลไม่อนุมัติ (REJ#4)</label>
                  <select
                    value={rejectReason}
                    disabled={!selectedOrder.can_approve || approveCode === "Y"}
                    onChange={(e) => setRejectReason(e.target.value)}
                    className="h-7 bg-white dark:bg-slate-900 border border-slate-300 rounded px-2 text-xs disabled:opacity-50"
                  >
                    {rejectReasonOptions.map((rs) => (
                      <option key={rs.code} value={rs.code}>
                        {rs.code} — {rs.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">บันทึกผลการพิจารณา (NT1#4)</label>
                  <Input
                    maxLength={30}
                    disabled={!selectedOrder.can_approve}
                    value={note1}
                    onChange={(e) => setNote1(e.target.value)}
                    className="h-7 text-xs bg-white dark:bg-slate-900"
                  />
                </div>

                <div className="flex items-end">
                  {selectedOrder.can_approve ? (
                    <Button
                      size="sm"
                      disabled={submittingApprove}
                      onClick={handleSubmitApprove}
                      className="h-7 w-full text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {submittingApprove ? "กำลังบันทึก..." : "ยืนยันผลอนุมัติ (F1)"}
                    </Button>
                  ) : (
                    <Input
                      disabled
                      value={
                        selectedOrder.header?.is_approved
                          ? "อนุมัติแล้ว (Approved)"
                          : "ไม่สามารถอนุมัติได้"
                      }
                      className="h-7 text-xs font-bold text-red-700 bg-slate-50 text-center [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Card 3: รายการสินค้าในใบสั่งขาย */}
          <div className="flex-1 min-h-0 flex flex-col px-3 sm:px-4 pb-2">
            <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs overflow-hidden">
              <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800 border-b flex items-center justify-between text-xs shrink-0">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 text-blue-600" />
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    2. รายการสินค้าในใบสั่งขาย (Items in Sales Order)
                  </span>
                  <Badge variant="outline" className="font-mono text-xs">
                    {selectedOrder.items?.length || 0} รายการ
                  </Badge>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-600">ค้นหา:</span>
                  <Input
                    value={itemSearchText}
                    onChange={(e) => setItemSearchText(e.target.value)}
                    className="h-7 text-xs w-44 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-auto min-h-0">
                <Table className="text-xs border-collapse">
                  <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b">
                    <TableRow className="h-8 hover:bg-transparent">
                      <TableHead className="w-12 text-center font-semibold">ลำดับ</TableHead>
                      <TableHead className="w-36 font-semibold">รหัสสินค้า</TableHead>
                      <TableHead className="font-semibold">ชื่อสินค้า</TableHead>
                      <TableHead className="w-16 text-center font-semibold">รหัสสี</TableHead>
                      <TableHead className="w-16 text-center font-semibold">คลัง</TableHead>
                      <TableHead className="w-20 text-right font-semibold">จำนวนสั่ง</TableHead>
                      <TableHead className="w-20 text-right font-semibold">ค้างส่ง (BO)</TableHead>
                      <TableHead className="w-28 text-right font-semibold">ราคา/หน่วย</TableHead>
                      <TableHead className="w-28 text-right font-semibold">จำนวนเงิน (บาท)</TableHead>
                      <TableHead className="w-36 font-semibold">คำอธิบายรายการ</TableHead>
                      <TableHead className="w-20 text-center font-semibold">สถานะ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {displayedDetailItems.map((it: any, idx: number) => (
                      <TableRow key={idx} className="h-9 border-b border-border/50">
                        <TableCell className="text-center font-mono text-muted-foreground">
                          {it.seq_no || idx + 1}
                        </TableCell>
                        <TableCell className="font-mono font-bold text-red-700">
                          {it.product_code}
                        </TableCell>
                        <TableCell className="font-semibold text-red-700">
                          {it.product_name}
                        </TableCell>
                        <TableCell className="text-center font-mono">
                          {it.color_code || "-"}
                        </TableCell>
                        <TableCell className="text-center font-mono">
                          {it.warehouse || "MKS"}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold">
                          {it.order_qty}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-amber-700">
                          {it.balance_qty}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {formatCurrency(it.unit_price)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                          {formatCurrency(it.total_amount)}
                        </TableCell>
                        <TableCell className="text-slate-600">{it.ref_note1 || "-"}</TableCell>
                        <TableCell className="text-center">
                          <span className="bg-emerald-50 text-emerald-700 border-emerald-300 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                            ปกติ
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Totals Summary Card */}
              <div className="shrink-0 bg-slate-50 dark:bg-slate-800/60 border-t px-4 py-2">
                <div className="flex flex-col md:flex-row items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-600 text-xs">จำนวนเงินตัวอักษร:</span>
                    <span className="font-bold text-blue-700 dark:text-blue-300 text-xs sm:text-sm">
                      ( {thaiBahtText(detailTotals.grandTotal)} )
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full md:w-auto text-xs">
                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border text-right">
                      <span className="text-[10px] text-slate-500">มูลค่าสินค้าก่อนภาษี</span>
                      <span className="font-mono font-bold text-xs">
                        {formatCurrency(detailTotals.beforeVat)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border text-right">
                      <span className="text-[10px] text-slate-500">ส่วนลด</span>
                      <span className="font-mono font-bold text-xs">0.00</span>
                    </div>
                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border text-right">
                      <span className="text-[10px] text-slate-500">ภาษีมูลค่าเพิ่ม (7%)</span>
                      <span className="font-mono font-bold text-xs">
                        {formatCurrency(detailTotals.vat)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 text-right">
                      <span className="text-[10px] font-bold text-blue-800">รวมเงินทั้งสิ้น</span>
                      <span className="font-mono font-black text-sm text-blue-700">
                        {formatCurrency(detailTotals.grandTotal)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Detail Bottom Bar */}
          <div className="shrink-0 border-t bg-card px-4 py-2 flex items-center justify-between gap-3 text-xs">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewMode("list")}
              className="h-7 text-xs gap-1.5 border-slate-300"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าเดิม
            </Button>

            <div className="text-[11px] text-muted-foreground font-mono hidden sm:block">
              Entry User : {selectedOrder.header?.USROM1 || "Admin"} :{" "}
              {selectedOrder.header?.order_date_formatted || "-"} | Status :{" "}
              {selectedOrder.header?.is_cancelled ? "ยกเลิก (Cancelled)" : "ปกติ (Active)"}
            </div>

            <div className="flex items-center gap-2">
              {actionTargetMode === "cancel" && selectedOrder.can_cancel ? (
                <Button
                  size="sm"
                  onClick={() => setCancelDialogOpen(true)}
                  className="h-7 text-xs px-3 bg-rose-600 hover:bg-rose-700 text-white gap-1 font-semibold"
                >
                  <XCircle className="w-3.5 h-3.5" /> ขอยกเลิก (F4)
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleReprintOrder}
                  className="h-7 text-xs gap-1 border-blue-300 text-blue-700 hover:bg-blue-50 font-semibold"
                >
                  <Printer className="w-3.5 h-3.5" /> พิมพ์เอกสาร
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push("/general-sales")}
                className="h-7 text-xs bg-slate-100 hover:bg-slate-200 border-slate-300"
              >
                ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Cancel Confirmation Dialog (AS/400 SCRN06 / F4) ── */}
      <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <DialogContent
          showClose={false}
          className="max-w-md p-4 bg-background border shadow-2xl rounded-lg text-xs"
        >
          <DialogHeader className="pb-2 border-b">
            <DialogTitle className="text-sm font-bold text-rose-700 flex items-center gap-2">
              <XCircle className="w-4 h-4" />
              ยืนยันการยกเลิกใบคำสั่งซื้อ #{selectedOrder?.header?.ORDOM1} (SCRN06)
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-3">
            <p className="text-slate-600 dark:text-slate-300">
              ระบบตรวจสอบแล้วว่าใบคำสั่งซื้อนี้ยังไม่มีการตัดส่งของ (`BO1OM1 == QO1OM1`) สามารถยกเลิกได้ตามมาตรฐาน AS/400
            </p>
            <div>
              <label className="block font-medium mb-1">ระบุสาเหตุการยกเลิก:</label>
              <Input
                maxLength={30}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="h-7 text-xs"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCancelDialogOpen(false)}
              className="h-7 text-xs"
            >
              ปิด (Esc)
            </Button>
            <Button
              size="sm"
              disabled={submittingCancel}
              onClick={handleSubmitCancel}
              className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white"
            >
              {submittingCancel ? "กำลังยกเลิก..." : "ยืนยันยกเลิก (F4)"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Print Preview Modal (ARM120P) ── */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent
          showClose={false}
          className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-background border shadow-2xl rounded-lg"
        >
          <DialogHeader className="px-4 py-2.5 border-b bg-muted/30 shrink-0">
            <DialogTitle className="text-sm font-semibold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-600" />
                พิมพ์ซ้ำใบคำสั่งซื้อลูกค้าเลขที่:{" "}
                <strong className="font-mono text-blue-700 text-base">
                  {selectedOrder?.header?.ORDOM1}
                </strong>
                <Badge variant="outline" className="font-mono text-[10px]">
                  ARM120P
                </Badge>
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1"
                  onClick={() =>
                    printElement(
                      "printable-area-120",
                      `ใบคำสั่งซื้อลูกค้า_${selectedOrder?.header?.ORDOM1}`
                    )
                  }
                >
                  <Printer className="h-3.5 w-3.5" /> สั่งพิมพ์
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => setPrintModalOpen(false)}
                >
                  ปิด (Esc)
                </Button>
              </div>
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto p-4 bg-slate-100/90">
            {selectedOrder && (
              <div
                id="printable-area-120"
                className="bg-white text-slate-900 p-8 shadow-xl rounded-sm max-w-[210mm] mx-auto text-xs font-sans border border-slate-200"
              >
                <div className="text-center border-b border-slate-400 pb-3 mb-3">
                  <div className="text-base font-bold">
                    บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)
                  </div>
                  <div className="text-sm font-bold mt-1 underline">
                    ใบคำสั่งซื้อจากลูกค้า (พิมพ์ซ้ำ / REPRINT — ARM120P)
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 border border-slate-300 p-3 rounded mb-3">
                  <div>
                    <div>เลขที่คำสั่งซื้อ: <strong>{selectedOrder.header?.ORDOM1}</strong></div>
                    <div>วันที่สั่งซื้อ: {selectedOrder.header?.order_date_formatted}</div>
                    <div>รหัสลูกค้า: <strong>{selectedOrder.header?.CNOOM1}</strong></div>
                    <div>ชื่อลูกค้า: <strong>{selectedOrder.header?.customer_name}</strong></div>
                  </div>
                  <div>
                    <div>บริษัท/สาขา: 99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สนญ.)</div>
                    <div>สถานะอนุมัติ: <strong>{selectedOrder.header?.so_status_label}</strong></div>
                    <div>หมายเหตุอนุมัติ: {selectedOrder.header?.NT1OM1 || "-"}</div>
                  </div>
                </div>
                <table className="w-full text-xs border border-slate-300 mb-3">
                  <thead className="bg-slate-100 border-b border-slate-300">
                    <tr className="h-7">
                      <th className="px-2 text-center">#</th>
                      <th className="px-2 text-left">รหัสสินค้า</th>
                      <th className="px-2 text-left">ชื่อสินค้า</th>
                      <th className="px-2 text-right">จำนวน</th>
                      <th className="px-2 text-right">ราคา/หน่วย</th>
                      <th className="px-2 text-right">จำนวนเงิน</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedOrder.items?.map((it: any, idx: number) => (
                      <tr key={idx} className="h-7 border-b border-slate-200">
                        <td className="px-2 text-center">{it.seq_no}</td>
                        <td className="px-2 font-mono">{it.product_code}</td>
                        <td className="px-2">{it.product_name}</td>
                        <td className="px-2 text-right font-mono">{it.order_qty}</td>
                        <td className="px-2 text-right font-mono">{formatCurrency(it.unit_price)}</td>
                        <td className="px-2 text-right font-mono font-bold">
                          {formatCurrency(it.total_amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="flex justify-between border border-slate-300 p-3 rounded">
                  <strong>( {thaiBahtText(detailTotals.grandTotal)} )</strong>
                  <strong className="font-mono text-base">
                    รวมทั้งสิ้น: {formatCurrency(detailTotals.grandTotal)} บาท
                  </strong>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
