"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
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
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
  Car,
  ShieldCheck,
  Unlock,
  Eye,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import {
  CarOrder,
  MasterOption,
  MasterOptionsResponse,
  OrderDetail,
  getDefaultMonthRange,
} from "./types"
import { Crm290FilterBar } from "./Crm290FilterBar"
import { Crm290DetailModal, Crm290ReleaseModal, Crm290ApproveModal } from "./Crm290Modals"
import { Crm290PrintModal } from "./Crm290PrintModal"

const PAGE_SIZE = 10

function todayDDMMYY(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export default function CarReleaseApprovalPage() {
  const router = useRouter()
  const defaultRange = useMemo(() => getDefaultMonthRange(), [])

  const [companies, setCompanies] = useState<MasterOption[]>([])
  const [branches, setBranches] = useState<MasterOption[]>([])
  const [rejectReasons, setRejectReasons] = useState<MasterOption[]>([])
  const [lockDateFormatted, setLockDateFormatted] = useState("")

  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(defaultRange.dateFrom)
  const [dateTo, setDateTo] = useState(defaultRange.dateTo)
  const [docStatus, setDocStatus] = useState("ALL")
  const [actionMode, setActionMode] = useState("ALL")
  const [searchQuery, setSearchQuery] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")

  const [orders, setOrders] = useState<CarOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const orderKey = (o: { order_year: number; company_code: string; branch_code: string; order_no: number }) =>
    `${o.order_year}-${o.company_code}-${o.branch_code}-${o.order_no}`

  const [selectedOrderKey, setSelectedOrderKey] = useState<string | null>(null)
  const [selectedMulti, setSelectedMulti] = useState<Set<string>>(new Set())

  const [bannerError, setBannerError] = useState<string | null>(null)
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null)

  const [isDetailOpen, setIsDetailOpen] = useState(false)
  const [detailOrder, setDetailOrder] = useState<OrderDetail | null>(null)
  const [activeTab, setActiveTab] = useState<"general" | "pricing" | "accessories" | "deposits">("general")

  const [isReleaseOpen, setIsReleaseOpen] = useState(false)
  const [releaseTargets, setReleaseTargets] = useState<CarOrder[]>([])
  const [releaseDate, setReleaseDate] = useState(todayDDMMYY())
  const [releaseNote1, setReleaseNote1] = useState("")
  const [releaseNote2, setReleaseNote2] = useState("")
  const [releaseNote3, setReleaseNote3] = useState("")
  const [releaseError, setReleaseError] = useState<string | null>(null)
  const [submittingRelease, setSubmittingRelease] = useState(false)

  const [isApproveOpen, setIsApproveOpen] = useState(false)
  const [approveTargets, setApproveTargets] = useState<CarOrder[]>([])
  const [approveDecision, setApproveDecision] = useState<"Y" | "N">("Y")
  const [rejectCode, setRejectCode] = useState("")
  const [approveDate, setApproveDate] = useState(todayDDMMYY())
  const [approveNote1, setApproveNote1] = useState("")
  const [approveNote2, setApproveNote2] = useState("")
  const [approveNote3, setApproveNote3] = useState("")
  const [approveError, setApproveError] = useState<string | null>(null)
  const [submittingApprove, setSubmittingApprove] = useState(false)

  const [printOpen, setPrintOpen] = useState(false)
  const [printDetail, setPrintDetail] = useState<OrderDetail | null>(null)

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchQuery)
      setPage(1)
    }, 180)
    return () => clearTimeout(t)
  }, [searchQuery])

  useEffect(() => {
    fetch("/api/car/crm290c/master-options")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: MasterOptionsResponse | null) => {
        if (!data) return
        setCompanies(data.companies || [])
        setBranches(data.branches || [])
        setRejectReasons(data.reject_reasons || [])
        setLockDateFormatted(data.lock_date_formatted || "")
      })
      .catch(() => {})
  }, [])

  const fetchOrders = useCallback(async () => {
    setLoading(true)
    try {
      const p = new URLSearchParams()
      p.set("limit", "500")
      p.set("company_code", companyCode)
      p.set("branch_code", branchCode)
      p.set("doc_status", docStatus)
      p.set("action_mode", actionMode)
      if (dateFrom) p.set("date_from", dateFrom)
      if (dateTo) p.set("date_to", dateTo)
      if (debouncedSearch.trim()) p.set("search", debouncedSearch.trim())

      const res = await fetch(`/api/car/crm290c/orders?${p.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลรายการใบสั่งจองรถยนต์ได้")
      const data = await res.json()
      setOrders(data.items || [])
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
      setOrders([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, docStatus, actionMode, dateFrom, dateTo, debouncedSearch])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  const totalPages = Math.ceil(orders.length / PAGE_SIZE) || 1
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return orders.slice(start, start + PAGE_SIZE)
  }, [orders, page])

  const summaryStats = useMemo(() => {
    const totalCount = orders.length
    const totalAmount = orders.reduce((s, o) => s + (Number(o.net_amount) || 0), 0)
    return { totalCount, totalAmount }
  }, [orders])

  const loadOrderDetail = async (order: CarOrder): Promise<OrderDetail | null> => {
    try {
      const q = new URLSearchParams({
        order_year: String(order.order_year),
        company_code: order.company_code,
        branch_code: order.branch_code,
      })
      const res = await fetch(`/api/car/crm290c/orders/${order.order_no}?${q.toString()}`)
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "ไม่สามารถโหลดรายละเอียดใบสั่งจองได้")
      }
      return await res.json()
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดรายละเอียด")
      return null
    }
  }

  const handleOpenDetail = async (order: CarOrder) => {
    setSelectedOrderKey(orderKey(order))
    const d = await loadOrderDetail(order)
    if (d) {
      setDetailOrder(d)
      setActiveTab("general")
      setIsDetailOpen(true)
    }
  }

  const handleOpenPrint = async (order: CarOrder) => {
    const d = await loadOrderDetail(order)
    if (d) {
      setPrintDetail(d)
      setPrintOpen(true)
    }
  }

  const resolveTargets = (single?: CarOrder): CarOrder[] => {
    if (single) return [single]
    if (selectedMulti.size > 0) return orders.filter((o) => selectedMulti.has(orderKey(o)))
    if (selectedOrderKey) {
      const f = orders.find((o) => orderKey(o) === selectedOrderKey)
      return f ? [f] : []
    }
    return []
  }

  const handleOpenRelease = (single?: CarOrder) => {
    const targets = resolveTargets(single)
    if (targets.length === 0) {
      setBannerError("กรุณาเลือกใบสั่งจองรถยนต์ที่ต้องการปล่อยอนุมัติอย่างน้อย 1 รายการ")
      return
    }
    setBannerError(null)
    setReleaseTargets(targets)
    setReleaseDate(todayDDMMYY())
    setReleaseNote1("")
    setReleaseNote2("")
    setReleaseNote3("")
    setReleaseError(null)
    setIsReleaseOpen(true)
  }

  const handleOpenApprove = (single?: CarOrder) => {
    const targets = resolveTargets(single)
    if (targets.length === 0) {
      setBannerError("กรุณาเลือกใบสั่งจองรถยนต์ที่ต้องการอนุมัติพิเศษอย่างน้อย 1 รายการ")
      return
    }
    setBannerError(null)
    setApproveTargets(targets)
    setApproveDecision("Y")
    setRejectCode("")
    setApproveDate(todayDDMMYY())
    setApproveNote1("")
    setApproveNote2("")
    setApproveNote3("")
    setApproveError(null)
    setIsApproveOpen(true)
  }

  const handleSubmitRelease = async () => {
    if (releaseTargets.length === 0) return
    setSubmittingRelease(true)
    setReleaseError(null)
    try {
      const url =
        releaseTargets.length === 1
          ? `/api/car/crm290c/orders/${releaseTargets[0].order_no}/release`
          : `/api/car/crm290c/orders/batch-release`
      const body =
        releaseTargets.length === 1
          ? {
              order_year: releaseTargets[0].order_year,
              company_code: releaseTargets[0].company_code,
              branch_code: releaseTargets[0].branch_code,
              release_date: releaseDate,
              note1: releaseNote1,
              note2: releaseNote2,
              note3: releaseNote3,
              released_by: "Admin",
            }
          : {
              order_nos: releaseTargets.map((o) => o.order_no),
              items: releaseTargets.map((o) => ({
                order_year: o.order_year,
                company_code: o.company_code,
                branch_code: o.branch_code,
                order_no: o.order_no,
              })),
              release_date: releaseDate,
              note1: releaseNote1,
              note2: releaseNote2,
              note3: releaseNote3,
              released_by: "Admin",
            }

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || "ไม่สามารถปล่อยการอนุมัติได้")

      setIsReleaseOpen(false)
      setIsDetailOpen(false)
      setSelectedMulti(new Set())
      setBannerSuccess(data.message || "ปล่อยการอนุมัติเรียบร้อยแล้ว")
      fetchOrders()
    } catch (err: unknown) {
      setReleaseError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการปล่อยการอนุมัติ")
    } finally {
      setSubmittingRelease(false)
    }
  }

  const handleSubmitApprove = async () => {
    if (approveTargets.length === 0) return
    if (approveDecision === "N" && !rejectCode) {
      setApproveError("กรณีไม่อนุมัติ กรุณาเลือกรหัสเหตุผล")
      return
    }
    setSubmittingApprove(true)
    setApproveError(null)
    try {
      const url =
        approveTargets.length === 1
          ? `/api/car/crm290c/orders/${approveTargets[0].order_no}/approve`
          : `/api/car/crm290c/orders/batch-approve`
      const body =
        approveTargets.length === 1
          ? {
              order_year: approveTargets[0].order_year,
              company_code: approveTargets[0].company_code,
              branch_code: approveTargets[0].branch_code,
              approved: approveDecision,
              reject_code: rejectCode,
              approve_date: approveDate,
              note1: approveNote1,
              note2: approveNote2,
              note3: approveNote3,
              approved_by: "Admin",
            }
          : {
              order_nos: approveTargets.map((o) => o.order_no),
              items: approveTargets.map((o) => ({
                order_year: o.order_year,
                company_code: o.company_code,
                branch_code: o.branch_code,
                order_no: o.order_no,
              })),
              approved: approveDecision,
              reject_code: rejectCode,
              approve_date: approveDate,
              note1: approveNote1,
              note2: approveNote2,
              note3: approveNote3,
              approved_by: "Admin",
            }

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || "ไม่สามารถอนุมัติพิเศษได้")

      setIsApproveOpen(false)
      setIsDetailOpen(false)
      setSelectedMulti(new Set())
      setBannerSuccess(data.message || "อนุมัติพิเศษเรียบร้อยแล้ว")
      fetchOrders()
    } catch (err: unknown) {
      setApproveError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการอนุมัติพิเศษ")
    } finally {
      setSubmittingApprove(false)
    }
  }

  const handleExportExcel = () => {
    if (orders.length === 0) {
      setBannerError("ไม่มีข้อมูลสำหรับส่งออก")
      return
    }
    exportReportToExcel({
      reportCode: "CAR-REL",
      reportTitle: "รายงานการปล่อยอนุมัติขายรถยนต์ ที่ไม่ผ่านเงื่อนไข",
      params: {
        "บริษัท": companyCode === "ALL" ? "ทั้งหมด" : companyCode,
        "สาขา": branchCode === "ALL" ? "ทั้งหมด" : branchCode,
        "ช่วงวันที่": `${dateFrom || "-"} ถึง ${dateTo || "-"}`,
      },
      headers: [
        "ลำดับ", "สถานะ", "เลขที่ใบจอง", "วันที่จอง", "รหัสลูกค้า", "ชื่อลูกค้า",
        "รุ่นรถ", "เลขคัสซี", "ประเภทขาย", "ราคาสุทธิ", "เงินดาวน์", "สถานะอนุมัติ", "เลขที่อนุมัติ", "วันที่อนุมัติ", "หมายเหตุ",
      ],
      rows: orders.map((o, idx) => [
        idx + 1,
        o.status === "C" || o.status === "I" ? "ยกเลิก" : "ปกติ",
        o.order_no,
        o.order_date_formatted || o.order_date,
        o.customer_code,
        o.customer_name,
        `${o.model_code} ${o.model_name}`.trim(),
        o.chassis_no,
        o.sale_type === "S" ? "เงินสด" : "จัดไฟแนนซ์",
        o.net_amount,
        o.down_payment,
        o.is_approved ? "อนุมัติแล้ว" : "รออนุมัติ / ปล่อยแล้ว",
        o.approval_no || "",
        o.approved_date_formatted || "",
        o.note1 || "",
      ]),
      summary: {
        "รวมทั้งสิ้น (รายการ)": summaryStats.totalCount,
        "ยอดเงินรวม (บาท)": summaryStats.totalAmount,
      },
    })
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isFKey = e.key.startsWith("F")
      if (!isFKey && (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) {
        return
      }
      if (e.key === "F1") {
        e.preventDefault()
        handleOpenApprove()
      } else if (e.key === "F2" || e.key === "F8") {
        e.preventDefault()
        const target = orders.find((o) => orderKey(o) === selectedOrderKey) || paginatedOrders[0]
        if (target) handleOpenPrint(target)
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/car-sales")
      } else if (e.key === "F4" || e.key === "F5") {
        e.preventDefault()
        handleOpenRelease()
      } else if (e.key === "F10") {
        e.preventDefault()
        fetchOrders()
      } else if (e.key === "F12" || e.key === "Escape") {
        if (isReleaseOpen) setIsReleaseOpen(false)
        else if (isApproveOpen) setIsApproveOpen(false)
        else if (printOpen) setPrintOpen(false)
        else if (isDetailOpen) setIsDetailOpen(false)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  })

  const toggleAllPage = (checked: boolean) => {
    setSelectedMulti(checked ? new Set(paginatedOrders.map((o) => orderKey(o))) : new Set())
  }

  const toggleRow = (order: CarOrder) => {
    const key = orderKey(order)
    setSelectedOrderKey(key)
    setSelectedMulti((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      <Crm290FilterBar
        companies={companies}
        branches={branches}
        companyCode={companyCode}
        branchCode={branchCode}
        dateFrom={dateFrom}
        dateTo={dateTo}
        docStatus={docStatus}
        actionMode={actionMode}
        searchQuery={searchQuery}
        lockDateFormatted={lockDateFormatted}
        bannerError={bannerError}
        bannerSuccess={bannerSuccess}
        onCompanyChange={(v) => { setCompanyCode(v); setBranchCode("ALL"); setPage(1) }}
        onBranchChange={(v) => { setBranchCode(v); setPage(1) }}
        onDateFromChange={(v) => { setDateFrom(v); setPage(1) }}
        onDateToChange={(v) => { setDateTo(v); setPage(1) }}
        onClearDates={() => { setDateFrom(""); setDateTo(""); setPage(1) }}
        onDocStatusChange={(v) => { setDocStatus(v); setPage(1) }}
        onActionModeChange={(v) => { setActionMode(v); setPage(1) }}
        onSearchChange={setSearchQuery}
        onDismissBanner={() => { setBannerError(null); setBannerSuccess(null) }}
      />

      <div className="flex-1 min-h-0 overflow-auto">
        <Table>
          <TableHeader className="bg-slate-50 dark:bg-slate-800/90 sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700">
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-10 text-center">
                <input
                  type="checkbox"
                  checked={paginatedOrders.length > 0 && paginatedOrders.every((o) => selectedMulti.has(orderKey(o)))}
                  onChange={(e) => toggleAllPage(e.target.checked)}
                  className="rounded border-slate-300 text-rose-600 w-3.5 h-3.5 cursor-pointer"
                />
              </TableHead>
              <TableHead className="w-10 text-center font-bold">#</TableHead>
              <TableHead className="w-20 text-center font-bold">สถานะ</TableHead>
              <TableHead className="w-24 text-center font-bold">เลขที่ใบจอง</TableHead>
              <TableHead className="w-24 text-center font-bold">วันที่จอง</TableHead>
              <TableHead className="min-w-[160px] font-bold">ลูกค้า</TableHead>
              <TableHead className="min-w-[140px] font-bold">รุ่นรถ / สี</TableHead>
              <TableHead className="min-w-[140px] font-bold">เลขคัสซี</TableHead>
              <TableHead className="w-24 text-center font-bold">ประเภทขาย</TableHead>
              <TableHead className="w-28 text-right font-bold">ราคาสุทธิ</TableHead>
              <TableHead className="w-28 text-center font-bold">สถานะอนุมัติ</TableHead>
              <TableHead className="w-40 text-center font-bold">การจัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={12} className="h-48 text-center text-slate-400">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-1 text-rose-500" />
                  กำลังโหลดข้อมูลใบสั่งจองรถยนต์...
                </TableCell>
              </TableRow>
            ) : paginatedOrders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={12} className="h-48 text-center text-slate-400">
                  <Car className="w-7 h-7 mx-auto mb-1 text-slate-300" />
                  ไม่พบรายการใบสั่งจองรถยนต์ตามเงื่อนไข
                </TableCell>
              </TableRow>
            ) : (
              paginatedOrders.map((order, idx) => {
                const rKey = orderKey(order)
                const isSelected = selectedOrderKey === rKey
                const isCancelled = order.status === "C" || order.status === "I"
                return (
                  <TableRow
                    key={rKey}
                    onClick={() => setSelectedOrderKey(rKey)}
                    onDoubleClick={() => handleOpenDetail(order)}
                    className={cn(
                      "cursor-pointer text-xs transition-colors",
                      isSelected ? "bg-rose-50/80 dark:bg-rose-950/30 border-l-4 border-rose-600" : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    )}
                  >
                    <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedMulti.has(rKey)}
                        onChange={() => toggleRow(order)}
                        className="rounded border-slate-300 text-rose-600 w-3.5 h-3.5 cursor-pointer"
                      />
                    </TableCell>
                    <TableCell className="text-center font-mono text-slate-400">{(page - 1) * PAGE_SIZE + idx + 1}</TableCell>
                    <TableCell className="text-center">
                      <span className={cn("px-2 py-0.5 rounded-full border text-[11px] font-medium", isCancelled ? "bg-rose-50 text-rose-700 border-rose-300" : "bg-emerald-50 text-emerald-700 border-emerald-300")}>
                        {isCancelled ? "ยกเลิก" : "ปกติ"}
                      </span>
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-blue-600 hover:underline">
                      <button onClick={(e) => { e.stopPropagation(); handleOpenDetail(order) }}>{order.order_no}</button>
                    </TableCell>
                    <TableCell className="text-center font-mono">{order.order_date_formatted || "-"}</TableCell>
                    <TableCell className="max-w-[200px] truncate">
                      <span className="font-mono text-slate-500 mr-1">{order.customer_code}</span>
                      <span className="font-medium text-slate-900 dark:text-slate-100">{order.customer_name}</span>
                    </TableCell>
                    <TableCell className="max-w-[160px] truncate">
                      <div className="font-medium">{order.model_code}</div>
                      <div className="text-[11px] text-slate-400 truncate">{order.model_name}</div>
                    </TableCell>
                    <TableCell className="font-mono text-[11px] font-semibold">{order.chassis_no || "-"}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className="text-[10px]">
                        {order.sale_type === "S" ? "เงินสด" : "ไฟแนนซ์"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold">{formatCurrency(order.net_amount)}</TableCell>
                    <TableCell className="text-center">
                      {order.is_approved ? (
                        <div className="flex flex-col items-center">
                          <Badge className="bg-emerald-600 text-white text-[10px] gap-1">
                            <CheckCircle2 className="w-3 h-3" /> อนุมัติแล้ว
                          </Badge>
                          {order.approval_no > 0 && <span className="text-[10px] font-mono text-slate-500">#{order.approval_no}</span>}
                        </div>
                      ) : (
                        <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-300 text-[10px] gap-1">
                          <Clock className="w-3 h-3" /> รออนุมัติ
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-center gap-1">
                        <Button variant="outline" size="sm" className="h-6 px-2 text-[11px]" onClick={() => handleOpenDetail(order)}>
                          <Eye className="w-3 h-3 mr-1" /> ดู
                        </Button>
                        {order.can_release && (
                          <Button size="sm" className="h-6 px-2 text-[11px] bg-rose-600 hover:bg-rose-700 text-white" onClick={() => handleOpenRelease(order)}>
                            <Unlock className="w-3 h-3 mr-1" /> ปล่อย
                          </Button>
                        )}
                        {order.can_approve && (
                          <Button size="sm" className="h-6 px-2 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => handleOpenApprove(order)}>
                            <ShieldCheck className="w-3 h-3 mr-1" /> อนุมัติ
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

      {/* Pinned 2-Layer Footer */}
      <footer className="bg-white/95 dark:bg-slate-900/95 border-t border-slate-200 dark:border-slate-800 px-3.5 py-1.5 shrink-0 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-3">
            <span>ทั้งหมด <strong className="text-slate-900 dark:text-slate-100">{summaryStats.totalCount}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)</span>
            <span className="text-slate-300">|</span>
            <span>ยอดรวมสุทธิ <strong className="font-mono text-emerald-600 dark:text-emerald-400">{formatCurrency(summaryStats.totalAmount)}</strong> บาท</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span>หน้า <strong>{page}</strong> / <strong>{totalPages}</strong></span>
            <Button variant="outline" size="icon" className="h-6 w-6" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <Button variant="outline" size="icon" className="h-6 w-6" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={fetchOrders}>
            <RefreshCw className="w-3.5 h-3.5 mr-1" /> รีเฟรช (F10)
          </Button>
          <Button variant="outline" size="sm" className="h-7 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50" onClick={handleExportExcel}>
            <FileSpreadsheet className="w-3.5 h-3.5 mr-1" /> ส่งออก Excel
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={() => {
              const target = orders.find((o) => orderKey(o) === selectedOrderKey) || paginatedOrders[0]
              if (target) handleOpenPrint(target)
            }}
          >
            <Printer className="w-3.5 h-3.5 mr-1" /> พิมพ์เอกสาร (F2)
          </Button>
          <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => handleOpenApprove()}>
            <ShieldCheck className="w-3.5 h-3.5 mr-1" /> อนุมัติพิเศษ (F1)
          </Button>
          <Button size="sm" className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white" onClick={() => handleOpenRelease()}>
            <Unlock className="w-3.5 h-3.5 mr-1" /> ปล่อยการอนุมัติ (F4)
          </Button>
          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => router.push("/car-sales")}>
            <LogOut className="w-3.5 h-3.5 mr-1" /> ออก (F3)
          </Button>
        </div>
      </footer>

      <Crm290DetailModal
        open={isDetailOpen}
        detail={detailOrder}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onClose={() => setIsDetailOpen(false)}
        onOpenRelease={handleOpenRelease}
        onOpenApprove={handleOpenApprove}
        onOpenPrint={handleOpenPrint}
      />

      <Crm290ReleaseModal
        open={isReleaseOpen}
        targets={releaseTargets}
        releaseDate={releaseDate}
        note1={releaseNote1}
        note2={releaseNote2}
        note3={releaseNote3}
        submitting={submittingRelease}
        error={releaseError}
        onDateChange={setReleaseDate}
        onNote1Change={setReleaseNote1}
        onNote2Change={setReleaseNote2}
        onNote3Change={setReleaseNote3}
        onSubmit={handleSubmitRelease}
        onClose={() => setIsReleaseOpen(false)}
      />

      <Crm290ApproveModal
        open={isApproveOpen}
        targets={approveTargets}
        approved={approveDecision}
        rejectCode={rejectCode}
        rejectReasons={rejectReasons}
        approveDate={approveDate}
        note1={approveNote1}
        note2={approveNote2}
        note3={approveNote3}
        submitting={submittingApprove}
        error={approveError}
        onApprovedChange={setApproveDecision}
        onRejectCodeChange={setRejectCode}
        onDateChange={setApproveDate}
        onNote1Change={setApproveNote1}
        onNote2Change={setApproveNote2}
        onNote3Change={setApproveNote3}
        onSubmit={handleSubmitApprove}
        onClose={() => setIsApproveOpen(false)}
      />

      <Crm290PrintModal open={printOpen} detail={printDetail} onClose={() => setPrintOpen(false)} />
    </div>
  )
}
