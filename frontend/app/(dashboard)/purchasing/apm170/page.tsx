"use client"

import React, { useState, useEffect, useMemo } from "react"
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

// Helper for AS/400 natural collation
export function as400SortCompare(a: string, b: string): number {
  const cleanA = (a || "").trim()
  const cleanB = (b || "").trim()
  const aIsDigit = /^[0-9]/.test(cleanA)
  const bIsDigit = /^[0-9]/.test(cleanB)
  if (!aIsDigit && bIsDigit) return -1
  if (aIsDigit && !bIsDigit) return 1
  return cleanA.localeCompare(cleanB, undefined, { numeric: true, sensitivity: "base" })
}

function formatCurrency(amount: number): string {
  return amount.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function thaiBahtText(num: number): string {
  if (!num || isNaN(num)) return "ศูนย์บาทถ้วน"
  const textNum = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"]
  const textUnit = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน", "ล้าน"]

  const split = num.toFixed(2).split(".")
  let baht = split[0]
  let satang = split[1]

  let bahtStr = ""
  const len = baht.length
  for (let i = 0; i < len; i++) {
    const digit = parseInt(baht.charAt(i), 10)
    const unit = len - i - 1
    if (digit !== 0) {
      if (unit === 0 && digit === 1 && len > 1) {
        bahtStr += "เอ็ด"
      } else if (unit === 1 && digit === 2) {
        bahtStr += "ยี่"
      } else if (unit === 1 && digit === 1) {
        bahtStr += ""
      } else {
        bahtStr += textNum[digit]
      }
      bahtStr += textUnit[unit % 6]
    }
    if (unit % 6 === 0 && unit > 0) {
      bahtStr += "ล้าน"
    }
  }

  if (bahtStr === "") bahtStr = "ศูนย์"
  bahtStr += "บาท"

  if (satang === "00" || satang === "") {
    bahtStr += "ถ้วน"
  } else {
    let satangStr = ""
    const sLen = satang.length
    for (let i = 0; i < sLen; i++) {
      const digit = parseInt(satang.charAt(i), 10)
      const unit = sLen - i - 1
      if (digit !== 0) {
        if (unit === 0 && digit === 1 && sLen > 1) {
          satangStr += "เอ็ด"
        } else if (unit === 1 && digit === 2) {
          satangStr += "ยี่"
        } else if (unit === 1 && digit === 1) {
          satangStr += ""
        } else {
          satangStr += textNum[digit]
        }
        satangStr += textUnit[unit]
      }
    }
    bahtStr += satangStr + "สตางค์"
  }

  return bahtStr
}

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
  const [dateFrom, setDateFrom] = useState<string>("")
  const [dateTo, setDateTo] = useState<string>("")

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

  // Pagination states (Rule 12: pageSize = 10)
  const [page, setPage] = useState<number>(1)
  const pageSize = 10

  // Fetch Invoices
  const fetchInvoices = async () => {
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
  }

  useEffect(() => {
    fetchInvoices()
  }, [companyCode, branchCode, deptCode, statusFilter])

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

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredItems.slice(start, start + pageSize)
  }, [filteredItems, page])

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

  // Keyboard Shortcuts (F1, F2, F3, F5, F12, Enter)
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
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [currentScreen, selectedKeys, selectedItemsList, approvalDate, approverUser])

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 font-sans pb-24">
      {/* ── Breadcrumb & Header Title ── */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 shadow-sm">
        <div className="max-w-[1600px] mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-slate-500 text-sm">ระบบจัดซื้อและรับสินค้า</span>
            <span className="text-slate-400">/</span>
            <span className="font-bold text-slate-800 dark:text-slate-200 text-base flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              APM170
            </span>
            <span className="text-slate-700 dark:text-slate-300 font-medium text-sm">
              ปล่อยใบกำกับภาษี ตามวงเงิน เพื่อทำจ่าย
            </span>
            <span className="text-xs text-slate-400 hidden lg:inline">
              (Online Approved Invoice Amount As Request)
            </span>
            <Badge variant="outline" className="text-xs bg-slate-100 dark:bg-slate-800 font-mono">
              iszdta.BIKYM1
            </Badge>
            <Badge className="bg-blue-600 text-white text-xs">
              DSPF
            </Badge>
          </div>

          {/* Quick Stats Badges */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 text-amber-800 dark:text-amber-300 text-xs shadow-sm">
              <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span className="font-medium">รอปล่อยจ่าย:</span>
              <strong className="font-bold">{summary.pending_count}</strong>
              <span className="text-amber-700 dark:text-amber-400/80">({formatCurrency(summary.pending_amount)} บ.)</span>
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/40 text-emerald-800 dark:text-emerald-300 text-xs shadow-sm">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="font-medium">ปล่อยจ่ายแล้ว:</span>
              <strong className="font-bold">{summary.approved_count}</strong>
              <span className="text-emerald-700 dark:text-emerald-400/80">({formatCurrency(summary.approved_amount)} บ.)</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Main Content Area ── */}
      <main className="max-w-[1600px] mx-auto w-full px-4 pt-4 flex-1 flex flex-col">
        {/* Error Alert */}
        {errorMsg && (
          <div className="mb-3 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/70 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-center justify-between shadow-sm animate-in fade-in">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button onClick={() => setErrorMsg(null)} className="text-rose-500 hover:text-rose-800">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Success Alert */}
        {successMsg && (
          <div className="mb-3 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center justify-between shadow-sm animate-in fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
            <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 hover:text-emerald-800">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════
            SCREEN 1: Subfile List of Invoices (SFL03 / CTL03)
        ═══════════════════════════════════════════════════════════════ */}
        {currentScreen === "list" && (
          <div className="flex flex-col flex-1 gap-3">
            {/* Filter Bar */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 shadow-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 items-end">
                {/* Company */}
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                    บริษัท
                  </label>
                  <select
                    value={companyCode}
                    onChange={(e) => setCompanyCode(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="99">99 — อีซูซุระยอง</option>
                    <option value="77">77 — ระยองอีซูซุเซลส์</option>
                    <option value="88">88 — อื่นๆ</option>
                    <option value="ALL">ทั้งหมดทุกบริษัท</option>
                  </select>
                </div>

                {/* Branch */}
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                    สาขา
                  </label>
                  <select
                    value={branchCode}
                    onChange={(e) => setBranchCode(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="ALL">ทั้งหมดทุกสาขา</option>
                    <option value="00">00 — สำนักงานใหญ่</option>
                    <option value="01">01 — สาขาย่อย</option>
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
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="ALL">ทั้งหมดทุกแผนก</option>
                    <option value="01">01 — รถยนต์</option>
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
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-semibold"
                  >
                    <option value="PENDING">รอปล่อยจ่าย (Pending)</option>
                    <option value="APPROVED">ปล่อยจ่ายแล้ว (Approved)</option>
                    <option value="ALL">ทั้งหมด (All)</option>
                  </select>
                </div>

                {/* Search Bar */}
                <div className="lg:col-span-2">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                    ค้นหาทันที
                  </label>
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                    <Input
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="ค้นหาเลขที่ใบกำกับ, รหัส/ชื่อผู้ขาย, รหัสค่าใช้จ่าย..."
                      className="pl-8 bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-xs h-8 text-slate-800 dark:text-slate-200"
                    />
                    {searchTerm && (
                      <button
                        onClick={() => setSearchTerm("")}
                        className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Toolbar above table */}
              <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={selectAllOnPage}
                    className="h-7 text-xs border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 gap-1"
                  >
                    <CheckSquare className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    เลือกทั้งหมดในหน้านี้ (F2)
                  </Button>
                  {selectedKeys.size > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={clearSelection}
                      className="h-7 text-xs text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      ล้างการเลือก ({selectedKeys.size})
                    </Button>
                  )}
                  {selectedKeys.size > 0 && (
                    <span className="text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60">
                      <DollarSign className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      เลือก {selectedKeys.size} รายการ (รวม {formatCurrency(selectedTotalAmount)} บาท)
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    onClick={handleProceedToConfirm}
                    disabled={selectedKeys.size === 0}
                    className="h-7 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-bold gap-1.5 shadow-sm disabled:opacity-50"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    ตรวจทานเพื่อปล่อยจ่าย (Enter)
                  </Button>
                </div>
              </div>
            </div>

            {/* Table Container (Rule 12: max-h-[calc(100vh-390px)] min-h-[260px], inner scroll, sticky header) */}
            <div className="relative rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm max-h-[calc(100vh-390px)] min-h-[260px] overflow-y-auto">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-700 shadow-sm">
                  <TableRow className="border-slate-200 dark:border-slate-800 hover:bg-transparent">
                    <TableHead className="w-12 text-center text-slate-700 dark:text-slate-300 font-semibold text-xs py-2.5">
                      เลือก
                    </TableHead>
                    <TableHead className="w-14 text-center text-slate-700 dark:text-slate-300 font-semibold text-xs py-2.5">
                      สาขา
                    </TableHead>
                    <TableHead className="w-16 text-center text-slate-700 dark:text-slate-300 font-semibold text-xs py-2.5">
                      แผนก
                    </TableHead>
                    <TableHead className="w-24 text-center text-slate-700 dark:text-slate-300 font-semibold text-xs py-2.5">
                      วันที่ใบกำกับ
                    </TableHead>
                    <TableHead className="w-36 text-slate-700 dark:text-slate-300 font-semibold text-xs py-2.5">
                      เลขที่ใบกำกับภาษี
                    </TableHead>
                    <TableHead className="text-slate-700 dark:text-slate-300 font-semibold text-xs py-2.5">
                      ผู้จำหน่าย
                    </TableHead>
                    <TableHead className="text-slate-700 dark:text-slate-300 font-semibold text-xs py-2.5">
                      รายการค่าใช้จ่าย
                    </TableHead>
                    <TableHead className="w-28 text-right text-slate-700 dark:text-slate-300 font-semibold text-xs py-2.5">
                      ยอดเงินใบกำกับ
                    </TableHead>
                    <TableHead className="w-24 text-center text-slate-700 dark:text-slate-300 font-semibold text-xs py-2.5">
                      สถานะ
                    </TableHead>
                    <TableHead className="w-20 text-center text-slate-700 dark:text-slate-300 font-semibold text-xs py-2.5">
                      คำสั่ง
                    </TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {isLoading ? (
                    <TableRow>
                      <TableCell colSpan={10} className="text-center py-12 text-slate-500">
                        <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-emerald-600" />
                        กำลังโหลดข้อมูลใบกำกับภาษี...
                      </TableCell>
                    </TableRow>
                  ) : paginatedItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10} className="text-center py-12 text-slate-500">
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
                          className={`cursor-pointer transition-colors border-slate-100 dark:border-slate-800/60 text-xs ${
                            isSelected
                              ? "bg-emerald-50/70 hover:bg-emerald-100/70 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/60"
                              : it.is_approved
                              ? "bg-slate-50/50 hover:bg-slate-100/50 dark:bg-slate-900/30 dark:hover:bg-slate-900/50 opacity-80"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                          }`}
                        >
                          {/* Checkbox Column */}
                          <TableCell className="text-center py-2">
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
                          <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 py-2">
                            {it.branch_code}
                          </TableCell>

                          {/* Dept */}
                          <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 py-2">
                            <span title={it.dept_name}>{it.dept_code}</span>
                          </TableCell>

                          {/* Invoice Date (DD/MM/YY) */}
                          <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 py-2">
                            {it.invoice_date_formatted || "-"}
                          </TableCell>

                          {/* Invoice No */}
                          <TableCell className="font-semibold text-slate-900 dark:text-slate-100 py-2 font-mono">
                            {it.invoice_no}
                          </TableCell>

                          {/* Vendor Name */}
                          <TableCell className="py-2">
                            <div className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[200px]" title={it.vendor_name}>
                              {it.vendor_name}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono">
                              รหัส: {it.vendor_code}
                            </div>
                          </TableCell>

                          {/* Expense Name */}
                          <TableCell className="py-2">
                            <div className="truncate max-w-[180px] text-slate-700 dark:text-slate-300" title={it.expense_name || it.expense_code}>
                              {it.expense_name || it.expense_code || "-"}
                            </div>
                          </TableCell>

                          {/* Invoice Amount */}
                          <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100 py-2">
                            {formatCurrency(it.invoice_amount)}
                          </TableCell>

                          {/* Status Badge */}
                          <TableCell className="text-center py-2">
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
                          <TableCell className="text-center py-2">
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

            {/* Pagination Controls (Rule 12: Clearly above bottom footer bar) */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm">
              <div>
                แสดงแถวที่{" "}
                <strong className="text-slate-800 dark:text-slate-200 font-bold">
                  {filteredItems.length === 0 ? 0 : (page - 1) * pageSize + 1}
                </strong>{" "}
                ถึง{" "}
                <strong className="text-slate-800 dark:text-slate-200 font-bold">
                  {Math.min(page * pageSize, filteredItems.length)}
                </strong>{" "}
                จากทั้งหมด{" "}
                <strong className="text-slate-800 dark:text-slate-200 font-bold">{filteredItems.length}</strong> รายการ
                {selectedKeys.size > 0 && (
                  <span className="ml-2 text-emerald-700 dark:text-emerald-400 font-bold">
                    (เลือกแล้ว {selectedKeys.size} รายการ)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-7 px-2.5 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-30"
                >
                  <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                  ก่อนหน้า
                </Button>
                <span className="px-2 text-slate-700 dark:text-slate-300 font-mono font-medium">
                  {page} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-7 px-2.5 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-30"
                >
                  ถัดไป
                  <ChevronRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════
            SCREEN 2: Review & Confirm Approval (SFL04 / CTL04 / HLP04)
        ═══════════════════════════════════════════════════════════════ */}
        {currentScreen === "confirm" && (
          <div className="flex flex-col gap-4 animate-in fade-in duration-200">
            {/* Top Navigation Back */}
            <div className="flex items-center justify-between">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentScreen("list")}
                className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 gap-1.5 text-xs shadow-sm"
              >
                <ArrowLeft className="h-4 w-4" />
                ย้อนกลับไปเลือกใหม่ (F12)
              </Button>

              <div className="text-right">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  หน้าจอยืนยันตาม AS/400 APM170 CTL04
                </span>
              </div>
            </div>

            {/* Approval Parameters Card */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Approval Date (RDV#) */}
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                  วันที่อนุมัติปล่อยจ่าย (DD/MM/YY)
                </label>
                <AS400DatePicker
                  value={approvalDate}
                  onChange={(val) => setApprovalDate(val)}
                  className="w-full bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-bold"
                />
              </div>

              {/* Approver User */}
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                  รหัสผู้อนุมัติ (User ID)
                </label>
                <Input
                  value={approverUser}
                  onChange={(e) => setApproverUser(e.target.value.toUpperCase())}
                  maxLength={10}
                  className="bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-bold uppercase"
                />
              </div>

              {/* Grand Total Highlight */}
              <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-700/40 rounded-lg p-3 flex flex-col justify-between shadow-sm">
                <div className="text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center justify-between">
                  <span>ยอดเงินรวมที่ต้องการปล่อยจ่าย:</span>
                  <span className="font-mono font-bold text-sm text-emerald-700 dark:text-emerald-400">
                    {selectedItemsList.length} รายการ
                  </span>
                </div>
                <div className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-300 text-right mt-1">
                  {formatCurrency(selectedTotalAmount)} บาท
                </div>
                <div className="text-[11px] text-emerald-800/80 dark:text-emerald-400/80 text-right italic truncate">
                  ({thaiBahtText(selectedTotalAmount)})
                </div>
              </div>
            </div>

            {/* Selected Invoices Table */}
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
              <div className="p-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  รายการใบกำกับภาษีที่เลือกเพื่อปล่อยจ่าย ({selectedItemsList.length} รายการ)
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  กดปุ่ม "ยืนยันอนุมัติปล่อยใบกำกับภาษี (F1)" เพื่อบันทึกเข้าสู่ระบบจริง
                </span>
              </div>

              <div className="max-h-[360px] overflow-y-auto">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
                    <TableRow className="border-slate-200 dark:border-slate-800 hover:bg-transparent">
                      <TableHead className="w-12 text-center text-slate-700 dark:text-slate-300 font-semibold text-xs">
                        #
                      </TableHead>
                      <TableHead className="w-28 text-slate-700 dark:text-slate-300 font-semibold text-xs">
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
                      <TableRow key={getItemKey(it)} className="border-slate-100 dark:border-slate-800/60 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <TableCell className="text-center font-mono text-slate-400">
                          {idx + 1}
                        </TableCell>
                        <TableCell className="font-semibold text-slate-900 dark:text-slate-100 font-mono">
                          {it.invoice_no}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300">
                          {it.invoice_date_formatted}
                        </TableCell>
                        <TableCell className="text-slate-800 dark:text-slate-200">
                          <span className="font-medium">{it.vendor_name}</span>
                          <span className="text-[10px] text-slate-400 font-mono ml-1.5">
                            ({it.vendor_code})
                          </span>
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300">
                          {it.dept_name || it.dept_code}
                        </TableCell>
                        <TableCell className="text-slate-700 dark:text-slate-300">
                          {it.expense_name || it.expense_code || "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                          {formatCurrency(it.invoice_amount)}
                        </TableCell>
                        <TableCell className="text-center">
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

            {/* Confirmation Buttons */}
            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => setCurrentScreen("list")}
                className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs px-4"
              >
                ย้อนกลับไปเลือกใหม่ (F12)
              </Button>
              <Button
                onClick={handleApproveInvoices}
                disabled={isSubmitting || selectedItemsList.length === 0}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-5 gap-2 shadow-sm disabled:opacity-50"
              >
                {isSubmitting ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                ยืนยันอนุมัติปล่อยใบกำกับภาษี (F1)
              </Button>
            </div>
          </div>
        )}
      </main>

      {/* ── Modal: Print Daily RV Approving Report (APR170) ── */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl animate-in zoom-in-95">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Printer className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100">
                  พิมพ์รายงานการปล่อยใบกำกับภาษีประจำวัน (APR170)
                </h3>
              </div>
              <button
                onClick={() => setShowReportModal(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 font-mono text-xs bg-white text-slate-900 rounded-b-lg">
              <div className="text-center border-b pb-3 border-slate-200">
                <div className="font-bold text-base">บริษัท ระยองอีซูซุเซลส์ จำกัด</div>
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
                  {filteredItems.slice(0, 20).map((it) => (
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

            <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowReportModal(false)}
                className="text-xs border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                ปิด
              </Button>
              <Button
                size="sm"
                onClick={() => window.print()}
                className="text-xs bg-emerald-600 hover:bg-emerald-500 text-white gap-1.5"
              >
                <Printer className="h-3.5 w-3.5" />
                สั่งพิมพ์
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          STICKY BOTTOM FOOTER BAR (Rule 10: F3 Exit pinned to far right)
      ═══════════════════════════════════════════════════════════════ */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-lg px-4 py-2.5">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            {currentScreen === "list" ? (
              <>
                <Button
                  onClick={handleProceedToConfirm}
                  disabled={selectedKeys.size === 0}
                  className="h-8 bg-emerald-600 hover:bg-emerald-500 text-white font-bold gap-1 text-xs shadow-sm disabled:opacity-40"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  ตรวจทานเพื่อปล่อยจ่าย (Enter)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={selectAllOnPage}
                  className="h-8 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                >
                  เลือกทั้งหมด (F2)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowReportModal(true)}
                  className="h-8 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs gap-1"
                >
                  <Printer className="h-3.5 w-3.5 text-slate-500" />
                  พิมพ์รายงานประจำวัน (APR170)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportCSV}
                  className="h-8 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs gap-1"
                >
                  <Download className="h-3.5 w-3.5 text-slate-500" />
                  ส่งออก Excel (.csv)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchInvoices}
                  className="h-8 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs gap-1"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-slate-500" />
                  รีเฟรช (F5)
                </Button>
              </>
            ) : (
              <>
                <Button
                  onClick={handleApproveInvoices}
                  disabled={isSubmitting || selectedItemsList.length === 0}
                  className="h-8 bg-emerald-600 hover:bg-emerald-500 text-white font-bold gap-1 text-xs shadow-sm"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  อนุมัติปล่อยจ่าย (F1)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentScreen("list")}
                  className="h-8 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                >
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
              className="h-8 bg-rose-700 hover:bg-rose-600 text-white font-semibold text-xs gap-1 shadow-sm"
            >
              ออก (F3)
            </Button>
          </div>
        </div>
      </footer>
    </div>
  )
}
