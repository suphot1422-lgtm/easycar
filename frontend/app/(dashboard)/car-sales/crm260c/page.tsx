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
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Eye,
  AlertCircle,
  RotateCcw,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { Crm260OrderSummary, Crm260OrderDetail, LookupOption } from "./types"
import { Crm260FilterBar } from "./Crm260FilterBar"
import { Crm260Screen2 } from "./Crm260Screen2"
import { Crm260Modals } from "./Crm260Modals"
import { Crm260PrintModal } from "./Crm260PrintModal"

const PAGE_SIZE = 10

function rowKey(r: { year: number; company_code: string; branch_code: string; order_no: number }) {
  return `${r.year}-${r.company_code}-${r.branch_code}-${r.order_no}`
}

function getDefaultDates() {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return { from: `01/${mm}/${yy}`, to: `${dd}/${mm}/${yy}` }
}

export default function CRM260CPage() {
  const router = useRouter()
  const defaults = useMemo(() => getDefaultDates(), [])
  const [screen, setScreen] = useState<"list" | "detail">("list")

  const [companies, setCompanies] = useState<LookupOption[]>([])
  const [branches, setBranches] = useState<LookupOption[]>([])
  const [rejectReasons, setRejectReasons] = useState<LookupOption[]>([])

  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [fromDate, setFromDate] = useState(defaults.from)
  const [toDate, setToDate] = useState(defaults.to)
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [actionFilter, setActionFilter] = useState("ALL")
  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")

  const [items, setItems] = useState<Crm260OrderSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [activeRow, setActiveRow] = useState<Crm260OrderSummary | null>(null)

  const [loadingDetail, setLoadingDetail] = useState(false)
  const [detail, setDetail] = useState<Crm260OrderDetail | null>(null)
  const [approveCode, setApproveCode] = useState<"Y" | "N">("Y")
  const [rejectReason, setRejectReason] = useState("")
  const [note1, setNote1] = useState("")
  const [formError, setFormError] = useState<string | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)

  const [cancelTarget, setCancelTarget] = useState<Crm260OrderSummary | Crm260OrderDetail | null>(null)
  const [resetPrintTarget, setResetPrintTarget] = useState<Crm260OrderSummary | Crm260OrderDetail | null>(null)
  const [openBatchConfirm, setOpenBatchConfirm] = useState(false)
  const [printDetail, setPrintDetail] = useState<Crm260OrderDetail | null>(null)
  const [toast, setToast] = useState<{ text: string; type: "success" | "error" } | null>(null)

  const showToast = useCallback((text: string, type: "success" | "error" = "success") => {
    setToast({ text, type })
    setTimeout(() => setToast(null), 3500)
  }, [])

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 180)
    return () => clearTimeout(t)
  }, [search])

  useEffect(() => {
    const loadLookups = async () => {
      try {
        const cmp = companyCode === "ALL" ? "99" : companyCode
        const res = await fetch(`/api/car/crm260c/lookups?company_code=${encodeURIComponent(cmp)}`)
        if (res.ok) {
          const data = await res.json()
          setCompanies(data.companies || [])
          setBranches(data.branches || [])
          setRejectReasons(data.reject_reasons || [])
        }
      } catch (e) {
        console.error(e)
      }
    }
    loadLookups()
  }, [companyCode])

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const p = new URLSearchParams()
      p.set("company_code", companyCode)
      p.set("branch_code", branchCode)
      if (fromDate) p.set("from_date", fromDate)
      if (toDate) p.set("to_date", toDate)
      p.set("status_filter", statusFilter)
      p.set("action_filter", actionFilter)
      if (debouncedSearch.trim()) p.set("search", debouncedSearch.trim())

      const res = await fetch(`/api/car/crm260c/orders?${p.toString()}`)
      if (!res.ok) throw new Error("โหลดข้อมูลไม่สำเร็จ")
      const data = await res.json()
      setItems(data.items || [])
      setPage(1)
      setSelectedIds(new Set())
    } catch {
      showToast("ไม่สามารถโหลดข้อมูลใบสั่งติดตั้งอุปกรณ์ตกแต่งได้", "error")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, fromDate, toDate, statusFilter, actionFilter, debouncedSearch, showToast])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const totalPages = Math.ceil(items.length / PAGE_SIZE) || 1
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  const totalAmount = useMemo(
    () => items.reduce((acc, it) => acc + (it.total_amount || 0), 0),
    [items]
  )

  const handleOpenDetail = useCallback(async (row: Crm260OrderSummary) => {
    setActiveRow(row)
    setFormError(null)
    setLoadingDetail(true)
    setScreen("detail")
    try {
      const q = new URLSearchParams({
        year: String(row.year),
        company_code: row.company_code,
        branch_code: row.branch_code,
      })
      const res = await fetch(`/api/car/crm260c/orders/${row.order_no}?${q.toString()}`)
      if (!res.ok) throw new Error("โหลดรายละเอียดไม่สำเร็จ")
      const data: Crm260OrderDetail = await res.json()
      setDetail(data)
      setApproveCode(data.app_code === "N" && data.rej_code ? "N" : "Y")
      setRejectReason(data.rej_code || "")
      setNote1(data.note1 || "")
    } catch {
      showToast("ไม่สามารถเปิดรายละเอียดเอกสารได้", "error")
      setScreen("list")
    } finally {
      setLoadingDetail(false)
    }
  }, [showToast])

  const handleOpenPrint = useCallback(async (row: Crm260OrderSummary) => {
    try {
      const q = new URLSearchParams({
        year: String(row.year),
        company_code: row.company_code,
        branch_code: row.branch_code,
      })
      const res = await fetch(`/api/car/crm260c/orders/${row.order_no}?${q.toString()}`)
      if (res.ok) {
        const data: Crm260OrderDetail = await res.json()
        setPrintDetail(data)
      }
    } catch {
      showToast("ไม่สามารถโหลดข้อมูลพิมพ์เอกสารได้", "error")
    }
  }, [showToast])

  const handleConfirmApprove = useCallback(async () => {
    if (!detail) return
    if (approveCode === "N" && !rejectReason) {
      setFormError("กรุณาเลือกเหตุผลไม่อนุมัติก่อนบันทึก")
      return
    }
    setIsProcessing(true)
    setFormError(null)
    try {
      const res = await fetch(`/api/car/crm260c/orders/${detail.order_no}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approve_code: approveCode,
          reject_reason: approveCode === "N" ? rejectReason : null,
          note1: note1 || null,
          year: detail.year,
          company_code: detail.company_code,
          branch_code: detail.branch_code,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.detail || "ไม่สามารถบันทึกผลการอนุมัติได้")
        return
      }
      showToast(data.message || "บันทึกผลการอนุมัติเรียบร้อยแล้ว")
      setScreen("list")
      fetchData()
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setIsProcessing(false)
    }
  }, [detail, approveCode, rejectReason, note1, showToast, fetchData])

  const handleConfirmCancelApproval = useCallback(async () => {
    if (!cancelTarget) return
    setIsProcessing(true)
    try {
      const res = await fetch(`/api/car/crm260c/orders/${cancelTarget.order_no}/cancel-approval`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: cancelTarget.year,
          company_code: cancelTarget.company_code,
          branch_code: cancelTarget.branch_code,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        showToast(data.detail || "ไม่สามารถยกเลิกการอนุมัติได้", "error")
        return
      }
      showToast(data.message || "ยกเลิกการอนุมัติเรียบร้อยแล้ว")
      setCancelTarget(null)
      setScreen("list")
      fetchData()
    } catch {
      showToast("เกิดข้อผิดพลาดในการยกเลิกอนุมัติ", "error")
    } finally {
      setIsProcessing(false)
    }
  }, [cancelTarget, showToast, fetchData])

  const handleConfirmResetPrint = useCallback(async () => {
    if (!resetPrintTarget) return
    setIsProcessing(true)
    try {
      const res = await fetch(`/api/car/crm260c/orders/${resetPrintTarget.order_no}/reset-print`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: resetPrintTarget.year,
          company_code: resetPrintTarget.company_code,
          branch_code: resetPrintTarget.branch_code,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        showToast(data.detail || "ไม่สามารถรีเซ็ตสถานะการพิมพ์ได้", "error")
        return
      }
      showToast(data.message || "รีเซ็ตสถานะการพิมพ์เรียบร้อยแล้ว")
      if (detail && rowKey(detail) === rowKey(resetPrintTarget)) {
        setDetail({ ...detail, prt_code: "N" })
      }
      setResetPrintTarget(null)
      fetchData()
    } catch {
      showToast("เกิดข้อผิดพลาดในการรีเซ็ตสถานะการพิมพ์", "error")
    } finally {
      setIsProcessing(false)
    }
  }, [resetPrintTarget, detail, showToast, fetchData])

  const handleConfirmBatchApprove = useCallback(async () => {
    const selectedRows = items.filter((r) => selectedIds.has(rowKey(r)))
    if (selectedRows.length === 0) return
    setIsProcessing(true)
    try {
      const res = await fetch("/api/car/crm260c/orders/batch-approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: selectedRows.map((r) => ({
            year: r.year,
            company_code: r.company_code,
            branch_code: r.branch_code,
            order_no: r.order_no,
          })),
          approve_code: "Y",
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        showToast(data.detail || "ไม่สามารถอนุมัติรายการที่เลือกได้", "error")
        return
      }
      showToast(data.message || "อนุมัติรายการที่เลือกเรียบร้อยแล้ว")
      setOpenBatchConfirm(false)
      fetchData()
    } catch {
      showToast("เกิดข้อผิดพลาดในการอนุมัติหลายรายการ", "error")
    } finally {
      setIsProcessing(false)
    }
  }, [items, selectedIds, showToast, fetchData])

  const handleExportExcel = useCallback(() => {
    exportReportToExcel({
      reportCode: "CRM260C",
      reportTitle: "รายการอนุมัติติดตั้งอุปกรณ์ตกแต่ง",
      params: { สาขา: branchCode === "ALL" ? "ทั้งหมด" : branchCode },
      headers: ["เลขที่ใบสั่ง", "วันที่", "สาขา", "ผู้จำหน่าย/ติดตั้ง", "เลขตัวถัง", "แบบรถ", "จำนวนเงิน", "สถานะ"],
      rows: items.map((row) => [
        row.order_no,
        row.order_date_formatted,
        row.branch_code,
        row.vendor_name,
        row.chassis_no,
        row.model_name,
        row.total_amount,
        row.status_name,
      ]),
    })
  }, [items, branchCode])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3" && screen === "list") {
        e.preventDefault()
        router.push("/car-sales")
      } else if (e.key === "F12" || e.key === "Escape") {
        if (printDetail) setPrintDetail(null)
        else if (cancelTarget) setCancelTarget(null)
        else if (resetPrintTarget) setResetPrintTarget(null)
        else if (openBatchConfirm) setOpenBatchConfirm(false)
        else if (screen === "detail") setScreen("list")
      } else if (e.key === "F1" && screen === "list") {
        e.preventDefault()
        if (selectedIds.size > 0) setOpenBatchConfirm(true)
        else if (activeRow) handleOpenDetail(activeRow)
      } else if (e.key === "F4") {
        e.preventDefault()
        if (screen === "detail" && detail?.is_unapprovable) setCancelTarget(detail)
        else if (screen === "list" && activeRow?.is_unapprovable) setCancelTarget(activeRow)
      } else if (e.key === "F5" && screen === "list") {
        e.preventDefault()
        if (activeRow) handleOpenDetail(activeRow)
        else fetchData()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [router, screen, detail, printDetail, cancelTarget, resetPrintTarget, openBatchConfirm, selectedIds, activeRow, handleOpenDetail, fetchData])

  const approvableInPage = useMemo(
    () => paginatedItems.filter((i) => i.is_approvable),
    [paginatedItems]
  )

  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-slate-950 p-3 gap-2.5">
      <div className="shrink-0 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-sm">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-800 dark:text-slate-100 leading-tight">
              บันทึก/แก้ไข อนุมัติติดตั้งอุปกรณ์ตกแต่ง
            </h1>
            <p className="text-[11px] text-slate-500">
              {screen === "list"
                ? "รายการใบสั่งติดตั้งอุปกรณ์ตกแต่งที่รอพิจารณาอนุมัติและที่อนุมัติแล้ว"
                : detail
                ? `พิจารณาอนุมัติใบสั่งติดตั้งเลขที่ ${detail.order_no} (สาขา ${detail.branch_code})`
                : "กำลังโหลดรายละเอียดเอกสาร..."}
            </p>
          </div>
        </div>
        {toast && (
          <div
            className={cn(
              "px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 border shadow-sm",
              toast.type === "error"
                ? "bg-rose-50 text-rose-700 border-rose-300"
                : "bg-emerald-50 text-emerald-700 border-emerald-300"
            )}
          >
            {toast.type === "error" ? (
              <AlertCircle className="w-3.5 h-3.5" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            <span>{toast.text}</span>
          </div>
        )}
      </div>

      {screen === "list" ? (
        <>
          <Crm260FilterBar
            companies={companies}
            branches={branches}
            companyCode={companyCode}
            setCompanyCode={setCompanyCode}
            branchCode={branchCode}
            setBranchCode={setBranchCode}
            fromDate={fromDate}
            setFromDate={setFromDate}
            toDate={toDate}
            setToDate={setToDate}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            actionFilter={actionFilter}
            setActionFilter={setActionFilter}
            search={search}
            setSearch={setSearch}
          />

          <div className="flex-1 min-h-0 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-sm">
            <Table className="w-full text-xs">
              <TableHeader className="bg-slate-100 dark:bg-slate-900 sticky top-0 z-10 border-b border-slate-200 dark:border-slate-800">
                <TableRow>
                  <TableHead className="w-9 text-center py-2 px-2">
                    <input
                      type="checkbox"
                      checked={
                        approvableInPage.length > 0 &&
                        approvableInPage.every((i) => selectedIds.has(rowKey(i)))
                      }
                      onChange={() => {
                        if (
                          approvableInPage.length > 0 &&
                          approvableInPage.every((i) => selectedIds.has(rowKey(i)))
                        ) {
                          setSelectedIds(new Set())
                        } else {
                          setSelectedIds(new Set(approvableInPage.map((i) => rowKey(i))))
                        }
                      }}
                    />
                  </TableHead>
                  <TableHead className="w-10 text-center py-2 px-2">#</TableHead>
                  <TableHead className="w-28 text-center py-2 px-2">สถานะ</TableHead>
                  <TableHead className="w-24 py-2 px-2">เลขที่ใบสั่ง</TableHead>
                  <TableHead className="w-24 text-center py-2 px-2">วันที่</TableHead>
                  <TableHead className="w-16 text-center py-2 px-2">สาขา</TableHead>
                  <TableHead className="py-2 px-2">ผู้จำหน่าย / ติดตั้ง</TableHead>
                  <TableHead className="py-2 px-2">เลขตัวถัง / แบบรถ</TableHead>
                  <TableHead className="w-28 text-right py-2 px-2">ยอดเงิน</TableHead>
                  <TableHead className="w-52 text-center py-2 px-2">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-32 text-center text-slate-500">
                      <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                      กำลังโหลดข้อมูล...
                    </TableCell>
                  </TableRow>
                ) : paginatedItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-32 text-center text-slate-400">
                      ไม่พบรายการใบสั่งติดตั้งอุปกรณ์ตกแต่งในช่วงเวลาที่เลือก
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedItems.map((row, idx) => {
                    const key = rowKey(row)
                    const isSelected = activeRow ? rowKey(activeRow) === key : false
                    return (
                      <TableRow
                        key={key}
                        onClick={() => setActiveRow(row)}
                        onDoubleClick={() => handleOpenDetail(row)}
                        className={cn(
                          "cursor-pointer border-b border-slate-100 dark:border-slate-800 hover:bg-blue-50/60 dark:hover:bg-slate-800/60",
                          isSelected && "!bg-amber-50 dark:!bg-amber-950/30"
                        )}
                      >
                        <TableCell
                          className="text-center py-1.5 px-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {row.is_approvable && (
                            <input
                              type="checkbox"
                              checked={selectedIds.has(key)}
                              onChange={() => {
                                const next = new Set(selectedIds)
                                if (next.has(key)) next.delete(key)
                                else next.add(key)
                                setSelectedIds(next)
                              }}
                            />
                          )}
                        </TableCell>
                        <TableCell className="text-center py-1.5 px-2 font-mono text-slate-500">
                          {(page - 1) * PAGE_SIZE + idx + 1}
                        </TableCell>
                        <TableCell className="text-center py-1.5 px-2">
                          <Badge
                            className={cn(
                              "text-[10px] font-semibold",
                              row.status !== "A"
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : row.app_code === "Y"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-amber-50 text-amber-700 border-amber-200"
                            )}
                          >
                            {row.status_name}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-1.5 px-2 font-mono font-bold text-slate-900 dark:text-white">
                          {row.order_no}
                        </TableCell>
                        <TableCell className="text-center py-1.5 px-2 font-mono">
                          {row.order_date_formatted || "-"}
                        </TableCell>
                        <TableCell className="text-center py-1.5 px-2 font-mono">
                          {row.branch_code}
                        </TableCell>
                        <TableCell className="py-1.5 px-2 truncate max-w-[240px]">
                          {row.vendor_code_formatted
                            ? `${row.vendor_code_formatted} — ${row.vendor_name}`
                            : row.vendor_name || "-"}
                        </TableCell>
                        <TableCell className="py-1.5 px-2">
                          <div className="font-mono text-slate-800 dark:text-slate-200">
                            {row.chassis_no || "-"}
                          </div>
                          <div className="text-[11px] text-slate-500">{row.model_name || "-"}</div>
                        </TableCell>
                        <TableCell className="text-right py-1.5 px-2 font-mono font-semibold">
                          {formatCurrency(row.total_amount)}
                        </TableCell>
                        <TableCell
                          className="text-center py-1.5 px-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenDetail(row)}
                              className={cn(
                                "h-6 px-2 text-[11px] gap-1",
                                row.is_approvable
                                  ? "text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                                  : "text-slate-700"
                              )}
                            >
                              {row.is_approvable ? (
                                <>
                                  <CheckCircle2 className="w-3 h-3" /> อนุมัติ
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3 h-3" /> ดูข้อมูล
                                </>
                              )}
                            </Button>
                            {row.is_unapprovable && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setCancelTarget(row)}
                                className="h-6 px-2 text-[11px] gap-1 text-rose-600 border-rose-300 hover:bg-rose-50"
                              >
                                <XCircle className="w-3 h-3" /> ยกเลิก
                              </Button>
                            )}
                            {row.status === "A" && row.prt_code === "Y" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setResetPrintTarget(row)}
                                className="h-6 w-6 p-0 text-amber-600 hover:text-amber-800 hover:bg-amber-50"
                                title="รีเซ็ตสถานะการพิมพ์"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => handleOpenPrint(row)}
                              className="h-6 w-6 p-0 text-slate-500 hover:text-slate-900"
                              title="พิมพ์ใบสั่งติดตั้ง"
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

          <div className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
            <div className="px-3.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-4 text-slate-600 dark:text-slate-300">
                <span>
                  ทั้งหมด <strong className="text-slate-900 dark:text-white">{items.length}</strong>{" "}
                  รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)
                </span>
                <span>
                  ยอดรวมสะสม{" "}
                  <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(totalAmount)}
                  </strong>{" "}
                  บาท
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-7 px-2 text-xs"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </Button>
                <span className="px-2 font-mono text-xs text-slate-700 dark:text-slate-300">
                  หน้า {page} / {totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-7 px-2 text-xs"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <div className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={fetchData}
                  className="h-7 text-xs gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  รีเฟรชข้อมูล
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExportExcel}
                  className="h-7 text-xs gap-1.5 text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  ส่งออก Excel
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={selectedIds.size === 0}
                  onClick={() => setOpenBatchConfirm(true)}
                  className="h-7 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  อนุมัติที่เลือก ({selectedIds.size}) (F1)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => router.push("/car-sales")}
                  className="h-7 text-xs gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  ออก (F3)
                </Button>
              </div>
            </div>
          </div>
        </>
      ) : (
        <Crm260Screen2
          loadingDetail={loadingDetail}
          detail={detail}
          rejectReasons={rejectReasons}
          approveCode={approveCode}
          setApproveCode={setApproveCode}
          rejectReason={rejectReason}
          setRejectReason={setRejectReason}
          note1={note1}
          setNote1={setNote1}
          formError={formError}
          clearError={() => setFormError(null)}
          isProcessing={isProcessing}
          onConfirmApprove={handleConfirmApprove}
          onRequestCancelApproval={(d) => setCancelTarget(d)}
          onRequestResetPrint={(d) => setResetPrintTarget(d)}
          onOpenPrint={(d) => setPrintDetail(d)}
          onBack={() => setScreen("list")}
        />
      )}

      <Crm260Modals
        isProcessing={isProcessing}
        cancelTarget={cancelTarget}
        onCloseCancel={() => setCancelTarget(null)}
        onConfirmCancelApproval={handleConfirmCancelApproval}
        resetPrintTarget={resetPrintTarget}
        onCloseResetPrint={() => setResetPrintTarget(null)}
        onConfirmResetPrint={handleConfirmResetPrint}
        openBatchConfirm={openBatchConfirm}
        batchCount={selectedIds.size}
        onCloseBatchConfirm={() => setOpenBatchConfirm(false)}
        onConfirmBatchApprove={handleConfirmBatchApprove}
      />

      <Crm260PrintModal
        open={!!printDetail}
        detail={printDetail}
        onClose={() => setPrintDetail(null)}
      />
    </div>
  )
}
