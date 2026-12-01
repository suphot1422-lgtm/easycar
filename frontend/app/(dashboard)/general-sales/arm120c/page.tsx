"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Eye,
  Printer,
  RefreshCw,
  XCircle,
} from "lucide-react"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatCurrency, cn } from "@/lib/utils"
import {
  PAGE_SIZE,
  ActionTargetMode,
  FilterActionMode,
  LookupModalType,
  CodeOptionItem,
  ApproverOption,
  RejectReasonOption,
  CustomerLookupItem,
  SalesOrderListItem,
  DEFAULT_COMPANIES,
  DEFAULT_BRANCHES,
  DEFAULT_DEPARTMENTS,
  getTodayFormatted,
  getFirstDayOfMonthFormatted,
  isCompleteOrEmptyDate,
  formatOrderNo6,
  formatCustomerCodeWithHyphen,
} from "./types"
import { Arm120FilterBar } from "./Arm120FilterBar"
import { Arm120DetailView } from "./Arm120DetailView"
import { Arm120LookupModal, Arm120CancelModal } from "./Arm120Modals"
import { Arm120PrintModal } from "./Arm120PrintModal"

export default function ARM120CPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const handleExitProgram = useCallback(() => {
    clearGuard()
    router.push("/general-sales")
  }, [clearGuard, router])

  const [viewMode, setViewMode] = useState<"list" | "detail">("list")
  const [actionTargetMode, setActionTargetMode] = useState<ActionTargetMode>("approve")

  // Screen 1: Filter & Listing State
  const [orders, setOrders] = useState<SalesOrderListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterFiscalYear, setFilterFiscalYear] = useState("ALL")
  const [filterTxnMonth, setFilterTxnMonth] = useState("")
  const [departmentFilter, setDepartmentFilter] = useState("ALL")
  const [filterDocCode, setFilterDocCode] = useState("101")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [approvalStatusFilter, setApprovalStatusFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getFirstDayOfMonthFormatted)
  const [dateTo, setDateTo] = useState(getTodayFormatted)
  const [filterAction, setFilterAction] = useState<FilterActionMode>("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  const [listError, setListError] = useState<string | null>(null)
  const [listSuccess, setListSuccess] = useState<string | null>(null)
  const [listErrorFields, setListErrorFields] = useState<Set<string>>(new Set())

  const [companies, setCompanies] = useState<CodeOptionItem[]>(DEFAULT_COMPANIES)
  const [branches, setBranches] = useState<CodeOptionItem[]>(DEFAULT_BRANCHES)
  const [departments, setDepartments] = useState<CodeOptionItem[]>(DEFAULT_DEPARTMENTS)
  const [fiscalYears, setFiscalYears] = useState<number[]>([26])
  const [accountTypes, setAccountTypes] = useState<CodeOptionItem[]>([])
  const [salesmen, setSalesmen] = useState<CodeOptionItem[]>([])
  const [routes, setRoutes] = useState<CodeOptionItem[]>([])
  const [warehouses, setWarehouses] = useState<CodeOptionItem[]>([])

  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number>(0)

  // Screen 2: Detail & Approval / Cancel State
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [itemSearchText, setItemSearchText] = useState("")
  const [approverOptions, setApproverOptions] = useState<ApproverOption[]>([])
  const [rejectReasonOptions, setRejectReasonOptions] = useState<RejectReasonOption[]>([])
  const [approveCode, setApproveCode] = useState<"Y" | "N">("Y")
  const [approverUser, setApproverUser] = useState("USR7")
  const [rejectReason, setRejectReason] = useState("")
  const [note1, setNote1] = useState("")
  const [note2, setNote2] = useState("")
  const [note3, setNote3] = useState("")
  const [submittingApprove, setSubmittingApprove] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [detailSuccess, setDetailSuccess] = useState<string | null>(null)
  const [detailErrorFields, setDetailErrorFields] = useState<Set<string>>(new Set())
  const [quickJumpOrderNo, setQuickJumpOrderNo] = useState("")

  // Modals State
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState("ลูกค้ายกเลิกคำสั่งซื้อ")
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [submittingCancel, setSubmittingCancel] = useState(false)
  const [printModalOpen, setPrintModalOpen] = useState(false)

  const [lookupType, setLookupType] = useState<LookupModalType>(null)
  const [lookupSearch, setLookupSearch] = useState("")
  const [customerLookupRows, setCustomerLookupRows] = useState<CustomerLookupItem[]>([])
  const [loadingCustomers, setLoadingCustomers] = useState(false)

  const clearListFieldError = useCallback((key: string) => {
    setListErrorFields((prev) => {
      if (!prev.has(key)) return prev
      const next = new Set(prev)
      next.delete(key)
      return next
    })
    setListError(null)
  }, [])

  const clearDetailFieldError = useCallback((key: string) => {
    setDetailErrorFields((prev) => {
      if (!prev.has(key)) return prev
      const next = new Set(prev)
      next.delete(key)
      return next
    })
    setDetailError(null)
  }, [])

  useEffect(() => {
    const cmp = filterCompany && filterCompany !== "ALL" ? filterCompany.trim() : "99"
    fetch(`/api/v1/general-sales/lookups/arm110-options?company_code=${encodeURIComponent(cmp)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return
        if (data.companies?.length > 0) setCompanies(data.companies)
        if (data.branches?.length > 0) setBranches(data.branches)
        if (data.departments?.length > 0) setDepartments(data.departments)
        if (data.account_types?.length > 0) setAccountTypes(data.account_types)
        if (data.salesmen?.length > 0) setSalesmen(data.salesmen)
        if (data.routes?.length > 0) setRoutes(data.routes)
        if (data.warehouses?.length > 0) setWarehouses(data.warehouses)
      })
      .catch(() => {})

    fetch(`/api/v1/general-sales/approval-options?company_code=${encodeURIComponent(cmp)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return
        if (Array.isArray(data.approvers) && data.approvers.length > 0) {
          setApproverOptions(data.approvers)
          setApproverUser((prev) => prev || data.approvers[0].code)
        }
        if (Array.isArray(data.reject_reasons)) {
          setRejectReasonOptions(data.reject_reasons)
        }
        if (Array.isArray(data.fiscal_years) && data.fiscal_years.length > 0) {
          setFiscalYears(data.fiscal_years)
        }
      })
      .catch(() => {})
  }, [filterCompany])

  const fetchOrders = useCallback(async () => {
    if (!isCompleteOrEmptyDate(dateFrom) || !isCompleteOrEmptyDate(dateTo)) return
    setLoading(true)
    setListError(null)
    try {
      const url = new URL("/api/v1/general-sales/orders", window.location.origin)
      url.searchParams.set("limit", "500")
      if (filterCompany.trim() && filterCompany.trim() !== "ALL")
        url.searchParams.set("company_code", filterCompany.trim())
      if (filterBranch.trim() && filterBranch.trim() !== "ALL")
        url.searchParams.set("branch_code", filterBranch.trim())
      if (filterFiscalYear !== "ALL")
        url.searchParams.set("fiscal_year", filterFiscalYear)
      if (/^\d{2}\/\d{2}$/.test(filterTxnMonth.trim()))
        url.searchParams.set("txn_month", filterTxnMonth.trim())
      if (departmentFilter.trim() && departmentFilter.trim() !== "ALL")
        url.searchParams.set("department_code", departmentFilter.trim())
      if (statusFilter !== "ALL") url.searchParams.set("status", statusFilter)
      if (approvalStatusFilter !== "ALL")
        url.searchParams.set("approval_status", approvalStatusFilter)
      if (filterAction !== "ALL" && filterAction !== "INQUIRY")
        url.searchParams.set("action_mode", filterAction)
      if (searchQuery.trim()) url.searchParams.set("search", searchQuery.trim())
      if (dateFrom.trim()) url.searchParams.set("date_from", dateFrom.trim())
      if (dateTo.trim()) url.searchParams.set("date_to", dateTo.trim())

      const res = await fetch(url.toString())
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "ไม่สามารถโหลดรายการใบคำสั่งซื้อลูกค้าได้")
      }
      const data = await res.json()
      setOrders(Array.isArray(data.items) ? data.items : [])
    } catch (err: any) {
      setOrders([])
      setListError(err?.message || "เกิดข้อผิดพลาดในการโหลดรายการใบคำสั่งซื้อลูกค้า")
    } finally {
      setLoading(false)
    }
  }, [
    filterCompany,
    filterBranch,
    filterFiscalYear,
    filterTxnMonth,
    departmentFilter,
    statusFilter,
    approvalStatusFilter,
    filterAction,
    searchQuery,
    dateFrom,
    dateTo,
  ])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  useEffect(() => {
    setPage(1)
    setSelectedRowIndex(0)
  }, [
    filterCompany,
    filterBranch,
    filterFiscalYear,
    filterTxnMonth,
    departmentFilter,
    statusFilter,
    approvalStatusFilter,
    filterAction,
    searchQuery,
    dateFrom,
    dateTo,
  ])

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

  const handleCompanyBlur = useCallback(async () => {
    const v = filterCompany.trim().toUpperCase()
    if (!v || v === "ALL") {
      setFilterCompany("ALL")
      clearListFieldError("company")
      return
    }
    try {
      const res = await fetch(
        `/api/v1/general-sales/check-branch-access?company_code=${encodeURIComponent(v)}&branch_code=ALL`
      )
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        setListErrorFields((prev) => new Set(prev).add("company"))
        setListError(err.detail || `ไม่พบรหัสบริษัท '${v}' ในระบบ`)
      } else {
        clearListFieldError("company")
      }
    } catch {}
  }, [filterCompany, clearListFieldError])

  const handleBranchBlur = useCallback(async () => {
    const v = filterBranch.trim().toUpperCase()
    if (!v || v === "ALL") {
      setFilterBranch("ALL")
      clearListFieldError("branch")
      return
    }
    const cmp = filterCompany.trim() && filterCompany.trim() !== "ALL" ? filterCompany.trim() : "99"
    try {
      const res = await fetch(
        `/api/v1/general-sales/check-branch-access?company_code=${encodeURIComponent(cmp)}&branch_code=${encodeURIComponent(v)}`
      )
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        setListErrorFields((prev) => new Set(prev).add("branch"))
        setListError(err.detail || `ไม่พบรหัสสาขา '${v}' ในระบบ`)
      } else {
        clearListFieldError("branch")
      }
    } catch {}
  }, [filterBranch, filterCompany, clearListFieldError])

  const handleDepartmentBlur = useCallback(() => {
    const v = departmentFilter.trim().toUpperCase()
    if (!v || v === "ALL") {
      setDepartmentFilter("ALL")
      clearListFieldError("department")
      return
    }
    if (!departments.some((d) => d.code === v)) {
      setListErrorFields((prev) => new Set(prev).add("department"))
      setListError(`ไม่พบรหัสแผนก '${v}' ในระบบ`)
    } else {
      clearListFieldError("department")
    }
  }, [departmentFilter, departments, clearListFieldError])

  const handleRejectReasonBlur = useCallback(() => {
    if (approveCode !== "N") {
      clearDetailFieldError("reject_reason")
      return
    }
    const code = rejectReason.trim()
    if (!code) {
      setDetailErrorFields((prev) => new Set(prev).add("reject_reason"))
      setDetailError("กรุณาระบุรหัสเหตุผลไม่อนุมัติ")
      return
    }
    const found = rejectReasonOptions.some((r) => r.code === code)
    if (!found) {
      setDetailErrorFields((prev) => new Set(prev).add("reject_reason"))
      setDetailError(`ไม่พบรหัสเหตุผลไม่อนุมัติ '${code}' ที่ใช้งานอยู่ในระบบ`)
    } else {
      clearDetailFieldError("reject_reason")
    }
  }, [approveCode, rejectReason, rejectReasonOptions, clearDetailFieldError])

  const handleOpenLookup = useCallback(
    async (type: Exclude<LookupModalType, null>) => {
      setLookupSearch("")
      setLookupType(type)
    },
    []
  )

  // Live Server Search สำหรับค้นหาลูกค้าใน ARM120C (AGENTS.md #60)
  useEffect(() => {
    if (lookupType !== "CUSTOMER") return
    const q = lookupSearch.trim()
    const timer = setTimeout(async () => {
      setLoadingCustomers(true)
      try {
        const cmp = filterCompany !== "ALL" ? filterCompany : "99"
        const url = q
          ? `/api/v1/general-sales/lookups/customers?company_code=${encodeURIComponent(cmp)}&search=${encodeURIComponent(q)}&limit=200`
          : `/api/v1/general-sales/lookups/customers?company_code=${encodeURIComponent(cmp)}&limit=200`
        const res = await fetch(url)
        if (res.ok) {
          const rows = await res.json()
          setCustomerLookupRows(Array.isArray(rows) ? rows : [])
        }
      } finally {
        setLoadingCustomers(false)
      }
    }, 150)
    return () => clearTimeout(timer)
  }, [lookupType, lookupSearch, filterCompany])

  const handleOpenDetailView = useCallback(
    async (
      orderNo: number,
      mode?: ActionTargetMode,
      cmpCode?: string,
      brnCode?: string,
      fiscalYr?: number,
      keepSuccessMsg?: string
    ) => {
      setDetailLoading(true)
      setDetailError(null)
      setDetailSuccess(keepSuccessMsg || null)
      setDetailErrorFields(new Set())
      try {
        const q = new URLSearchParams()
        if (cmpCode) q.set("company_code", cmpCode)
        else if (filterCompany !== "ALL") q.set("company_code", filterCompany)
        if (brnCode) q.set("branch_code", brnCode)
        else if (filterBranch !== "ALL") q.set("branch_code", filterBranch)
        if (fiscalYr !== undefined && fiscalYr !== null)
          q.set("fiscal_year", String(fiscalYr))
        const qs = q.toString()
        const res = await fetch(
          `/api/v1/general-sales/orders/${orderNo}${qs ? `?${qs}` : ""}`
        )
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}))
          throw new Error(
            errBody.detail || `ไม่พบใบคำสั่งซื้อลูกค้าเลขที่ ${formatOrderNo6(orderNo)}`
          )
        }
        const data = await res.json()
        setSelectedOrder(data)
        const h = data.header || {}
        setQuickJumpOrderNo(formatOrderNo6(h.ORDOM1))
        const rejVal = String(h.REJOM1 || "").trim()
        const isRej = String(h.APPOM1 || "").trim() === "N" && Boolean(rejVal)
        setApproveCode(isRej ? "N" : "Y")
        setRejectReason(rejVal)
        setNote1(String(h.NT1OM1 || "").trim())
        setNote2(String(h.NT2OM1 || "").trim())
        setNote3(String(h.NT3OM1 || "").trim())

        if (mode) {
          setActionTargetMode(mode)
        } else if (filterAction === "INQUIRY") {
          setActionTargetMode("inquiry")
        } else if (filterAction === "CANCEL") {
          setActionTargetMode("cancel")
        } else if (filterAction === "REPRINT") {
          setActionTargetMode("reprint")
        } else if (data.can_approve) {
          setActionTargetMode("approve")
        } else if (data.can_reprint) {
          setActionTargetMode("reprint")
        } else {
          setActionTargetMode("inquiry")
        }

        setItemSearchText("")
        setViewMode("detail")
      } catch (e: any) {
        const msg = e?.message || "ไม่สามารถดึงข้อมูลใบคำสั่งซื้อลูกค้าได้"
        if (viewMode === "detail") {
          setDetailErrorFields((prev) => new Set(prev).add("jump_order"))
          setDetailError(msg)
        } else {
          setListError(msg)
        }
      } finally {
        setDetailLoading(false)
      }
    },
    [filterCompany, filterBranch, filterAction, viewMode]
  )

  const handleSubmitApprove = useCallback(async () => {
    const h = selectedOrder?.header
    const orderNo = h?.ORDOM1
    if (!orderNo) return
    setDetailError(null)
    setDetailSuccess(null)
    setDetailErrorFields(new Set())

    if (approveCode === "N") {
      const code = rejectReason.trim()
      if (!code || !rejectReasonOptions.some((r) => r.code === code)) {
        setDetailErrorFields(new Set(["reject_reason"]))
        setDetailError(
          code
            ? `ไม่พบรหัสเหตุผลไม่อนุมัติ '${code}' ที่ใช้งานอยู่ในระบบ`
            : "กรุณาระบุรหัสเหตุผลไม่อนุมัติ"
        )
        return
      }
    }

    setSubmittingApprove(true)
    try {
      const res = await fetch(`/api/v1/general-sales/orders/${orderNo}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approved_by: approverUser,
          approve_code: approveCode,
          reject_reason: approveCode === "N" ? rejectReason.trim() : null,
          note1: note1.trim() || null,
          note2: note2.trim() || null,
          note3: note3.trim() || null,
          company_code: h?.CMPOM1 || "99",
          branch_code: h?.BRNOM1 || "00",
          fiscal_year: h?.YAROM1 ? Number(h.YAROM1) : undefined,
        }),
      })
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || "ไม่สามารถบันทึกผลการพิจารณาอนุมัติได้")
      }
      const successMsg =
        approveCode === "Y"
          ? `อนุมัติใบคำสั่งซื้อลูกค้าเลขที่ ${formatOrderNo6(orderNo)} เรียบร้อยแล้ว`
          : `บันทึกผลการไม่อนุมัติใบคำสั่งซื้อลูกค้าเลขที่ ${formatOrderNo6(orderNo)} เรียบร้อยแล้ว`
      await fetchOrders()
      await handleOpenDetailView(
        Number(orderNo),
        approveCode === "Y" ? "reprint" : "approve",
        h?.CMPOM1,
        h?.BRNOM1,
        h?.YAROM1 ? Number(h.YAROM1) : undefined,
        successMsg
      )
    } catch (err: any) {
      setDetailError(err?.message || "เกิดข้อผิดพลาดในการบันทึกผลการอนุมัติ")
    } finally {
      setSubmittingApprove(false)
    }
  }, [
    selectedOrder,
    approveCode,
    rejectReason,
    rejectReasonOptions,
    approverUser,
    note1,
    note2,
    note3,
    fetchOrders,
    handleOpenDetailView,
  ])

  const handleSubmitCancel = useCallback(async () => {
    const h = selectedOrder?.header
    const orderNo = h?.ORDOM1
    if (!orderNo) return
    setCancelError(null)
    setDetailError(null)
    setSubmittingCancel(true)
    try {
      const res = await fetch(`/api/v1/general-sales/orders/${orderNo}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cancelled_by: "Admin",
          reason: cancelReason.trim() || undefined,
          company_code: h?.CMPOM1 || "99",
          branch_code: h?.BRNOM1 || "00",
          fiscal_year: h?.YAROM1 ? Number(h.YAROM1) : undefined,
        }),
      })
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || "ไม่สามารถยกเลิกใบคำสั่งซื้อลูกค้าได้")
      }
      setCancelDialogOpen(false)
      await fetchOrders()
      setListSuccess(`ยกเลิกใบคำสั่งซื้อลูกค้าเลขที่ ${formatOrderNo6(orderNo)} เรียบร้อยแล้ว`)
      setViewMode("list")
    } catch (err: any) {
      setCancelError(err?.message || "เกิดข้อผิดพลาดในการยกเลิกใบคำสั่งซื้อลูกค้า")
    } finally {
      setSubmittingCancel(false)
    }
  }, [selectedOrder, cancelReason, fetchOrders])

  const handleReprintOrder = useCallback(async () => {
    const h = selectedOrder?.header
    const orderNo = h?.ORDOM1
    if (!orderNo) return
    setDetailError(null)
    try {
      const q = new URLSearchParams()
      if (h?.CMPOM1) q.set("company_code", h.CMPOM1)
      if (h?.BRNOM1) q.set("branch_code", h.BRNOM1)
      if (h?.YAROM1) q.set("fiscal_year", String(h.YAROM1))
      const res = await fetch(`/api/v1/general-sales/orders/${orderNo}/reprint?${q.toString()}`, {
        method: "POST",
      })
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || "ไม่สามารถตั้งสถานะพิมพ์ซ้ำได้")
      }
      setPrintModalOpen(true)
    } catch (err: any) {
      setDetailError(err?.message || "ไม่สามารถสั่งพิมพ์ซ้ำได้")
    }
  }, [selectedOrder])

  const handleMarkPrinted = useCallback(async () => {
    const h = selectedOrder?.header
    const orderNo = h?.ORDOM1
    if (!orderNo) return
    try {
      const q = new URLSearchParams()
      if (h?.CMPOM1) q.set("company_code", h.CMPOM1)
      if (h?.BRNOM1) q.set("branch_code", h.BRNOM1)
      if (h?.YAROM1) q.set("fiscal_year", String(h.YAROM1))
      await fetch(`/api/v1/general-sales/orders/${orderNo}/mark-printed?${q.toString()}`, {
        method: "POST",
      })
    } catch {}
  }, [selectedOrder])

  const handleQuickJumpOrder = useCallback(async () => {
    const num = Number((quickJumpOrderNo || "").replace(/\D/g, ""))
    if (!num) {
      setDetailErrorFields(new Set(["jump_order"]))
      setDetailError("กรุณาระบุเลขที่ใบสั่งขายที่ต้องการเรียกดู")
      return
    }
    const h = selectedOrder?.header
    await handleOpenDetailView(
      num,
      actionTargetMode,
      h?.CMPOM1 || (filterCompany !== "ALL" ? filterCompany : "99"),
      h?.BRNOM1 || (filterBranch !== "ALL" ? filterBranch : "00")
    )
  }, [quickJumpOrderNo, selectedOrder, handleOpenDetailView, actionTargetMode, filterCompany, filterBranch])

  const openRowWithMode = useCallback(
    (row: SalesOrderListItem | null, mode: ActionTargetMode) => {
      if (!row) {
        setListError("กรุณาเลือกรายการใบคำสั่งซื้อลูกค้าในตารางก่อน")
        return
      }
      const ordFmt = formatOrderNo6(row.order_no)
      if (mode === "approve" && !row.can_approve) {
        setListError(
          row.is_cancelled
            ? `ใบคำสั่งซื้อลูกค้าเลขที่ ${ordFmt} ถูกยกเลิกแล้ว ไม่สามารถอนุมัติได้`
            : row.is_approved
            ? `ใบคำสั่งซื้อลูกค้าเลขที่ ${ordFmt} ได้รับการอนุมัติไปแล้ว`
            : `ใบคำสั่งซื้อลูกค้าเลขที่ ${ordFmt} มีการส่งของแล้ว ไม่สามารถอนุมัติได้`
        )
        return
      }
      if (mode === "reprint" && !row.can_reprint) {
        setListError(`ใบคำสั่งซื้อลูกค้าเลขที่ ${ordFmt} ถูกยกเลิกแล้ว ไม่สามารถพิมพ์ซ้ำได้`)
        return
      }
      if (mode === "cancel" && !row.can_cancel) {
        setListError(
          row.is_cancelled
            ? `ใบคำสั่งซื้อลูกค้าเลขที่ ${ordFmt} ถูกยกเลิกไปแล้ว`
            : `ไม่สามารถยกเลิกใบคำสั่งซื้อลูกค้าเลขที่ ${ordFmt} ได้ เนื่องจากมีการส่งของหรือออกใบกำกับภาษีไปแล้ว`
        )
        return
      }
      setListError(null)
      handleOpenDetailView(
        row.order_no,
        mode,
        row.company_code,
        row.branch_code,
        row.fiscal_year
      )
    },
    [handleOpenDetailView]
  )

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (lookupType) setLookupType(null)
        else if (cancelDialogOpen) setCancelDialogOpen(false)
        else if (printModalOpen) setPrintModalOpen(false)
        else if (viewMode === "detail") setViewMode("list")
        else handleExitProgram()
        return
      }
      if (e.key === "F12" || e.key === "Escape") {
        if (lookupType) {
          e.preventDefault()
          setLookupType(null)
        } else if (cancelDialogOpen) {
          e.preventDefault()
          setCancelDialogOpen(false)
        } else if (printModalOpen) {
          e.preventDefault()
          setPrintModalOpen(false)
        } else if (viewMode === "detail") {
          e.preventDefault()
          setViewMode("list")
        }
        return
      }
      if (lookupType || cancelDialogOpen || printModalOpen) return

      if (viewMode === "detail") {
        if (e.key === "F1" && selectedOrder?.can_approve && actionTargetMode === "approve") {
          e.preventDefault()
          handleSubmitApprove()
        } else if (
          e.key === "F2" &&
          actionTargetMode !== "inquiry" &&
          actionTargetMode !== "cancel" &&
          selectedOrder?.can_reprint
        ) {
          e.preventDefault()
          handleReprintOrder()
        } else if (
          e.key === "F4" &&
          actionTargetMode !== "inquiry" &&
          actionTargetMode !== "reprint" &&
          selectedOrder?.can_cancel
        ) {
          e.preventDefault()
          setCancelError(null)
          setCancelDialogOpen(true)
        } else if (e.key === "F5") {
          e.preventDefault()
          handleQuickJumpOrder()
        }
        return
      }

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
          handleOpenDetailView(
            selectedOrderRow.order_no,
            undefined,
            selectedOrderRow.company_code,
            selectedOrderRow.branch_code,
            selectedOrderRow.fiscal_year
          )
        }
      } else if (e.key === "F1") {
        e.preventDefault()
        openRowWithMode(selectedOrderRow, "approve")
      } else if (e.key === "F2") {
        e.preventDefault()
        openRowWithMode(selectedOrderRow, "reprint")
      } else if (e.key === "F4") {
        e.preventDefault()
        openRowWithMode(selectedOrderRow, "cancel")
      } else if (e.key === "F5") {
        e.preventDefault()
        openRowWithMode(selectedOrderRow, "inquiry")
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    viewMode,
    actionTargetMode,
    lookupType,
    cancelDialogOpen,
    printModalOpen,
    selectedOrder,
    selectedOrderRow,
    paginatedOrders.length,
    handleExitProgram,
    handleSubmitApprove,
    handleReprintOrder,
    handleQuickJumpOrder,
    handleOpenDetailView,
    openRowWithMode,
  ])

  return (
    <div className="flex flex-col h-full bg-background text-slate-800 dark:text-slate-200 overflow-hidden select-none">
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          <Arm120FilterBar
            totalOrdersCount={orders.length}
            totalAmountSum={totalAmountSum}
            companies={companies}
            branches={branches}
            departments={departments}
            fiscalYears={fiscalYears}
            filterCompany={filterCompany}
            setFilterCompany={setFilterCompany}
            onCompanyBlur={handleCompanyBlur}
            filterBranch={filterBranch}
            setFilterBranch={setFilterBranch}
            onBranchBlur={handleBranchBlur}
            filterFiscalYear={filterFiscalYear}
            setFilterFiscalYear={setFilterFiscalYear}
            filterTxnMonth={filterTxnMonth}
            setFilterTxnMonth={setFilterTxnMonth}
            departmentFilter={departmentFilter}
            setDepartmentFilter={setDepartmentFilter}
            onDepartmentBlur={handleDepartmentBlur}
            filterDocCode={filterDocCode}
            setFilterDocCode={setFilterDocCode}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            approvalStatusFilter={approvalStatusFilter}
            setApprovalStatusFilter={setApprovalStatusFilter}
            dateFrom={dateFrom}
            setDateFrom={setDateFrom}
            dateTo={dateTo}
            setDateTo={setDateTo}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            filterAction={filterAction}
            setFilterAction={setFilterAction}
            onOpenLookup={handleOpenLookup}
            listError={listError}
            listSuccess={listSuccess}
            errorFields={listErrorFields}
            clearListFieldError={clearListFieldError}
            onClearSuccess={() => setListSuccess(null)}
          />
          <div className="flex-1 overflow-auto min-h-0">
            <Table className="text-xs border-collapse">
              <TableHeader className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-800/95 backdrop-blur-xs border-b">
                <TableRow className="h-8 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-semibold">ลำดับ</TableHead>
                  <TableHead className="w-20 text-center font-semibold">สถานะ</TableHead>
                  <TableHead className="w-24 text-center font-semibold">เลขที่ใบสั่งขาย</TableHead>
                  <TableHead className="w-20 text-center font-semibold">วันที่</TableHead>
                  <TableHead className="w-12 text-center font-semibold">แผนก</TableHead>
                  <TableHead className="w-24 text-center font-semibold">รหัสลูกค้า</TableHead>
                  <TableHead className="font-semibold">ชื่อลูกค้า</TableHead>
                  <TableHead className="w-28 font-semibold">พนักงานขาย</TableHead>
                  <TableHead className="w-16 text-center font-semibold">คลัง</TableHead>
                  <TableHead className="w-24 text-center font-semibold">สถานะอนุมัติ</TableHead>
                  <TableHead className="w-24 text-right font-semibold">ก่อนภาษี</TableHead>
                  <TableHead className="w-24 text-right font-semibold">หลังภาษี</TableHead>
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
                      ไม่พบรายการใบคำสั่งซื้อตามเงื่อนไขที่เลือก
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedOrders.map((ord, idx) => {
                    const globalIdx = (page - 1) * PAGE_SIZE + idx + 1
                    const isSelected = selectedRowIndex === idx
                    const isCancelled = ord.status === "I" || ord.status === "C" || ord.is_cancelled
                    const deptName =
                      departments.find((d) => d.code === (ord.department_code || "00"))?.name ||
                      ord.department_code ||
                      "-"
                    const beforeVat = Number(ord.before_vat ?? 0)
                    const afterVat = Number(ord.total_amount ?? 0)
                    const smCode = (ord.salesman_code || "").trim()
                    const smObj = salesmen.find((s) => s.code === smCode)
                    const salesmanLabel = smObj
                      ? `${smObj.code} — ${smObj.name}`
                      : ord.salesman_name
                      ? `${smCode} — ${ord.salesman_name}`
                      : smCode || "-"

                    const rowMode: ActionTargetMode =
                      filterAction === "INQUIRY"
                        ? "inquiry"
                        : filterAction === "CANCEL"
                        ? "cancel"
                        : filterAction === "REPRINT"
                        ? "reprint"
                        : filterAction === "APPROVE"
                        ? "approve"
                        : ord.can_approve
                        ? "approve"
                        : ord.can_reprint
                        ? "reprint"
                        : "inquiry"

                    return (
                      <TableRow
                        key={`${ord.company_code || "99"}-${ord.branch_code || "00"}-${ord.fiscal_year || ""}-${ord.order_no}`}
                        onClick={() => setSelectedRowIndex(idx)}
                        onDoubleClick={() => openRowWithMode(ord, rowMode)}
                        title="ดับเบิลคลิกเพื่อเปิดรายการ (Enter)"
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
                        <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                          {formatOrderNo6(ord.order_no)}
                        </TableCell>
                        <TableCell className="text-center font-mono">
                          {ord.order_date_formatted || "-"}
                        </TableCell>
                        <TableCell
                          className="text-center font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap"
                          title={deptName && deptName !== ord.department_code ? `${ord.department_code} — ${deptName}` : ord.department_code || ""}
                        >
                          {ord.department_code || "-"}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-600">
                          {formatCustomerCodeWithHyphen(ord.customer_code)}
                        </TableCell>
                        <TableCell className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[200px]">
                          {ord.customer_name}
                        </TableCell>
                        <TableCell className="text-slate-700 dark:text-slate-300 truncate max-w-[140px]">
                          {salesmanLabel}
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
                                : ord.so_status_label === "ไม่อนุมัติ" || ord.so_status_label === "ยกเลิก"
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
                          {rowMode === "cancel" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation()
                                openRowWithMode(ord, "cancel")
                              }}
                              className="h-6 px-2.5 text-[11px] gap-1 border-red-300 text-red-700 hover:bg-red-50 font-semibold"
                            >
                              <XCircle className="w-3.5 h-3.5" /> ยกเลิก (F4)
                            </Button>
                          ) : rowMode === "approve" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation()
                                openRowWithMode(ord, "approve")
                              }}
                              className="h-6 px-2.5 text-[11px] gap-1 border-emerald-400 text-emerald-700 hover:bg-emerald-50 font-semibold"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> อนุมัติ (F1)
                            </Button>
                          ) : rowMode === "reprint" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation()
                                openRowWithMode(ord, "reprint")
                              }}
                              className="h-6 px-2.5 text-[11px] gap-1 border-blue-300 text-blue-700 hover:bg-blue-50 font-semibold"
                            >
                              <Printer className="w-3.5 h-3.5" /> พิมพ์ซ้ำ (F2)
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation()
                                openRowWithMode(ord, "inquiry")
                              }}
                              className="h-6 px-2.5 text-[11px] gap-1 border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold"
                            >
                              <Eye className="w-3.5 h-3.5" /> สอบถาม (F5)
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
          <div className="border-t bg-muted/5 shrink-0">
            <div className="flex items-center justify-between px-3 py-1 border-b border-border/40 text-[11px]">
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
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-6 w-6 p-0"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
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

            <div className="flex items-center justify-between gap-2 px-3 py-1.5 overflow-x-auto whitespace-nowrap shrink-0">
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => openRowWithMode(selectedOrderRow, "approve")}
                  className="h-7 text-xs px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white gap-1 font-semibold shrink-0"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> อนุมัติ (F1)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openRowWithMode(selectedOrderRow, "reprint")}
                  className="h-7 text-xs px-2.5 gap-1 border-blue-300 text-blue-700 hover:bg-blue-50 font-semibold shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" /> พิมพ์ซ้ำ (F2)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openRowWithMode(selectedOrderRow, "cancel")}
                  className="h-7 text-xs px-2.5 gap-1 border-rose-300 text-rose-700 hover:bg-rose-50 font-semibold shrink-0"
                >
                  <XCircle className="w-3.5 h-3.5" /> ยกเลิก (F4)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openRowWithMode(selectedOrderRow, "inquiry")}
                  className="h-7 text-xs px-2.5 gap-1 border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold shrink-0"
                >
                  <Eye className="w-3.5 h-3.5" /> สอบถาม (F5)
                </Button>
              </div>

              <span className="text-[11px] text-muted-foreground hidden xl:inline shrink-0">
                (ดับเบิลคลิกแถวในตารางเพื่อจัดการรายการ)
              </span>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExitProgram}
                className="h-7 text-xs bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 border-slate-300 shrink-0"
              >
                <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}

      {viewMode === "detail" && selectedOrder && (
        <Arm120DetailView
          selectedOrder={selectedOrder}
          actionTargetMode={actionTargetMode}
          detailLoading={detailLoading}
          detailError={detailError}
          detailSuccess={detailSuccess}
          detailErrorFields={detailErrorFields}
          accountTypes={accountTypes}
          salesmen={salesmen}
          routes={routes}
          warehouses={warehouses}
          approverOptions={approverOptions}
          rejectReasonOptions={rejectReasonOptions}
          approveCode={approveCode}
          setApproveCode={setApproveCode}
          approverUser={approverUser}
          setApproverUser={setApproverUser}
          rejectReason={rejectReason}
          setRejectReason={setRejectReason}
          onRejectReasonBlur={handleRejectReasonBlur}
          onOpenRejectLookup={() => handleOpenLookup("REJECT_REASON")}
          note1={note1}
          setNote1={setNote1}
          note2={note2}
          setNote2={setNote2}
          note3={note3}
          setNote3={setNote3}
          itemSearchText={itemSearchText}
          setItemSearchText={setItemSearchText}
          quickJumpOrderNo={quickJumpOrderNo}
          setQuickJumpOrderNo={setQuickJumpOrderNo}
          onQuickJumpOrder={handleQuickJumpOrder}
          submittingApprove={submittingApprove}
          onSubmitApprove={handleSubmitApprove}
          onReprintOrder={handleReprintOrder}
          onOpenCancelModal={() => {
            setCancelError(null)
            setCancelDialogOpen(true)
          }}
          onBackToList={() => setViewMode("list")}
          onExitProgram={handleExitProgram}
          clearDetailFieldError={clearDetailFieldError}
        />
      )}

      <Arm120LookupModal
        lookupType={lookupType}
        onClose={() => setLookupType(null)}
        searchQuery={lookupSearch}
        setSearchQuery={setLookupSearch}
        companies={companies}
        branches={branches}
        departments={departments}
        rejectReasons={rejectReasonOptions}
        customers={customerLookupRows}
        loadingCustomers={loadingCustomers}
        onSelectCompany={(code) => {
          setFilterCompany(code)
          clearListFieldError("company")
          setLookupType(null)
        }}
        onSelectBranch={(code) => {
          setFilterBranch(code)
          clearListFieldError("branch")
          setLookupType(null)
        }}
        onSelectDepartment={(code) => {
          setDepartmentFilter(code)
          clearListFieldError("department")
          setLookupType(null)
        }}
        onSelectCustomer={(c) => {
          setSearchQuery(c.customer_code)
          setLookupType(null)
        }}
        onSelectRejectReason={(r) => {
          setRejectReason(r.code)
          clearDetailFieldError("reject_reason")
          setLookupType(null)
        }}
      />

      <Arm120CancelModal
        open={cancelDialogOpen}
        onClose={() => setCancelDialogOpen(false)}
        selectedOrder={selectedOrder}
        cancelReason={cancelReason}
        setCancelReason={setCancelReason}
        submitting={submittingCancel}
        cancelError={cancelError}
        onConfirm={handleSubmitCancel}
      />

      <Arm120PrintModal
        open={printModalOpen}
        onOpenChange={setPrintModalOpen}
        selectedOrder={selectedOrder}
        onMarkPrinted={handleMarkPrinted}
      />
    </div>
  )
}
