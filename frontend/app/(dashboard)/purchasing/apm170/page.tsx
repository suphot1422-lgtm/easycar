"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search,
  RefreshCw,
  Printer,
  Download,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Building2,
  AlertCircle,
  X,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  FileText,
  DollarSign,
  UserCheck,
  CheckSquare,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, thaiBahtText, as400SortCompare } from "@/lib/utils"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

function getTodayAS400Date(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

interface TaxInvoiceItem {
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  dept_code: string
  dept_name: string
  fiscal_year: number
  vendor_code: string
  vendor_name: string
  doc_code: string
  invoice_no: string
  seq_no: number
  invoice_date: number
  invoice_date_formatted: string
  due_date: number
  due_date_formatted: string
  invoice_amount: number
  balance_amount: number
  is_approved: boolean
  approval_status: string
  expense_code: string
  expense_name: string
  approved_by: string
  approved_date: number | null
  approved_date_formatted: string
}

interface APM170Summary {
  total_count: number
  pending_count: number
  approved_count: number
  total_amount: number
  pending_amount: number
  approved_amount: number
}

export default function APM170Page() {
  const router = useRouter()

  // Data states
  const [invoices, setInvoices] = useState<TaxInvoiceItem[]>([])
  const [summary, setSummary] = useState<APM170Summary>({
    total_count: 0,
    pending_count: 0,
    approved_count: 0,
    total_amount: 0,
    pending_amount: 0,
    approved_amount: 0,
  })
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  // Filter states
  const [companyCode, setCompanyCode] = useState<string>("99")
  const [branchCode, setBranchCode] = useState<string>("ALL")
  const [deptCode, setDeptCode] = useState<string>("ALL")
  const [statusFilter, setStatusFilter] = useState<string>("PENDING")
  const [searchTerm, setSearchTerm] = useState<string>("")
  const [vendorFilter, setVendorFilter] = useState<string>("")
  const [dateFrom, setDateFrom] = useState<string>(() => {
    const today = new Date()
    const m = String(today.getMonth() + 1).padStart(2, "0")
    const y = String(today.getFullYear()).slice(-2)
    return `01/${m}/${y}`
  })
  const [dateTo, setDateTo] = useState<string>(() => {
    const today = new Date()
    const d = String(today.getDate()).padStart(2, "0")
    const m = String(today.getMonth() + 1).padStart(2, "0")
    const y = String(today.getFullYear()).slice(-2)
    return `${d}/${m}/${y}`
  })

  // Screen state: 'list' (SFL03) or 'confirm' (SFL04 / HLP04)
  const [currentScreen, setCurrentScreen] = useState<"list" | "confirm">("list")

  // Selection states (Map key: `${company_code}_${branch_code}_${vendor_code}_${invoice_no}_${seq_no}`)
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set())

  // Approval Form states (Screen 2)
  const [approvalDate, setApprovalDate] = useState<string>(getTodayAS400Date())
  const [approverUser, setApproverUser] = useState<string>("ADMIN")
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)

  // Modal Report Preview (APR170)
  const [showReportModal, setShowReportModal] = useState<boolean>(false)

  // Pagination states (Rule 12: pageSize = 10 strictly)
  const [page, setPage] = useState<number>(1)
  const pageSize = 10

  // Fetch Invoices
  const fetchInvoices = useCallback(async () => {
    setIsLoading(true)
    setErrorMsg(null)
    try {
      const params = new URLSearchParams()
      if (companyCode) params.set("company_code", companyCode)
      if (branchCode) params.set("branch_code", branchCode)
      if (deptCode && deptCode !== "ALL") params.set("dept_code", deptCode)
      if (statusFilter) params.set("status", statusFilter)
      if (vendorFilter) params.set("vendor_code", vendorFilter)
      if (dateFrom) params.set("date_from", dateFrom)
      if (dateTo) params.set("date_to", dateTo)
      if (searchTerm) params.set("search", searchTerm)
      params.set("limit", "1000")

      const res = await fetch(`${API_BASE}/api/purchasing/apm170/invoices?${params.toString()}`)
      if (!res.ok) {
        throw new Error(`โหลดข้อมูลไม่สำเร็จ (${res.status})`)
      }
      const data = await res.json()
      setInvoices(data.items || [])
      if (data.summary) {
        setSummary(data.summary)
      }
    } catch (err: any) {
      console.error(err)
      setErrorMsg(err.message || "เกิดข้อผิดพลาดในการดึงข้อมูลใบกำกับภาษี")
    } finally {
      setIsLoading(false)
    }
  }, [companyCode, branchCode, deptCode, statusFilter, vendorFilter, dateFrom, dateTo, searchTerm])

  useEffect(() => {
    fetchInvoices()
  }, [fetchInvoices])

  // Filtered & Sorted items with as400SortCompare (Rule 6)
  const filteredItems = useMemo(() => {
    let result = [...invoices]

    if (searchTerm.trim()) {
      const term = searchTerm.trim().toLowerCase()
      result = result.filter(
        (it) =>
          it.invoice_no.toLowerCase().includes(term) ||
          it.vendor_code.toLowerCase().includes(term) ||
          it.vendor_name.toLowerCase().includes(term) ||
          it.expense_code.toLowerCase().includes(term) ||
          it.expense_name.toLowerCase().includes(term)
      )
    }

    // Sort by Pending first, then date descending, then natural sort on invoice_no
    return result.sort((a, b) => {
      if (a.is_approved !== b.is_approved) {
        return a.is_approved ? 1 : -1
      }
      if (a.invoice_date !== b.invoice_date) {
        return b.invoice_date - a.invoice_date
      }
      return as400SortCompare(a.invoice_no, b.invoice_no)
    })
  }, [invoices, searchTerm])

  // Pagination calculation (strictly 10 rows per page per Rule 12)
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredItems.slice(start, start + pageSize)
  }, [filteredItems, page, pageSize])

  // Reset page to 1 when search or filter changes
  useEffect(() => {
    setPage(1)
  }, [searchTerm, companyCode, branchCode, deptCode, statusFilter])

  // Selection helpers
  const getItemKey = (it: TaxInvoiceItem) =>
    `${it.company_code}_${it.branch_code}_${it.vendor_code}_${it.invoice_no}_${it.seq_no}`

  const toggleSelect = (it: TaxInvoiceItem) => {
    const key = getItemKey(it)
    const next = new Set(selectedKeys)
    if (next.has(key)) {
      next.delete(key)
    } else {
      next.add(key)
    }
    setSelectedKeys(next)
  }

  const selectAllOnPage = () => {
    const next = new Set(selectedKeys)
    paginatedItems.forEach((it) => {
      if (!it.is_approved) {
        next.add(getItemKey(it))
      }
    })
    setSelectedKeys(next)
  }

  const clearSelection = () => {
    setSelectedKeys(new Set())
  }

  // Selected Items List
  const selectedItemsList = useMemo(() => {
    return invoices.filter((it) => selectedKeys.has(getItemKey(it)))
  }, [invoices, selectedKeys])

  // Selected Amount
  const selectedTotalAmount = useMemo(() => {
    return selectedItemsList.reduce((acc, it) => acc + it.invoice_amount, 0)
  }, [selectedItemsList])

  // Switch to Screen 2 (Confirm Approval)
  const handleProceedToConfirm = () => {
    if (selectedKeys.size === 0) {
      setErrorMsg("กรุณาเลือกใบกำกับภาษีที่ต้องการอนุมัติอย่างน้อย 1 รายการ")
      return
    }
    setErrorMsg(null)
    setCurrentScreen("confirm")
  }

  // Execute Approval (F1)
  const handleApproveInvoices = async () => {
    if (selectedItemsList.length === 0) {
      setErrorMsg("ไม่มีรายการที่เลือก")
      return
    }

    setIsSubmitting(true)
    setErrorMsg(null)
    setSuccessMsg(null)

    try {
      const payload = {
        approved_date: approvalDate,
        user_id: approverUser,
        company_code: companyCode,
        branch_code: branchCode,
        items: selectedItemsList.map((it) => ({
          company_code: it.company_code,
          branch_code: it.branch_code,
          dept_code: it.dept_code,
          vendor_code: it.vendor_code,
          doc_code: it.doc_code,
          invoice_no: it.invoice_no,
          seq_no: it.seq_no,
          amount: it.invoice_amount,
          invoice_date: it.invoice_date_formatted,
        })),
      }

      const res = await fetch(`${API_BASE}/api/purchasing/apm170/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.detail || "บันทึกการอนุมัติไม่สำเร็จ")
      }

      const result = await res.json()
      setSuccessMsg(result.message || "อนุมัติปล่อยใบกำกับภาษีสำเร็จเรียบร้อยแล้ว")
      setSelectedKeys(new Set())
      setCurrentScreen("list")
      fetchInvoices()
    } catch (err: any) {
      console.error(err)
      setErrorMsg(err.message || "เกิดข้อผิดพลาดในการบันทึกการอนุมัติ")
    } finally {
      setIsSubmitting(false)
    }
  }

  // Revert / Cancel Approval
  const handleUnapproveItem = async (it: TaxInvoiceItem) => {
    if (!confirm(`ต้องการยกเลิกการอนุมัติใบกำกับภาษีเลขที่ ${it.invoice_no} หรือไม่?`)) {
      return
    }
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm170/unapprove`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: [
            {
              company_code: it.company_code,
              branch_code: it.branch_code,
              dept_code: it.dept_code,
              vendor_code: it.vendor_code,
              doc_code: it.doc_code,
              invoice_no: it.invoice_no,
              seq_no: it.seq_no,
              amount: it.invoice_amount,
            },
          ],
        }),
      })
      if (!res.ok) {
        throw new Error("ยกเลิกการอนุมัติไม่สำเร็จ")
      }
      setSuccessMsg(`ยกเลิกการอนุมัติใบกำกับเลขที่ ${it.invoice_no} สำเร็จ`)
      fetchInvoices()
    } catch (err: any) {
      setErrorMsg(err.message || "เกิดข้อผิดพลาดในการยกเลิก")
    }
  }

  // Export to CSV with UTF-8 BOM
  const handleExportCSV = () => {
    if (filteredItems.length === 0) return

    const headers = [
      "บริษัท",
      "สาขา",
      "แผนก",
      "เลขที่ใบกำกับภาษี",
      "วันที่ใบกำกับ",
      "รหัสผู้จำหน่าย",
      "ชื่อผู้จำหน่าย",
      "รหัสค่าใช้จ่าย",
      "ชื่อค่าใช้จ่าย",
      "ยอดเงินใบกำกับภาษี",
      "สถานะการอนุมัติ",
      "ผู้อนุมัติ",
      "วันที่อนุมัติ",
    ]

    const rows = filteredItems.map((it) => [
      it.company_code,
      it.branch_code,
      it.dept_name || it.dept_code,
      `"${it.invoice_no}"`,
      it.invoice_date_formatted,
      it.vendor_code,
      `"${it.vendor_name.replace(/"/g, '""')}"`,
      `"${it.expense_code}"`,
      `"${it.expense_name.replace(/"/g, '""')}"`,
      it.invoice_amount.toFixed(2),
      it.is_approved ? "อนุมัติแล้ว" : "รออนุมัติ",
      it.approved_by,
      it.approved_date_formatted || "",
    ])

    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n")
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.setAttribute("download", `APM170_Tax_Invoices_${companyCode}_${getTodayAS400Date().replace(/\//g, "")}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  // Keyboard Shortcuts (F1, F2, F3, F5, F12, Enter, PageUp, PageDown)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/purchasing")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchInvoices()
      } else if (e.key === "F2" && currentScreen === "list") {
        e.preventDefault()
        selectAllOnPage()
      } else if (e.key === "Enter" && currentScreen === "list" && selectedKeys.size > 0) {
        e.preventDefault()
        handleProceedToConfirm()
      } else if (e.key === "F1" && currentScreen === "confirm") {
        e.preventDefault()
        handleApproveInvoices()
      } else if (e.key === "F12" && currentScreen === "confirm") {
        e.preventDefault()
        setCurrentScreen("list")
      } else if (e.key === "PageUp" && currentScreen === "list") {
        e.preventDefault()
        setPage((p) => Math.max(1, p - 1))
      } else if (e.key === "PageDown" && currentScreen === "list") {
        e.preventDefault()
        setPage((p) => Math.min(totalPages, p + 1))
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [currentScreen, selectedKeys, selectedItemsList, approvalDate, approverUser, totalPages, fetchInvoices])

  return (
    <div className={`flex flex-col ${currentScreen === "list" ? "h-full overflow-hidden" : "h-full overflow-auto"} bg-slate-50 dark:bg-slate-950 font-sans text-xs`}>
      
      {/* ── Top Header / Breadcrumb (shrink-0 per Rule 12, Clean Thai standard per Rule 5) ── */}
      <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-slate-500 text-xs">ระบบจัดซื้อและรับสินค้า</span>
            <span className="text-slate-400">/</span>
            <span className="font-bold text-slate-800 dark:text-slate-100 text-sm flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              APM170
            </span>
            <span className="text-slate-700 dark:text-slate-200 font-semibold text-xs">
              อนุมัติวงเงินทำจ่าย
            </span>
            <span className="text-[11px] text-slate-400 hidden lg:inline">
              (Online Approved Invoice Amount As Request)
            </span>
            <Badge variant="outline" className="text-[10px] font-mono text-emerald-700 bg-emerald-50 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300">
              APM170
            </Badge>
          </div>

          {/* Quick Stats Badges */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 text-amber-800 dark:text-amber-300 text-[11px] shadow-xs">
              <Clock className="h-3 w-3 text-amber-600 dark:text-amber-400" />
              <span className="font-medium">รอปล่อยจ่าย:</span>
              <strong className="font-bold font-mono">{summary.pending_count.toLocaleString()}</strong>
              <span className="text-amber-700 dark:text-amber-400/80">({formatCurrency(summary.pending_amount)} บ.)</span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/40 text-emerald-800 dark:text-emerald-300 text-[11px] shadow-xs">
              <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
              <span className="font-medium">ปล่อยจ่ายแล้ว:</span>
              <strong className="font-bold font-mono">{summary.approved_count.toLocaleString()}</strong>
              <span className="text-emerald-700 dark:text-emerald-400/80">({formatCurrency(summary.approved_amount)} บ.)</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Global Alerts (shrink-0) ── */}
      {errorMsg && (
        <div className="shrink-0 px-4 pt-2">
          <div className="p-2.5 rounded bg-rose-50 dark:bg-rose-950/70 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-center justify-between shadow-xs animate-in fade-in">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button onClick={() => setErrorMsg(null)} className="text-rose-500 hover:text-rose-800 p-0.5">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {successMsg && (
        <div className="shrink-0 px-4 pt-2">
          <div className="p-2.5 rounded bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center justify-between shadow-xs animate-in fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
            <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 hover:text-emerald-800 p-0.5">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          SCREEN 1: Subfile List of Invoices (SFL03 / CTL03)
      ═══════════════════════════════════════════════════════════════ */}
      {currentScreen === "list" && (
        <>
          {/* Filter Panel (shrink-0 per Rule 12) */}
          <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 text-xs shadow-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2.5 items-end">
              {/* Company (Rule 5: Always Thai Full Name) */}
              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                  บริษัท
                </label>
                <select
                  value={companyCode}
                  onChange={(e) => setCompanyCode(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                >
                  <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
                  <option value="77">77 — บ.ระยองอีซูซุบริการ จก.</option>
                  <option value="88">88 — บ.กลุ่มระยองอีซูซุ จก.</option>
                  <option value="ALL">ทั้งหมดทุกบริษัท</option>
                </select>
              </div>

              {/* Branch (Rule 5: Always Thai Full Name) */}
              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                  สาขา
                </label>
                <select
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                >
                  <option value="ALL">ทั้งหมดทุกสาขา</option>
                  <option value="00">00 — สำนักงานใหญ่</option>
                  <option value="01">01 — สาขา 1</option>
                </select>
              </div>

              {/* Department */}
              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                  แผนก
                </label>
                <select
                  value={deptCode}
                  onChange={(e) => setDeptCode(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                >
                  <option value="ALL">ทั้งหมดทุกแผนก</option>
                  <option value="01">01 — แผนกจัดซื้อ / รถยนต์</option>
                  <option value="02">02 — อะไหล่</option>
                  <option value="03">03 — บริการรถเล็ก</option>
                  <option value="40">40 — ธุรการ/จัดซื้อ</option>
                  <option value="44">44 — การเงิน</option>
                </select>
              </div>

              {/* Status Toggle */}
              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                  สถานะการปล่อยจ่าย
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-semibold"
                >
                  <option value="PENDING">รอปล่อยจ่าย (Pending)</option>
                  <option value="APPROVED">ปล่อยจ่ายแล้ว (Approved)</option>
                  <option value="ALL">ทั้งหมด (All)</option>
                </select>
              </div>

              {/* Instant Search Bar */}
              <div className="sm:col-span-2 lg:col-span-2">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                  ค้นหาทันที
                </label>
                <div className="relative">
                  <Search className="h-3.5 w-3.5 absolute left-2.5 top-2 text-slate-400" />
                  <Input
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="เลขที่ใบกำกับ, รหัส/ชื่อผู้ขาย, รหัสค่าใช้จ่าย..."
                    className="pl-8 bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-xs h-7 text-slate-800 dark:text-slate-200"
                  />
                  {searchTerm && (
                    <button
                      onClick={() => setSearchTerm("")}
                      className="absolute right-2.5 top-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Main Data Table Container (flex-1 overflow-auto per Rule 12, sticky header, strictly bounded) */}
          <div className="flex-1 overflow-auto bg-white dark:bg-slate-900 shadow-inner">
            <Table className="text-xs w-full border-collapse">
              <TableHeader className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-800/95 backdrop-blur shadow-xs border-b border-slate-200 dark:border-slate-700">
                <TableRow className="h-7 hover:bg-transparent border-slate-200 dark:border-slate-700">
                  <TableHead className="w-12 text-center text-slate-700 dark:text-slate-200 font-semibold text-xs py-1.5">
                    เลือก
                  </TableHead>
                  <TableHead className="w-14 text-center text-slate-700 dark:text-slate-200 font-semibold text-xs py-1.5">
                    สาขา
                  </TableHead>
                  <TableHead className="w-16 text-center text-slate-700 dark:text-slate-200 font-semibold text-xs py-1.5">
                    แผนก
                  </TableHead>
                  <TableHead className="w-24 text-center text-slate-700 dark:text-slate-200 font-semibold text-xs py-1.5">
                    วันที่ใบกำกับ
                  </TableHead>
                  <TableHead className="w-36 text-slate-700 dark:text-slate-200 font-semibold text-xs py-1.5">
                    เลขที่ใบกำกับภาษี
                  </TableHead>
                  <TableHead className="text-slate-700 dark:text-slate-200 font-semibold text-xs py-1.5">
                    ผู้จำหน่าย
                  </TableHead>
                  <TableHead className="text-slate-700 dark:text-slate-200 font-semibold text-xs py-1.5">
                    รายการค่าใช้จ่าย
                  </TableHead>
                  <TableHead className="w-28 text-right text-slate-700 dark:text-slate-200 font-semibold text-xs py-1.5">
                    ยอดเงินใบกำกับ
                  </TableHead>
                  <TableHead className="w-24 text-center text-slate-700 dark:text-slate-200 font-semibold text-xs py-1.5">
                    สถานะ
                  </TableHead>
                  <TableHead className="w-20 text-center text-slate-700 dark:text-slate-200 font-semibold text-xs py-1.5">
                    คำสั่ง
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-16 text-slate-500">
                      <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-emerald-600" />
                      กำลังโหลดข้อมูลใบกำกับภาษี...
                    </TableCell>
                  </TableRow>
                ) : paginatedItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-16 text-slate-500">
                      <FileText className="h-8 w-8 mx-auto mb-2 text-slate-400" />
                      ไม่พบรายการใบกำกับภาษีตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedItems.map((it) => {
                    const isSelected = selectedKeys.has(getItemKey(it))
                    return (
                      <TableRow
                        key={getItemKey(it)}
                        onClick={() => {
                          if (!it.is_approved) toggleSelect(it)
                        }}
                        onDoubleClick={() => {
                          if (!it.is_approved) toggleSelect(it)
                        }}
                        className={`h-8 cursor-pointer transition-colors border-b border-slate-100 dark:border-slate-800/60 text-xs ${
                          isSelected
                            ? "bg-emerald-50/80 hover:bg-emerald-100/70 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/60 border-l-4 border-l-emerald-600"
                            : it.is_approved
                            ? "bg-slate-50/50 hover:bg-slate-100/50 dark:bg-slate-900/30 dark:hover:bg-slate-900/50 opacity-80"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        }`}
                      >
                        {/* Checkbox Column */}
                        <TableCell className="text-center py-1">
                          {it.is_approved ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mx-auto" />
                          ) : (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={(e) => {
                                e.stopPropagation()
                                toggleSelect(it)
                              }}
                              className="rounded border-slate-300 dark:border-slate-700 text-emerald-600 focus:ring-emerald-500 h-4 w-4 cursor-pointer"
                            />
                          )}
                        </TableCell>

                        {/* Branch */}
                        <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 py-1">
                          {it.branch_code}
                        </TableCell>

                        {/* Dept */}
                        <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 py-1">
                          <span title={it.dept_name}>{it.dept_code}</span>
                        </TableCell>

                        {/* Invoice Date (DD/MM/YY) */}
                        <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 py-1">
                          {it.invoice_date_formatted || "-"}
                        </TableCell>

                        {/* Invoice No */}
                        <TableCell className="font-semibold text-slate-900 dark:text-slate-100 py-1 font-mono">
                          {it.invoice_no}
                        </TableCell>

                        {/* Vendor Name */}
                        <TableCell className="py-1">
                          <div className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[220px]" title={it.vendor_name}>
                            {it.vendor_name}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            รหัส: {it.vendor_code}
                          </div>
                        </TableCell>

                        {/* Expense Name */}
                        <TableCell className="py-1">
                          <div className="truncate max-w-[200px] text-slate-700 dark:text-slate-300" title={it.expense_name || it.expense_code}>
                            {it.expense_name || it.expense_code || "-"}
                          </div>
                        </TableCell>

                        {/* Invoice Amount */}
                        <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100 py-1">
                          {formatCurrency(it.invoice_amount)}
                        </TableCell>

                        {/* Status Badge */}
                        <TableCell className="text-center py-1">
                          {it.is_approved ? (
                            <Badge className="bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 text-[10px] px-1.5 py-0">
                              ปล่อยจ่ายแล้ว
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-[10px] px-1.5 py-0">
                              รอปล่อยจ่าย
                            </Badge>
                          )}
                        </TableCell>

                        {/* Action Button */}
                        <TableCell className="text-center py-1">
                          {it.is_approved ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleUnapproveItem(it)
                              }}
                              className="h-6 text-[10px] text-rose-600 dark:text-rose-400 hover:text-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 px-2"
                            >
                              ยกเลิก
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                toggleSelect(it)
                              }}
                              className={`h-6 text-[10px] px-2 ${
                                isSelected
                                  ? "text-rose-600 dark:text-rose-400 hover:text-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                  : "text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                              }`}
                            >
                              {isSelected ? "ไม่เลือก" : "เลือก"}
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
        </>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          SCREEN 2: Review & Confirm Approval (SFL04 / CTL04 / HLP04)
      ═══════════════════════════════════════════════════════════════ */}
      {currentScreen === "confirm" && (
        <div className="flex-1 overflow-auto p-4 max-w-[1400px] mx-auto w-full flex flex-col gap-4 animate-in fade-in duration-200">
          {/* Top Bar for Screen 2 */}
          <div className="flex items-center justify-between shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentScreen("list")}
              className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 gap-1.5 text-xs shadow-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              ย้อนกลับไปเลือกใหม่ (F12)
            </Button>

            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              ขั้นตอนที่ 2: ตรวจทานและยืนยันการอนุมัติปล่อยวงเงินทำจ่าย
            </span>
          </div>

          {/* Approval Parameters Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 shadow-xs grid grid-cols-1 md:grid-cols-3 gap-3.5 shrink-0">
            {/* Approval Date (RDV#) */}
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 block flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                วันที่อนุมัติปล่อยจ่าย (DD/MM/YY)
              </label>
              <AS400DatePicker
                value={approvalDate}
                onChange={(val) => setApprovalDate(val)}
                className="w-full bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold"
              />
            </div>

            {/* Approver User */}
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 block flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                รหัสผู้อนุมัติ (User ID)
              </label>
              <Input
                value={approverUser}
                onChange={(e) => setApproverUser(e.target.value.toUpperCase())}
                maxLength={10}
                className="bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold uppercase h-8"
              />
            </div>

            {/* Grand Total Highlight */}
            <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-700/40 rounded-lg p-2.5 flex flex-col justify-between shadow-xs">
              <div className="text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center justify-between">
                <span>ยอดเงินรวมที่ต้องการปล่อยจ่าย:</span>
                <span className="font-mono font-bold text-xs text-emerald-700 dark:text-emerald-400">
                  {selectedItemsList.length} รายการ
                </span>
              </div>
              <div className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-300 text-right">
                {formatCurrency(selectedTotalAmount)} บาท
              </div>
              <div className="text-[10px] text-emerald-800/80 dark:text-emerald-400/80 text-right italic truncate">
                ({thaiBahtText(selectedTotalAmount)})
              </div>
            </div>
          </div>

          {/* Selected Invoices Table */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex-1 flex flex-col overflow-hidden">
            <div className="p-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                รายการใบกำกับภาษีที่เลือกเพื่อปล่อยจ่าย ({selectedItemsList.length} รายการ)
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                กดปุ่ม "ยืนยันอนุมัติปล่อยใบกำกับภาษี (F1)" เพื่อบันทึกเข้าสู่ระบบ
              </span>
            </div>

            <div className="flex-1 overflow-auto max-h-[380px]">
              <Table className="text-xs w-full">
                <TableHeader className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
                  <TableRow className="border-slate-200 dark:border-slate-800 hover:bg-transparent h-7">
                    <TableHead className="w-12 text-center text-slate-700 dark:text-slate-300 font-semibold text-xs">
                      #
                    </TableHead>
                    <TableHead className="w-32 text-slate-700 dark:text-slate-300 font-semibold text-xs">
                      เลขที่ใบกำกับ
                    </TableHead>
                    <TableHead className="w-24 text-center text-slate-700 dark:text-slate-300 font-semibold text-xs">
                      วันที่
                    </TableHead>
                    <TableHead className="text-slate-700 dark:text-slate-300 font-semibold text-xs">
                      ผู้จำหน่าย / เจ้าหนี้
                    </TableHead>
                    <TableHead className="w-20 text-center text-slate-700 dark:text-slate-300 font-semibold text-xs">
                      แผนก
                    </TableHead>
                    <TableHead className="text-slate-700 dark:text-slate-300 font-semibold text-xs">
                      รายการค่าใช้จ่าย
                    </TableHead>
                    <TableHead className="w-28 text-right text-slate-700 dark:text-slate-300 font-semibold text-xs">
                      ยอดเงิน
                    </TableHead>
                    <TableHead className="w-16 text-center text-slate-700 dark:text-slate-300 font-semibold text-xs">
                      ตัดออก
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selectedItemsList.map((it, idx) => (
                    <TableRow key={getItemKey(it)} className="border-slate-100 dark:border-slate-800/60 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40 h-8">
                      <TableCell className="text-center font-mono text-slate-400 py-1">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="font-semibold text-slate-900 dark:text-slate-100 font-mono py-1">
                        {it.invoice_no}
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 py-1">
                        {it.invoice_date_formatted}
                      </TableCell>
                      <TableCell className="text-slate-800 dark:text-slate-200 py-1">
                        <span className="font-medium">{it.vendor_name}</span>
                        <span className="text-[10px] text-slate-400 font-mono ml-1.5">
                          ({it.vendor_code})
                        </span>
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 py-1">
                        {it.dept_name || it.dept_code}
                      </TableCell>
                      <TableCell className="text-slate-700 dark:text-slate-300 py-1">
                        {it.expense_name || it.expense_code || "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100 py-1">
                        {formatCurrency(it.invoice_amount)}
                      </TableCell>
                      <TableCell className="text-center py-1">
                        <button
                          onClick={() => toggleSelect(it)}
                          title="ตัดรายการนี้ออก"
                          className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          LOCKED 2-LINE FOOTER (Rule 10 & 12 Architecture)
      ═══════════════════════════════════════════════════════════════ */}
      <footer className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-lg text-xs">
        {/* Line 1: Pagination & Selection Statistics */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 border-b border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2 flex-wrap">
            <span>
              ทั้งหมด: <strong className="font-mono text-slate-800 dark:text-slate-200">{filteredItems.length.toLocaleString()}</strong> รายการ (แสดงหน้าละ {pageSize} แถว)
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span>
              รอปล่อยจ่าย: <strong className="font-mono text-amber-600 dark:text-amber-400">{summary.pending_count.toLocaleString()}</strong> รายการ ({formatCurrency(summary.pending_amount)} บ.)
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span>
              ปล่อยจ่ายแล้ว: <strong className="font-mono text-emerald-600 dark:text-emerald-400">{summary.approved_count.toLocaleString()}</strong> รายการ ({formatCurrency(summary.approved_amount)} บ.)
            </span>
            {selectedKeys.size > 0 && (
              <>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800/60">
                  เลือกแล้ว: {selectedKeys.size} รายการ (รวม {formatCurrency(selectedTotalAmount)} บาท)
                </span>
              </>
            )}
          </div>

          {/* Page Controls for Screen 1 */}
          {currentScreen === "list" && (
            <div className="flex items-center gap-1.5 ml-auto">
              <span className="text-slate-600 dark:text-slate-400 font-mono">
                หน้า {page} / {totalPages}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-6 px-2 text-[11px] border-slate-300 dark:border-slate-700 disabled:opacity-30"
                  title="ก่อนหน้า (PageUp)"
                >
                  <ChevronLeft className="h-3 w-3 mr-0.5" />
                  ก่อนหน้า
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-6 px-2 text-[11px] border-slate-300 dark:border-slate-700 disabled:opacity-30"
                  title="ถัดไป (PageDown)"
                >
                  ถัดไป
                  <ChevronRight className="h-3 w-3 ml-0.5" />
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Line 2: Function Keys Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            {currentScreen === "list" ? (
              <>
                <Button
                  onClick={handleProceedToConfirm}
                  disabled={selectedKeys.size === 0}
                  className="h-7 bg-emerald-600 hover:bg-emerald-500 text-white font-bold gap-1 text-xs shadow-xs disabled:opacity-40"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  ตรวจทานเพื่อปล่อยจ่าย (Enter)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={selectAllOnPage}
                  className="h-7 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                >
                  <CheckSquare className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 mr-1" />
                  เลือกทั้งหมดในหน้านี้ (F2)
                </Button>

                {selectedKeys.size > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={clearSelection}
                    className="h-7 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    ล้างการเลือก ({selectedKeys.size})
                  </Button>
                )}

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowReportModal(true)}
                  className="h-7 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs gap-1"
                >
                  <Printer className="h-3 w-3 text-slate-500" />
                  พิมพ์รายงานประจำวัน (APR170)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportCSV}
                  className="h-7 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs gap-1"
                >
                  <Download className="h-3 w-3 text-slate-500" />
                  ส่งออก Excel (.csv)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchInvoices}
                  className="h-7 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs gap-1"
                >
                  <RefreshCw className="h-3 w-3 text-slate-500" />
                  รีเฟรช (F5)
                </Button>

                <span className="text-[11px] text-slate-400 hidden xl:inline ml-2">
                  (ดับเบิลคลิกแถวเพื่อเลือก/สลับสถานะ)
                </span>
              </>
            ) : (
              <>
                <Button
                  onClick={handleApproveInvoices}
                  disabled={isSubmitting || selectedItemsList.length === 0}
                  className="h-7 bg-emerald-600 hover:bg-emerald-500 text-white font-bold gap-1 text-xs shadow-xs disabled:opacity-40"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  ยืนยันอนุมัติปล่อยใบกำกับภาษี (F1)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentScreen("list")}
                  className="h-7 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs gap-1"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  ย้อนกลับไปเลือกใหม่ (F12)
                </Button>
              </>
            )}
          </div>

          {/* F3 Exit Button pinned to far right */}
          <div className="ml-auto">
            <Button
              variant="destructive"
              size="sm"
              onClick={() => router.push("/purchasing")}
              className="h-7 bg-rose-700 hover:bg-rose-600 text-white font-semibold text-xs px-3 shadow-xs"
            >
              ออก (F3)
            </Button>
          </div>
        </div>
      </footer>

      {/* ── Modal: Print Daily RV Approving Report (APR170) per Rule 9: showClose={false} ── */}
      <Dialog open={showReportModal} onOpenChange={setShowReportModal}>
        <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden" showClose={false}>
          <DialogHeader className="p-3.5 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
            <DialogTitle className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Printer className="h-4 w-4 text-emerald-600" />
              พิมพ์รายงานการปล่อยใบกำกับภาษีประจำวัน (APR170)
            </DialogTitle>
          </DialogHeader>

          <div className="p-6 overflow-y-auto space-y-4 font-mono text-xs bg-white text-slate-900 flex-1">
            <div className="text-center border-b pb-3 border-slate-200">
              <div className="font-bold text-base">บ.ระยองอีซูซุเซลส์ จก.</div>
              <div className="text-sm font-semibold mt-1">
                รายงานการปล่อยใบกำกับภาษีตามวงเงินเพื่อทำจ่าย (APR170)
              </div>
              <div className="text-xs text-slate-600 mt-1">
                ณ วันที่: {approvalDate || getTodayAS400Date()} | ผู้อนุมัติ: {approverUser}
              </div>
            </div>

            <div className="flex justify-between text-xs py-1 border-b border-slate-300">
              <span>จำนวนรายการทั้งหมด: {filteredItems.length} รายการ</span>
              <span>
                ยอดเงินรวมทั้งสิ้น: {formatCurrency(filteredItems.reduce((a, b) => a + b.invoice_amount, 0))} บาท
              </span>
            </div>

            <table className="w-full text-[11px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-400 text-slate-700">
                  <th className="py-1">สาขา</th>
                  <th className="py-1">แผนก</th>
                  <th className="py-1">เลขที่ใบกำกับ</th>
                  <th className="py-1">วันที่</th>
                  <th className="py-1">ผู้จำหน่าย</th>
                  <th className="py-1 text-right">ยอดเงิน (บาท)</th>
                  <th className="py-1 text-center">สถานะ</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.slice(0, 30).map((it) => (
                  <tr key={getItemKey(it)} className="border-b border-slate-200">
                    <td className="py-1">{it.branch_code}</td>
                    <td className="py-1">{it.dept_code}</td>
                    <td className="py-1 font-semibold">{it.invoice_no}</td>
                    <td className="py-1">{it.invoice_date_formatted}</td>
                    <td className="py-1 truncate max-w-[180px]">{it.vendor_name}</td>
                    <td className="py-1 text-right font-bold">{formatCurrency(it.invoice_amount)}</td>
                    <td className="py-1 text-center">
                      {it.is_approved ? "อนุมัติแล้ว" : "รออนุมัติ"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="pt-4 text-center text-xs text-slate-500">
              --- สิ้นสุดรายงาน ---
            </div>
          </div>

          <DialogFooter className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between sm:justify-between">
            <span className="text-[11px] text-slate-500">
              แสดงตัวอย่างสูงสุด 30 รายการแรก
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowReportModal(false)}
                className="text-xs h-8 border-slate-300 dark:border-slate-700"
              >
                ปิดหน้าต่าง
              </Button>
              <Button
                size="sm"
                onClick={() => window.print()}
                className="text-xs h-8 bg-emerald-600 hover:bg-emerald-500 text-white gap-1.5"
              >
                <Printer className="h-3.5 w-3.5" />
                สั่งพิมพ์
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
