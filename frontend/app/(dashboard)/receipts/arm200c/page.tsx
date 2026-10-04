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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Plus,
  FileText,
  Building2,
  Check,
  ArrowRight,
  Eye,
  X,
  Calendar,
  Layers,
  ListFilter,
  CheckSquare,
  Square,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { printElement } from "@/lib/print-utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

// AGENTS.md Rule: PAGE_SIZE = 10 according to AS/400 screen standard
const PAGE_SIZE = 10

// Dynamic current AS/400 date helper (DD/MM/YY) - No hardcoded dates
const getTodayAS400Date = () => {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

const getFutureAS400Date = (days: number = 30) => {
  const now = new Date()
  now.setDate(now.getDate() + days)
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

interface BillingNoteRow {
  company_code: string
  branch_code: string
  billing_no: string
  doc_code: string
  sequence?: number
  customer_code: string
  customer_name: string
  billing_date: string
  ref_date?: string
  due_date: string
  amount: number
  total_amount?: number
  items_count?: number
  ref_invoice_no?: string
  ref_invoices?: string
  department: string
  status: string
}

interface BillingNoteDetailItem {
  sequence: number
  ref_doc_code: string
  ref_invoice_no: string
  ref_date: string
  due_date: string
  amount: number
  department: string
  status: string
  customer_code: string
  customer_name: string
}

interface BillingNoteDetail {
  billing_no: string
  doc_code: string
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  customer_code: string
  customer_name: string
  customer_address1: string
  customer_address2: string
  billing_date: string
  due_date: string
  department: string
  status: string
  total_amount: number
  items_count: number
  items: BillingNoteDetailItem[]
}

interface CustomerLookup {
  customer_code: string
  customer_name: string
  address?: string
  credit_days?: number
}

interface UnpaidInvoice {
  company_code: string
  branch_code: string
  customer_code: string
  customer_name: string
  doc_code: string
  invoice_no: string
  invoice_date: string
  due_date: string
  total_amount: number
  balance_amount: number
  status: string
  department: string
}

export default function ARM200CPage() {
  const router = useRouter()
  const searchInputRef = useRef<HTMLInputElement>(null)

  // ─── Data State ───
  const [data, setData] = useState<BillingNoteRow[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmountSum, setTotalAmountSum] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number>(0)
  const [viewMode, setViewMode] = useState<"summary" | "detail">("summary")

  // ─── 2-Row Filter Bar State ───
  const [searchTerm, setSearchTerm] = useState("")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [selectedDept, setSelectedDept] = useState("ALL")
  const [selectedDocCode, setSelectedDocCode] = useState("ALL")
  const [selectedBranch, setSelectedBranch] = useState("ALL")

  // ─── Voucher / Details Modal State (ARR410P) ───
  const [voucherModalOpen, setVoucherModalOpen] = useState(false)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [detailData, setDetailData] = useState<BillingNoteDetail | null>(null)
  const [activeTab, setActiveTab] = useState("voucher")

  // ─── F6 Create Wizard Modal State ───
  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1)
  const [submitting, setSubmitting] = useState(false)

  // Wizard Form Fields (AS/400 SCRN01 & SCRN02)
  const [wizardCompany, setWizardCompany] = useState("99")
  const [wizardBranch, setWizardBranch] = useState("00")
  const [wizardCustomerCode, setWizardCustomerCode] = useState("")
  const [wizardCustomerName, setWizardCustomerName] = useState("")
  const [wizardCustomerAddress, setWizardCustomerAddress] = useState("")
  const [wizardBillingDate, setWizardBillingDate] = useState(getTodayAS400Date())
  const [wizardDueDate, setWizardDueDate] = useState(getFutureAS400Date(30))
  const [wizardDepartment, setWizardDepartment] = useState("03")

  // Wizard Invoice Subfile (SFL03)
  const [unpaidInvoices, setUnpaidInvoices] = useState<UnpaidInvoice[]>([])
  const [loadingUnpaid, setLoadingUnpaid] = useState(false)
  const [selectedInvoices, setSelectedInvoices] = useState<Record<string, boolean>>({})

  // ─── Customer Lookup Modal (F4 Prompt SFLCNO) ───
  const [customerModalOpen, setCustomerModalOpen] = useState(false)
  const [customerSearch, setCustomerSearch] = useState("")
  const [customersList, setCustomersList] = useState<CustomerLookup[]>([])
  const [loadingCustomers, setLoadingCustomers] = useState(false)

  // Initial cursor focus
  useEffect(() => {
    searchInputRef.current?.focus()
  }, [])

  // ─── Fetch Billing Notes ───
  const fetchBillingNotes = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (searchTerm.trim()) params.set("search", searchTerm.trim())
      if (fromDate.trim()) params.set("from_date", fromDate.trim())
      if (toDate.trim()) params.set("to_date", toDate.trim())
      if (selectedDept !== "ALL") params.set("department", selectedDept)
      if (selectedDocCode !== "ALL") params.set("doc_code", selectedDocCode)
      if (selectedBranch !== "ALL") params.set("branch_code", selectedBranch)
      params.set("view_mode", viewMode)
      params.set("limit", "1000")
      params.set("offset", "0")

      const res = await fetch(`/api/v1/receipts/billing-notes?${params.toString()}`)
      if (res.ok) {
        const json = await res.json()
        setData(json.items || [])
        setTotalCount(json.total || 0)
        setTotalAmountSum(json.total_amount || 0)
        setSelectedRowIndex(0)
      } else {
        setData([])
        setTotalCount(0)
        setTotalAmountSum(0)
      }
    } catch (err) {
      console.error("Fetch billing notes error:", err)
      setData([])
    } finally {
      setLoading(false)
    }
  }, [searchTerm, fromDate, toDate, selectedDept, selectedDocCode, selectedBranch, viewMode])

  useEffect(() => {
    fetchBillingNotes()
    setPage(1)
  }, [fetchBillingNotes])

  // Reset all filters
  const handleResetFilters = () => {
    setSearchTerm("")
    setFromDate("")
    setToDate("")
    setSelectedDept("ALL")
    setSelectedDocCode("ALL")
    setSelectedBranch("ALL")
    searchInputRef.current?.focus()
  }

  // ─── Pagination & Sorting (EBCDIC standard) ───
  const sortedData = useMemo(() => {
    return [...data].sort((a, b) => {
      // Sort by customer code EBCDIC standard (letters first, then numbers)
      const custDiff = as400SortCompare(a.customer_code, b.customer_code)
      if (custDiff !== 0) return custDiff
      return (Number(b.billing_no) || 0) - (Number(a.billing_no) || 0)
    })
  }, [data])

  const totalPages = Math.ceil(sortedData.length / PAGE_SIZE) || 1
  const currentPageRows = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sortedData.slice(start, start + PAGE_SIZE)
  }, [sortedData, page])

  // ─── Open Voucher Modal ───
  const handleOpenVoucher = async (row: BillingNoteRow, tab: string = "voucher") => {
    setActiveTab(tab)
    setVoucherModalOpen(true)
    setLoadingDetail(true)
    try {
      const res = await fetch(
        `/api/v1/receipts/billing-notes/${encodeURIComponent(row.billing_no)}?branch_code=${encodeURIComponent(row.branch_code)}`
      )
      if (res.ok) {
        const json: BillingNoteDetail = await res.json()
        setDetailData(json)
      } else {
        alert(`ไม่พบข้อมูลใบวางบิลเลขที่ ${row.billing_no}`)
        setVoucherModalOpen(false)
      }
    } catch (err) {
      console.error("Fetch billing note detail error:", err)
      alert("เกิดข้อผิดพลาดในการโหลดรายละเอียดใบวางบิล")
      setVoucherModalOpen(false)
    } finally {
      setLoadingDetail(false)
    }
  }

  // ─── Print Voucher Isolated Iframe ───
  const handlePrintVoucher = () => {
    if (!detailData) return
    printElement("print-voucher-area", `ใบวางบิล_${detailData.billing_no}`)
  }

  // ─── Excel Export ───
  const handleExportExcel = () => {
    if (sortedData.length === 0) {
      alert("ไม่มีข้อมูลที่จะส่งออก Excel")
      return
    }

    const headers = [
      "ลำดับ",
      "เลขที่ใบวางบิล",
      "รหัสลูกค้า",
      "ชื่อลูกค้า",
      "วันที่วางบิล",
      "วันครบกำหนด",
      "แผนก",
      "จำนวนใบกำกับ",
      "ใบกำกับภาษีอ้างอิง",
      "ยอดเงินรวม (บาท)",
      "สถานะ",
    ]

    const rows = sortedData.map((r, idx) => [
      idx + 1,
      r.billing_no,
      r.customer_code,
      r.customer_name,
      r.billing_date,
      r.due_date,
      r.department,
      r.items_count || 1,
      r.ref_invoices || r.ref_invoice_no || "",
      r.total_amount || r.amount,
      r.status === "A" ? "ปกติ" : r.status,
    ])

    exportReportToExcel({
      reportCode: "ARM200C",
      reportTitle: "รายงานใบวางบิล อ้างถึงใบกำกับภาษี (Billing Notes)",
      params: {
        "โหมดการแสดงผล": viewMode === "summary" ? "สรุปรายใบวางบิล" : "แยกตามรายการใบกำกับ",
        "คำค้นหา": searchTerm || "-",
        "วันที่": fromDate && toDate ? `${fromDate} ถึง ${toDate}` : "ทั้งหมด",
        "แผนก": selectedDept !== "ALL" ? selectedDept : "ทั้งหมด",
        "สาขา": selectedBranch !== "ALL" ? selectedBranch : "ทั้งหมด",
      },
      headers,
      rows,
      summary: {
        "จำนวนใบวางบิลทั้งหมด": `${totalCount} รายการ`,
        "ยอดเงินรวมทั้งสิ้น": formatCurrency(totalAmountSum),
      },
    })
  }

  // ─── Keyboard Navigation (AS/400 Subfile standard) ───
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept when modal is open or when typing in inputs/textareas
      if (voucherModalOpen || createModalOpen || customerModalOpen) {
        if (e.key === "Escape") {
          setVoucherModalOpen(false)
          setCreateModalOpen(false)
          setCustomerModalOpen(false)
        }
        return
      }

      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        if (e.key === "Escape") {
          e.target.blur()
        }
        return
      }

      switch (e.key) {
        case "ArrowDown":
          e.preventDefault()
          setSelectedRowIndex((prev) => Math.min(prev + 1, currentPageRows.length - 1))
          break
        case "ArrowUp":
          e.preventDefault()
          setSelectedRowIndex((prev) => Math.max(prev - 1, 0))
          break
        case "PageDown":
          e.preventDefault()
          setPage((prev) => Math.min(prev + 1, totalPages))
          break
        case "PageUp":
          e.preventDefault()
          setPage((prev) => Math.max(prev - 1, 1))
          break
        case "Enter":
          if (currentPageRows[selectedRowIndex]) {
            e.preventDefault()
            handleOpenVoucher(currentPageRows[selectedRowIndex], "voucher")
          }
          break
        case "F1":
          e.preventDefault()
          if (currentPageRows[selectedRowIndex]) {
            handleOpenVoucher(currentPageRows[selectedRowIndex], "header")
          }
          break
        case "F2":
          e.preventDefault()
          if (currentPageRows[selectedRowIndex]) {
            handleOpenVoucher(currentPageRows[selectedRowIndex], "voucher")
          }
          break
        case "F3":
          e.preventDefault()
          router.back()
          break
        case "F5":
          e.preventDefault()
          fetchBillingNotes()
          break
        case "F6":
          e.preventDefault()
          openCreateWizard()
          break
        default:
          break
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    voucherModalOpen,
    createModalOpen,
    customerModalOpen,
    currentPageRows,
    selectedRowIndex,
    totalPages,
    fetchBillingNotes,
    router,
  ])

  // ─── Wizard: Open & Reset ───
  const openCreateWizard = () => {
    setWizardStep(1)
    setWizardCompany("99")
    setWizardBranch("00")
    setWizardCustomerCode("")
    setWizardCustomerName("")
    setWizardCustomerAddress("")
    setWizardBillingDate(getTodayAS400Date())
    setWizardDueDate(getFutureAS400Date(30))
    setWizardDepartment("03")
    setUnpaidInvoices([])
    setSelectedInvoices({})
    setCreateModalOpen(true)
  }

  // ─── Wizard: Fetch Unpaid Invoices (Step 1 -> Step 2) ───
  const handleProceedToStep2 = async () => {
    if (!wizardCustomerCode.trim()) {
      alert("กรุณาระบุรหัสลูกค้า หรือกด F4 เพื่อค้นหา")
      return
    }
    setLoadingUnpaid(true)
    try {
      const res = await fetch(
        `/api/v1/receipts/invoices?customer_code=${encodeURIComponent(wizardCustomerCode.trim())}&unpaid_only=true`
      )
      if (res.ok) {
        const json = await res.json()
        const items: UnpaidInvoice[] = json.items || []
        setUnpaidInvoices(items)

        // Pre-select all unpaid items
        const sel: Record<string, boolean> = {}
        items.forEach((inv) => {
          sel[inv.invoice_no] = true
        })
        setSelectedInvoices(sel)
        setWizardStep(2)
      } else {
        alert("ไม่สามารถดึงข้อมูลใบกำกับภาษีค้างชำระได้")
      }
    } catch (err) {
      console.error("Fetch unpaid invoices error:", err)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setLoadingUnpaid(false)
    }
  }

  // Wizard Selected Items Calculations
  const chosenInvoices = useMemo(() => {
    return unpaidInvoices.filter((inv) => selectedInvoices[inv.invoice_no])
  }, [unpaidInvoices, selectedInvoices])

  const chosenTotalAmount = useMemo(() => {
    return chosenInvoices.reduce((sum, inv) => sum + (Number(inv.balance_amount) || 0), 0)
  }, [chosenInvoices])

  // Toggle invoice checkbox
  const toggleInvoice = (invNo: string) => {
    setSelectedInvoices((prev) => ({
      ...prev,
      [invNo]: !prev[invNo],
    }))
  }

  // Select/Deselect All invoices
  const toggleSelectAllInvoices = () => {
    const allSelected = unpaidInvoices.every((inv) => selectedInvoices[inv.invoice_no])
    const newSel: Record<string, boolean> = {}
    unpaidInvoices.forEach((inv) => {
      newSel[inv.invoice_no] = !allSelected
    })
    setSelectedInvoices(newSel)
  }

  // ─── Wizard: Submit Creation (Step 3) ───
  const handleSubmitCreateBilling = async () => {
    if (chosenInvoices.length === 0) {
      alert("กรุณาเลือกใบกำกับภาษีอย่างน้อย 1 รายการ")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/receipts/billing-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: wizardCompany,
          branch_code: wizardBranch,
          customer_code: wizardCustomerCode.trim(),
          billing_date: wizardBillingDate.trim(),
          due_date: wizardDueDate.trim(),
          department: wizardDepartment,
          items: chosenInvoices.map((inv) => ({
            invoice_no: inv.invoice_no,
            doc_code: inv.doc_code || "125",
            amount: inv.balance_amount,
          })),
        }),
      })

      if (res.ok) {
        const json = await res.json()
        alert(json.message || `ออกใบวางบิลเลขที่ ${json.billing_no} สำเร็จ`)
        setCreateModalOpen(false)
        fetchBillingNotes()
        // Open voucher preview for new billing note
        if (json.billing_no) {
          handleOpenVoucher(
            {
              company_code: wizardCompany,
              branch_code: wizardBranch,
              billing_no: json.billing_no,
              doc_code: "125",
              customer_code: wizardCustomerCode,
              customer_name: wizardCustomerName,
              billing_date: wizardBillingDate,
              due_date: wizardDueDate,
              amount: json.total_amount || chosenTotalAmount,
              department: wizardDepartment,
              status: "A",
            },
            "voucher"
          )
        }
      } else {
        const errJson = await res.json().catch(() => ({}))
        alert(errJson.detail || "เกิดข้อผิดพลาดในการสร้างใบวางบิล")
      }
    } catch (err) {
      console.error("Create billing note error:", err)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSubmitting(false)
    }
  }

  // ─── Customer Lookup (F4 Prompt) ───
  const fetchCustomersLookup = async (q: string = "") => {
    setLoadingCustomers(true)
    try {
      const res = await fetch(`/api/v1/receipts/customers/lookup?search=${encodeURIComponent(q.trim())}&limit=50`)
      if (res.ok) {
        const json = await res.json()
        setCustomersList(json.items || [])
      } else {
        setCustomersList([])
      }
    } catch (err) {
      console.error("Lookup customers error:", err)
      setCustomersList([])
    } finally {
      setLoadingCustomers(false)
    }
  }

  const openCustomerPrompt = () => {
    setCustomerSearch("")
    setCustomerModalOpen(true)
    fetchCustomersLookup("")
  }

  const handleSelectCustomer = (c: CustomerLookup) => {
    setWizardCustomerCode(c.customer_code)
    setWizardCustomerName(c.customer_name)
    setWizardCustomerAddress(c.address || "")
    if (c.credit_days) {
      setWizardDueDate(getFutureAS400Date(c.credit_days))
    }
    setCustomerModalOpen(false)
  }

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 font-sans pb-16">
      {/* ─── Page Header ─── */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Badge className="bg-emerald-700 hover:bg-emerald-800 text-white font-mono text-sm px-2.5 py-1 tracking-wider shadow-sm">
              ARM200C
            </Badge>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                ออกใบวางบิล อ้างถึงใบกำกับภาษี
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                  (Billing Notes Issuance & Inquiry)
                </span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ระบบบัญชีลูกหนี้การค้า (Accounts Receivable) — ต้นฉบับ AS/400 BIKRTX & BIKAM1
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* View Mode Toggle */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setViewMode("summary")}
                className={cn(
                  "px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5",
                  viewMode === "summary"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                )}
                title="แสดงแบบ 1 แถวต่อ 1 ใบวางบิล"
              >
                <Layers className="w-3.5 h-3.5" />
                สรุปรายใบวางบิล
              </button>
              <button
                type="button"
                onClick={() => setViewMode("detail")}
                className={cn(
                  "px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5",
                  viewMode === "detail"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                )}
                title="แสดงแยกตามรายการใบกำกับภาษีอ้างอิง"
              >
                <ListFilter className="w-3.5 h-3.5" />
                แยกรายใบกำกับ
              </button>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              className="text-xs border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" />
              Excel
            </Button>

            <Button
              size="sm"
              onClick={openCreateWizard}
              className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
            >
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              F6 ออกใบวางบิลใหม่
            </Button>
          </div>
        </div>
      </div>

      {/* ─── Main Content Container ─── */}
      <div className="p-6 space-y-4 max-w-[1600px] w-full mx-auto flex-1 flex flex-col">
        {/* ─── Balanced 2-Row Filter Bar ─── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
          {/* Row 1: Search & Date Range */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-5 relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && fetchBillingNotes()}
                className="pl-9 h-9 text-xs bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700 rounded-lg focus:ring-1 focus:ring-emerald-500"
                maxLength={40}
              />
            </div>

            <div className="md:col-span-3 flex items-center gap-1.5">
              <span className="text-xs text-slate-500 whitespace-nowrap">จากวันที่:</span>
              <AS400DatePicker
                value={fromDate}
                onChange={setFromDate}
                className="h-9 text-xs"
              />
            </div>

            <div className="md:col-span-3 flex items-center gap-1.5">
              <span className="text-xs text-slate-500 whitespace-nowrap">ถึงวันที่:</span>
              <AS400DatePicker
                value={toDate}
                onChange={setToDate}
                className="h-9 text-xs"
              />
            </div>

            <div className="md:col-span-1 flex justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={fetchBillingNotes}
                disabled={loading}
                className="h-9 px-3 text-xs w-full"
                title="F5 รีเฟรชข้อมูล"
              >
                <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              </Button>
            </div>
          </div>

          {/* Row 2: Department, Doc Code, Branch, and Reset */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/60 items-center">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 whitespace-nowrap min-w-[48px]">แผนก:</span>
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="h-8 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md px-2 w-full focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">ทุกแผนก (All)</option>
                <option value="01">01 — แผนกอะไหล่ (Parts)</option>
                <option value="02">02 — แผนกศูนย์บริการ (Service)</option>
                <option value="03">03 — แผนกขายรถยนต์ (Vehicles)</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 whitespace-nowrap min-w-[60px]">รหัสเอกสาร:</span>
              <select
                value={selectedDocCode}
                onChange={(e) => setSelectedDocCode(e.target.value)}
                className="h-8 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md px-2 w-full focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">ทุกรหัส (All Codes)</option>
                <option value="125">125 — ใบวางบิล อ้างถึงใบกำกับภาษี</option>
                <option value="171">171 — ใบเสร็จรับเงิน/ใบกำกับภาษี</option>
                <option value="175">175 — ใบรับเงินชั่วคราว</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 whitespace-nowrap min-w-[40px]">สาขา:</span>
              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="h-8 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md px-2 w-full focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">ทุกสาขา (All Branches)</option>
                <option value="00">00 — สำนักงานใหญ่</option>
                <option value="01">01 — สาขา 1</option>
              </select>
            </div>

            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="h-8 px-3 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5 mr-1" />
                ล้างตัวกรอง
              </Button>
            </div>
          </div>
        </div>

        {/* ─── Summary KPI Chips ─── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 shadow-xs">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
              จำนวนใบวางบิลในระบบ
            </span>
            <div className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
              {totalCount.toLocaleString()} <span className="text-xs font-normal text-slate-500">ใบ</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 shadow-xs">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
              ยอดเงินวางบิลรวมทั้งสิ้น
            </span>
            <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 font-mono">
              {formatCurrency(totalAmountSum)}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 shadow-xs">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
              โหมดการแสดงผลปัจจุบัน
            </span>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 mt-1 flex items-center gap-1.5">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500"></span>
              {viewMode === "summary" ? "สรุปรายใบวางบิล (1 ใบ/แถว)" : "แยกรายการใบกำกับ (Itemized)"}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 shadow-xs">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
              การจัดเรียงลำดับ AS/400
            </span>
            <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              EBCDIC Collation (A-Z ก่อน 0-9)
            </div>
          </div>
        </div>

        {/* ─── Table Subfile (Strict PAGE_SIZE = 10) ─── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden flex-1 flex flex-col justify-between">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80">
                <TableRow className="border-b border-slate-200 dark:border-slate-700">
                  <TableHead className="w-12 text-center text-xs font-bold text-slate-700 dark:text-slate-200">
                    ลำดับ
                  </TableHead>
                  <TableHead className="w-28 text-center text-xs font-bold text-slate-700 dark:text-slate-200">
                    เลขที่ใบวางบิล
                  </TableHead>
                  <TableHead className="w-24 text-center text-xs font-bold text-slate-700 dark:text-slate-200">
                    รหัสลูกค้า
                  </TableHead>
                  <TableHead className="text-left text-xs font-bold text-slate-700 dark:text-slate-200 min-w-[200px]">
                    ชื่อลูกค้า / คู่ค้า
                  </TableHead>
                  <TableHead className="w-24 text-center text-xs font-bold text-slate-700 dark:text-slate-200">
                    วันที่วางบิล
                  </TableHead>
                  <TableHead className="w-24 text-center text-xs font-bold text-slate-700 dark:text-slate-200">
                    ครบกำหนด
                  </TableHead>
                  <TableHead className="w-16 text-center text-xs font-bold text-slate-700 dark:text-slate-200">
                    แผนก
                  </TableHead>
                  {viewMode === "summary" ? (
                    <>
                      <TableHead className="w-20 text-center text-xs font-bold text-slate-700 dark:text-slate-200">
                        รายการ
                      </TableHead>
                      <TableHead className="text-left text-xs font-bold text-slate-700 dark:text-slate-200 max-w-[250px]">
                        ใบกำกับภาษีอ้างอิง
                      </TableHead>
                    </>
                  ) : (
                    <>
                      <TableHead className="w-16 text-center text-xs font-bold text-slate-700 dark:text-slate-200">
                        ลำดับย่อย
                      </TableHead>
                      <TableHead className="text-left text-xs font-bold text-slate-700 dark:text-slate-200 min-w-[160px]">
                        เลขที่ใบกำกับภาษี
                      </TableHead>
                    </>
                  )}
                  <TableHead className="w-32 text-right text-xs font-bold text-slate-700 dark:text-slate-200">
                    ยอดเงิน (บาท)
                  </TableHead>
                  <TableHead className="w-20 text-center text-xs font-bold text-slate-700 dark:text-slate-200">
                    สถานะ
                  </TableHead>
                  <TableHead className="w-28 text-center text-xs font-bold text-slate-700 dark:text-slate-200">
                    จัดการ
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-48 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="w-6 h-6 animate-spin text-emerald-600" />
                        <span className="text-xs">กำลังโหลดข้อมูลใบวางบิลจากฐานข้อมูล AS/400...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : currentPageRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-48 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <FileText className="w-8 h-8 text-slate-400" />
                        <span className="text-sm font-medium">ไม่พบรายการใบวางบิลตามเงื่อนไขที่กำหนด</span>
                        <span className="text-xs text-slate-400">
                          ลองเปลี่ยนคำค้นหา หรือกดปุ่ม &quot;ออกใบวางบิลใหม่ (F6)&quot;
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  currentPageRows.map((row, index) => {
                    const isSelected = selectedRowIndex === index
                    const isCorporate = row.customer_code.startsWith("2")
                    const rowNo = (page - 1) * PAGE_SIZE + index + 1
                    const amountVal = row.total_amount ?? row.amount ?? 0

                    return (
                      <TableRow
                        key={`${row.company_code}-${row.branch_code}-${row.billing_no}-${row.sequence || index}`}
                        onClick={() => setSelectedRowIndex(index)}
                        onDoubleClick={() => handleOpenVoucher(row, "voucher")}
                        className={cn(
                          "cursor-pointer transition-colors border-b border-slate-100 dark:border-slate-800/60 text-xs",
                          isSelected
                            ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100 font-medium ring-1 ring-inset ring-emerald-500/30"
                            : index % 2 === 0
                            ? "bg-white dark:bg-slate-900"
                            : "bg-slate-50/50 dark:bg-slate-900/50 hover:bg-slate-100/60 dark:hover:bg-slate-800/50"
                        )}
                        title="ดับเบิลคลิก หรือกด Enter เพื่อเปิดดูใบวางบิล ARR410P"
                      >
                        <TableCell className="text-center text-slate-500 font-mono">
                          {rowNo}
                        </TableCell>

                        <TableCell className="text-center font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          <span className="bg-emerald-100/60 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-300 dark:border-emerald-800">
                            {row.billing_no}
                          </span>
                        </TableCell>

                        <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 font-semibold">
                          {row.customer_code}
                        </TableCell>

                        <TableCell className="text-left">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate max-w-[260px] font-medium" title={row.customer_name}>
                              {row.customer_name}
                            </span>
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] px-1 py-0 font-normal shrink-0",
                                isCorporate
                                  ? "border-blue-300 text-blue-700 dark:border-blue-800 dark:text-blue-400 bg-blue-50/50"
                                  : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-400 bg-slate-50/50"
                              )}
                            >
                              {isCorporate ? "นิติบุคคล" : "บุคคล"}
                            </Badge>
                          </div>
                        </TableCell>

                        <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400">
                          {row.billing_date}
                        </TableCell>

                        <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400">
                          {row.due_date}
                        </TableCell>

                        <TableCell className="text-center">
                          <Badge
                            variant="secondary"
                            className={cn(
                              "text-[10px] px-1.5 py-0 font-mono",
                              row.department === "01" && "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
                              row.department === "02" && "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
                              row.department === "03" && "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300"
                            )}
                          >
                            {row.department || "03"}
                          </Badge>
                        </TableCell>

                        {viewMode === "summary" ? (
                          <>
                            <TableCell className="text-center font-mono">
                              <span className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px]">
                                {row.items_count || 1}
                              </span>
                            </TableCell>
                            <TableCell className="text-left font-mono text-slate-600 dark:text-slate-400 truncate max-w-[250px]" title={row.ref_invoices || row.ref_invoice_no}>
                              {row.ref_invoices || row.ref_invoice_no || "-"}
                            </TableCell>
                          </>
                        ) : (
                          <>
                            <TableCell className="text-center font-mono text-slate-500">
                              {row.sequence || 1}
                            </TableCell>
                            <TableCell className="text-left font-mono font-medium text-slate-800 dark:text-slate-200">
                              {row.ref_invoice_no || "-"}
                            </TableCell>
                          </>
                        )}

                        <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-white">
                          {formatCurrency(amountVal)}
                        </TableCell>

                        <TableCell className="text-center">
                          <Badge
                            className={cn(
                              "text-[10px] px-1.5 py-0",
                              row.status === "A"
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 hover:bg-emerald-200"
                                : "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300"
                            )}
                          >
                            {row.status === "A" ? "ปกติ" : row.status}
                          </Badge>
                        </TableCell>

                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenVoucher(row, "voucher")
                              }}
                              className="h-7 px-2 text-xs text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                              title="ดูใบวางบิลทางการ (ARR410P)"
                            >
                              <Eye className="w-3.5 h-3.5 mr-1" />
                              ดูเอกสาร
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

          {/* ─── Pagination Footer (PAGE_SIZE = 10 standard) ─── */}
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <div>
              แสดงหน้า <span className="font-semibold text-slate-800 dark:text-slate-200">{page}</span> จากทั้งหมด{" "}
              <span className="font-semibold text-slate-800 dark:text-slate-200">{totalPages}</span> หน้า (
              {sortedData.length} รายการ — หน้าละ 10 แถวตามมาตรฐาน AS/400)
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setPage((p) => Math.max(p - 1, 1))
                  setSelectedRowIndex(0)
                }}
                disabled={page <= 1}
                className="h-8 px-2.5 text-xs"
              >
                <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                ก่อนหน้า
              </Button>

              <span className="px-2 font-mono font-medium text-slate-700 dark:text-slate-300">
                {page} / {totalPages}
              </span>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setPage((p) => Math.min(p + 1, totalPages))
                  setSelectedRowIndex(0)
                }}
                disabled={page >= totalPages}
                className="h-8 px-2.5 text-xs"
              >
                ถัดไป
                <ChevronRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Paper Card Voucher Modal (ARR410P) ─── */}
      <Dialog open={voucherModalOpen} onOpenChange={setVoucherModalOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto p-6 bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800">
          <DialogHeader className="border-b border-slate-200 dark:border-slate-800 pb-3 flex flex-row items-center justify-between">
            <DialogTitle className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-5 h-5 text-emerald-600" />
              ใบวางบิลทางการ เลขที่ {detailData?.billing_no || "..."}
              <Badge className="bg-emerald-600 text-white text-xs font-mono ml-2">ARR410P</Badge>
            </DialogTitle>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={handlePrintVoucher}
                className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
              >
                <Printer className="w-3.5 h-3.5 mr-1.5" />
                พิมพ์ใบวางบิล (F2)
              </Button>
            </div>
          </DialogHeader>

          {loadingDetail ? (
            <div className="py-24 text-center">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto text-emerald-600 mb-2" />
              <span className="text-xs text-slate-500">กำลังโหลดรายละเอียดใบวางบิลและรายการใบกำกับ...</span>
            </div>
          ) : !detailData ? (
            <div className="py-12 text-center text-slate-500 text-xs">ไม่พบข้อมูล</div>
          ) : (
            <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-3">
              <TabsList className="bg-slate-200 dark:bg-slate-800">
                <TabsTrigger value="voucher" className="text-xs">
                  ใบวางบิลทางการ (ARR410P)
                </TabsTrigger>
                <TabsTrigger value="header" className="text-xs">
                  ข้อมูลหัวเอกสาร (SCRN01/02)
                </TabsTrigger>
                <TabsTrigger value="items" className="text-xs">
                  รายการใบแจ้งหนี้ ({detailData.items.length})
                </TabsTrigger>
              </TabsList>

              {/* ─── TAB 1: Paper Card Voucher Preview (ARR410P) ─── */}
              <TabsContent value="voucher" className="pt-3">
                <div
                  id="print-voucher-area"
                  className="bg-white text-slate-900 border border-slate-300 shadow-xl rounded-sm p-8 font-sans print:p-0 print:border-none print:shadow-none"
                >
                  {/* Top Company Header */}
                  <div className="border-b-2 border-slate-900 pb-4 mb-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <h2 className="text-lg font-bold tracking-tight text-slate-900">
                          {detailData.company_name}
                        </h2>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {detailData.branch_name} (รหัสสาขา: {detailData.branch_code})
                        </p>
                        <p className="text-xs text-slate-600">
                          เลขประจำตัวผู้เสียภาษีอากร: 0105530000000 | โทรศัพท์: 0-3861-1234
                        </p>
                      </div>

                      <div className="text-right">
                        <div className="inline-block border-2 border-slate-900 px-4 py-1.5 mb-1 font-bold text-sm tracking-wider uppercase bg-slate-50">
                          ใบวางบิล / BILLING NOTE
                        </div>
                        <div className="text-xs text-slate-700 font-mono">
                          แบบฟอร์มพิมพ์: <span className="font-bold">ARR410P</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Document & Customer Meta Grid */}
                  <div className="grid grid-cols-2 gap-4 border border-slate-300 rounded p-3 mb-4 bg-slate-50/50 text-xs">
                    <div className="space-y-1">
                      <div className="flex">
                        <span className="w-24 text-slate-500">รหัสลูกค้า:</span>
                        <span className="font-mono font-bold text-slate-900">{detailData.customer_code}</span>
                      </div>
                      <div className="flex">
                        <span className="w-24 text-slate-500">ชื่อลูกค้า:</span>
                        <span className="font-bold text-slate-900">{detailData.customer_name}</span>
                      </div>
                      <div className="flex items-start">
                        <span className="w-24 text-slate-500">ที่อยู่:</span>
                        <span className="text-slate-700">
                          {detailData.customer_address1 || detailData.customer_address2
                            ? `${detailData.customer_address1} ${detailData.customer_address2}`
                            : "-"}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-500">เลขที่ใบวางบิล:</span>
                        <span className="font-mono font-bold text-emerald-800 text-sm">{detailData.billing_no}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">วันที่ออกใบวางบิล:</span>
                        <span className="font-mono font-medium text-slate-900">{detailData.billing_date}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">วันครบกำหนดชำระ:</span>
                        <span className="font-mono font-bold text-red-700">{detailData.due_date}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">แผนก:</span>
                        <span className="font-mono text-slate-700">{detailData.department || "03"}</span>
                      </div>
                    </div>
                  </div>

                  {/* Line Items Table */}
                  <table className="w-full text-xs border-collapse border border-slate-300 mb-4">
                    <thead>
                      <tr className="bg-slate-100 text-slate-800 border-b border-slate-300">
                        <th className="border border-slate-300 px-2 py-1.5 w-10 text-center font-bold">ลำดับ</th>
                        <th className="border border-slate-300 px-3 py-1.5 text-left font-bold">
                          เลขที่ใบกำกับภาษี / ใบแจ้งหนี้
                        </th>
                        <th className="border border-slate-300 px-2 py-1.5 w-24 text-center font-bold">
                          วันที่ใบกำกับ
                        </th>
                        <th className="border border-slate-300 px-2 py-1.5 w-24 text-center font-bold">
                          วันครบกำหนด
                        </th>
                        <th className="border border-slate-300 px-2 py-1.5 w-16 text-center font-bold">แผนก</th>
                        <th className="border border-slate-300 px-3 py-1.5 w-32 text-right font-bold">
                          จำนวนเงิน (บาท)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailData.items.map((item, idx) => (
                        <tr key={idx} className="border-b border-slate-200">
                          <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-slate-600">
                            {idx + 1}
                          </td>
                          <td className="border border-slate-300 px-3 py-1.5 font-mono font-bold text-slate-900">
                            {item.ref_invoice_no}
                          </td>
                          <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-slate-700">
                            {item.ref_date}
                          </td>
                          <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-slate-700">
                            {item.due_date}
                          </td>
                          <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-slate-600">
                            {item.department || "03"}
                          </td>
                          <td className="border border-slate-300 px-3 py-1.5 text-right font-mono font-bold text-slate-900">
                            {formatCurrency(item.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-50 font-bold border-t-2 border-slate-400">
                        <td colSpan={5} className="border border-slate-300 px-3 py-2 text-right">
                          รวมทั้งสิ้น ({detailData.items.length} รายการ) :
                        </td>
                        <td className="border border-slate-300 px-3 py-2 text-right font-mono text-sm text-emerald-800">
                          {formatCurrency(detailData.total_amount)}
                        </td>
                      </tr>
                      <tr className="bg-slate-100">
                        <td colSpan={6} className="border border-slate-300 px-3 py-1.5 text-xs text-slate-700">
                          จำนวนเงินตัวอักษร:{" "}
                          <span className="font-bold text-slate-900">{thaiBahtText(detailData.total_amount)}</span>
                        </td>
                      </tr>
                    </tfoot>
                  </table>

                  {/* Note & Conditions Box */}
                  <div className="border border-slate-200 rounded p-2 text-[11px] text-slate-600 mb-6 bg-slate-50/60 leading-relaxed">
                    <p className="font-semibold text-slate-800">เงื่อนไขการชำระเงิน / Payment Terms:</p>
                    <p>
                      1. กรุณาสั่งจ่ายเช็คขีดคร่อมในนาม &quot;{detailData.company_name}&quot; เท่านั้น
                    </p>
                    <p>
                      2. การชำระเงินจะสมบูรณ์เมื่อบริษัทฯ ได้รับเงินตามเช็คหรือเงินโอนเข้าบัญชีเรียบร้อยแล้ว
                    </p>
                  </div>

                  {/* 4 Signatures Grid (AS/400 ARR410P Standard) */}
                  <div className="grid grid-cols-4 gap-3 text-center text-xs mt-6 pt-2 border-t border-slate-300">
                    <div className="border border-slate-300 rounded p-3 bg-slate-50/40">
                      <div className="h-12 border-b border-dashed border-slate-400 mb-2"></div>
                      <p className="font-semibold text-slate-800">ผู้รับวางบิล / ลูกค้า</p>
                      <p className="text-[10px] text-slate-500 mt-1">วันที่: ...../...../.....</p>
                    </div>

                    <div className="border border-slate-300 rounded p-3 bg-slate-50/40">
                      <div className="h-12 border-b border-dashed border-slate-400 mb-2"></div>
                      <p className="font-semibold text-slate-800">ผู้วางบิล</p>
                      <p className="text-[10px] text-slate-500 mt-1">วันที่: ...../...../.....</p>
                    </div>

                    <div className="border border-slate-300 rounded p-3 bg-slate-50/40">
                      <div className="h-12 border-b border-dashed border-slate-400 mb-2"></div>
                      <p className="font-semibold text-slate-800">ผู้ตรวจสอบ</p>
                      <p className="text-[10px] text-slate-500 mt-1">วันที่: ...../...../.....</p>
                    </div>

                    <div className="border border-slate-300 rounded p-3 bg-slate-50/40">
                      <div className="h-12 border-b border-dashed border-slate-400 mb-2"></div>
                      <p className="font-semibold text-slate-800">ผู้มีอำนาจลงนาม</p>
                      <p className="text-[10px] text-slate-500 mt-1">วันที่: ...../...../.....</p>
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* ─── TAB 2: Screen Details (SCRN01/02) ─── */}
              <TabsContent value="header" className="pt-3">
                <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 border-b border-slate-200 dark:border-slate-800 pb-2">
                    ข้อมูลฟิลด์ AS/400 (Record Formats: SCRN01, SCRN02)
                  </h3>

                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-xs">
                    <div>
                      <span className="text-slate-500">บริษัท (Company / CMPRTX):</span>
                      <p className="font-bold text-red-700 dark:text-red-400 mt-0.5">
                        {detailData.company_code} — {detailData.company_name}
                      </p>
                    </div>

                    <div>
                      <span className="text-slate-500">สาขา (Branch / BRNRTX):</span>
                      <p className="font-bold text-red-700 dark:text-red-400 mt-0.5">
                        {detailData.branch_code} — {detailData.branch_name}
                      </p>
                    </div>

                    <div>
                      <span className="text-slate-500">รหัสเอกสาร (Doc Code / DCDRTX):</span>
                      <p className="font-mono font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                        {detailData.doc_code || "125"}
                      </p>
                    </div>

                    <div>
                      <span className="text-slate-500">เลขที่ใบวางบิล (Billing No / DNORTX):</span>
                      <p className="font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {detailData.billing_no}
                      </p>
                    </div>

                    <div>
                      <span className="text-slate-500">รหัสลูกค้า (Customer Code / CNORTX):</span>
                      <p className="font-mono font-bold text-red-700 dark:text-red-400 mt-0.5">
                        {detailData.customer_code}
                      </p>
                    </div>

                    <div>
                      <span className="text-slate-500">ชื่อลูกค้า:</span>
                      <p className="font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                        {detailData.customer_name}
                      </p>
                    </div>

                    <div>
                      <span className="text-slate-500">วันที่วางบิล (IDTRTX):</span>
                      <p className="font-mono text-slate-800 dark:text-slate-200 mt-0.5">
                        {detailData.billing_date}
                      </p>
                    </div>

                    <div>
                      <span className="text-slate-500">วันครบกำหนด (DDTRTX):</span>
                      <p className="font-mono font-bold text-red-700 dark:text-red-400 mt-0.5">
                        {detailData.due_date}
                      </p>
                    </div>

                    <div>
                      <span className="text-slate-500">แผนก (Department / DEPRTX):</span>
                      <p className="font-mono text-slate-800 dark:text-slate-200 mt-0.5">
                        {detailData.department || "03"}
                      </p>
                    </div>

                    <div>
                      <span className="text-slate-500">สถานะ (Status / STSRTX):</span>
                      <p className="font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {detailData.status === "A" ? "Active (ปกติ)" : detailData.status}
                      </p>
                    </div>

                    <div>
                      <span className="text-slate-500">ยอดเงินรวมทั้งสิ้น:</span>
                      <p className="font-mono font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 text-sm">
                        {formatCurrency(detailData.total_amount)}
                      </p>
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* ─── TAB 3: Invoice Items (SFL03) ─── */}
              <TabsContent value="items" className="pt-3">
                <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader className="bg-slate-100 dark:bg-slate-800/60">
                      <TableRow className="text-xs font-bold">
                        <TableHead className="w-12 text-center">ลำดับ</TableHead>
                        <TableHead className="w-20 text-center">รหัสเอกสาร</TableHead>
                        <TableHead className="text-left">เลขที่ใบกำกับภาษีอ้างอิง</TableHead>
                        <TableHead className="w-24 text-center">วันที่ใบกำกับ</TableHead>
                        <TableHead className="w-24 text-center">ครบกำหนด</TableHead>
                        <TableHead className="w-16 text-center">แผนก</TableHead>
                        <TableHead className="w-32 text-right">จำนวนเงิน (บาท)</TableHead>
                        <TableHead className="w-20 text-center">สถานะ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detailData.items.map((it, idx) => (
                        <TableRow key={idx} className="text-xs border-b border-slate-100 dark:border-slate-800">
                          <TableCell className="text-center font-mono text-slate-500">{idx + 1}</TableCell>
                          <TableCell className="text-center font-mono">{it.ref_doc_code || "125"}</TableCell>
                          <TableCell className="text-left font-mono font-bold text-emerald-700 dark:text-emerald-400">
                            {it.ref_invoice_no}
                          </TableCell>
                          <TableCell className="text-center font-mono">{it.ref_date}</TableCell>
                          <TableCell className="text-center font-mono">{it.due_date}</TableCell>
                          <TableCell className="text-center font-mono">{it.department}</TableCell>
                          <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-white">
                            {formatCurrency(it.amount)}
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge className="text-[10px] px-1 py-0 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                              {it.status || "A"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>
            </Tabs>
          )}

          <DialogFooter className="mt-4 border-t border-slate-200 dark:border-slate-800 pt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setVoucherModalOpen(false)}
              className="text-xs"
            >
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── F6 Create Billing Note Wizard Modal ─── */}
      <Dialog open={createModalOpen} onOpenChange={setCreateModalOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto p-6 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800">
          <DialogHeader className="border-b border-slate-200 dark:border-slate-800 pb-3">
            <DialogTitle className="text-base font-bold text-slate-900 dark:text-white flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-emerald-600" />
                ออกใบวางบิลใหม่ (Billing Note Creation Wizard)
              </span>
              <span className="text-xs font-mono text-slate-500">
                ขั้นตอนที่ {wizardStep} จาก 3
              </span>
            </DialogTitle>

            {/* Stepper Progress Bar */}
            <div className="flex items-center gap-2 pt-2">
              <div
                className={cn(
                  "flex-1 h-1.5 rounded-full transition-colors",
                  wizardStep >= 1 ? "bg-emerald-600" : "bg-slate-200 dark:bg-slate-800"
                )}
              />
              <div
                className={cn(
                  "flex-1 h-1.5 rounded-full transition-colors",
                  wizardStep >= 2 ? "bg-emerald-600" : "bg-slate-200 dark:bg-slate-800"
                )}
              />
              <div
                className={cn(
                  "flex-1 h-1.5 rounded-full transition-colors",
                  wizardStep >= 3 ? "bg-emerald-600" : "bg-slate-200 dark:bg-slate-800"
                )}
              />
            </div>
          </DialogHeader>

          {/* ─── Step 1: General Info & Customer (SCRN01 & SCRN02) ─── */}
          {wizardStep === 1 && (
            <div className="space-y-4 py-2 text-xs">
              <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-lg p-3">
                <h4 className="font-bold text-emerald-900 dark:text-emerald-200 text-xs mb-1">
                  ขั้นตอนที่ 1: กำหนดข้อมูลหัวเอกสาร (Header - SCRN01/SCRN02)
                </h4>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  เลือกลูกค้า วันที่วางบิล และวันครบกำหนด เพื่อดึงรายการใบกำกับภาษีที่ค้างชำระ
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                    บริษัท (Company):
                  </label>
                  <Input
                    value="99 — บ.ระยองอีซูซุเซลส์ จก."
                    disabled
                    className="h-8 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-100 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                    สาขา (Branch):
                  </label>
                  <select
                    value={wizardBranch}
                    onChange={(e) => setWizardBranch(e.target.value)}
                    className="h-8 text-xs w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 font-medium"
                  >
                    <option value="00">00 — สำนักงานใหญ่</option>
                    <option value="01">01 — สาขา 1</option>
                  </select>
                </div>
              </div>

              {/* Customer Selector with F4 Lookup */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 bg-white dark:bg-slate-950 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    ข้อมูลลูกค้า (Customer)
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={openCustomerPrompt}
                    className="h-7 text-xs border-emerald-400 text-emerald-700 hover:bg-emerald-50"
                  >
                    <Search className="w-3 h-3 mr-1" />
                    F4 ค้นหาลูกค้า (Prompt)
                  </Button>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-500 mb-1">รหัสลูกค้า (7 หลัก):</label>
                    <div className="flex gap-1.5">
                      <Input
                        value={wizardCustomerCode}
                        onChange={(e) => setWizardCustomerCode(e.target.value)}
                        placeholder="ระบุรหัสลูกค้า"
                        maxLength={7}
                        className="h-8 text-xs font-mono font-bold"
                      />
                    </div>
                  </div>

                  <div className="col-span-2">
                    <label className="block text-slate-500 mb-1">ชื่อลูกค้า:</label>
                    <Input
                      value={wizardCustomerName}
                      disabled
                      placeholder="ระบบดึงชื่อให้อัตโนมัติ"
                      className="h-8 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-900 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                </div>

                {wizardCustomerAddress && (
                  <div>
                    <label className="block text-slate-500 mb-0.5">ที่อยู่ลูกค้า:</label>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 p-2 rounded border border-slate-200 dark:border-slate-800">
                      {wizardCustomerAddress}
                    </p>
                  </div>
                )}
              </div>

              {/* Dates & Department */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                    วันที่วางบิล:
                  </label>
                  <AS400DatePicker
                    value={wizardBillingDate}
                    onChange={setWizardBillingDate}
                    className="h-8 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                    วันครบกำหนดชำระ:
                  </label>
                  <AS400DatePicker
                    value={wizardDueDate}
                    onChange={setWizardDueDate}
                    className="h-8 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                    แผนก (Department):
                  </label>
                  <select
                    value={wizardDepartment}
                    onChange={(e) => setWizardDepartment(e.target.value)}
                    className="h-8 text-xs w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 font-medium"
                  >
                    <option value="01">01 — แผนกอะไหล่ (Parts)</option>
                    <option value="02">02 — แผนกศูนย์บริการ (Service)</option>
                    <option value="03">03 — แผนกขายรถยนต์ (Vehicles)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* ─── Step 2: Select Unpaid Invoices (SFL03) ─── */}
          {wizardStep === 2 && (
            <div className="space-y-3 py-2 text-xs">
              <div className="flex items-center justify-between bg-slate-100 dark:bg-slate-800/80 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-200 block">
                    เลือกใบกำกับภาษีที่ต้องการวางบิล (Subfile SFL03)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    ลูกค้า: {wizardCustomerCode} — {wizardCustomerName}
                  </span>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={toggleSelectAllInvoices}
                  className="h-7 text-xs"
                >
                  {unpaidInvoices.length > 0 && unpaidInvoices.every((inv) => selectedInvoices[inv.invoice_no]) ? (
                    <>
                      <Square className="w-3 h-3 mr-1" /> ยกเลิกเลือกทั้งหมด
                    </>
                  ) : (
                    <>
                      <CheckSquare className="w-3 h-3 mr-1" /> เลือกทั้งหมด
                    </>
                  )}
                </Button>
              </div>

              {loadingUnpaid ? (
                <div className="py-16 text-center text-slate-500">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto text-emerald-600 mb-2" />
                  <span>กำลังค้นหาใบกำกับภาษีค้างชำระ...</span>
                </div>
              ) : unpaidInvoices.length === 0 ? (
                <div className="py-12 text-center text-slate-500 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
                  <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="font-semibold text-slate-700 dark:text-slate-300">
                    ไม่พบใบกำกับภาษีค้างชำระสำหรับลูกค้ารายนี้
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    กรุณาย้อนกลับไปเลือกลูกค้ารายอื่น หรือตรวจสอบข้อมูลใบกำกับ
                  </p>
                </div>
              ) : (
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden max-h-72 overflow-y-auto bg-white dark:bg-slate-950">
                  <Table>
                    <TableHeader className="bg-slate-100 dark:bg-slate-800/80 sticky top-0 z-10">
                      <TableRow className="text-xs">
                        <TableHead className="w-10 text-center">เลือก</TableHead>
                        <TableHead className="w-10 text-center">ลำดับ</TableHead>
                        <TableHead className="text-left">เลขที่ใบกำกับภาษี</TableHead>
                        <TableHead className="w-24 text-center">วันที่ใบกำกับ</TableHead>
                        <TableHead className="w-24 text-center">ครบกำหนด</TableHead>
                        <TableHead className="w-28 text-right">ยอดคงค้าง (บาท)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {unpaidInvoices.map((inv, idx) => {
                        const isChecked = !!selectedInvoices[inv.invoice_no]
                        return (
                          <TableRow
                            key={inv.invoice_no}
                            onClick={() => toggleInvoice(inv.invoice_no)}
                            className={cn(
                              "cursor-pointer text-xs transition-colors",
                              isChecked
                                ? "bg-emerald-50/70 dark:bg-emerald-950/30"
                                : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                            )}
                          >
                            <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleInvoice(inv.invoice_no)}
                                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                              />
                            </TableCell>
                            <TableCell className="text-center font-mono text-slate-500">{idx + 1}</TableCell>
                            <TableCell className="text-left font-mono font-bold text-slate-800 dark:text-slate-200">
                              {inv.invoice_no}
                            </TableCell>
                            <TableCell className="text-center font-mono">{inv.invoice_date}</TableCell>
                            <TableCell className="text-center font-mono">{inv.due_date}</TableCell>
                            <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                              {formatCurrency(inv.balance_amount)}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}

              {/* Step 2 Summary Banner */}
              <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg p-3 flex justify-between items-center text-xs">
                <div>
                  <span className="text-emerald-800 dark:text-emerald-200">
                    เลือกแล้ว: <span className="font-bold">{chosenInvoices.length}</span> / {unpaidInvoices.length} รายการ
                  </span>
                </div>
                <div>
                  <span className="text-slate-600 dark:text-slate-400 mr-2">ยอดเงินวางบิลรวม:</span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-sm">
                    {formatCurrency(chosenTotalAmount)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* ─── Step 3: Confirmation (SCRN03 & HLP03) ─── */}
          {wizardStep === 3 && (
            <div className="space-y-4 py-2 text-xs">
              <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-lg p-3">
                <h4 className="font-bold text-emerald-900 dark:text-emerald-200 text-xs mb-1">
                  ขั้นตอนที่ 3: ตรวจสอบและยืนยันการออกใบวางบิล (SCRN03 / HLP03)
                </h4>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  ตรวจสอบความถูกต้องของข้อมูลก่อนบันทึกเข้าระบบ AS/400 BIKRTX
                </p>
              </div>

              {/* Summary Cards Grid */}
              <div className="grid grid-cols-2 gap-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
                <div className="space-y-1.5">
                  <p className="text-slate-500">
                    บริษัท: <span className="font-bold text-slate-800 dark:text-slate-200">99 — บ.ระยองอีซูซุเซลส์ จก.</span>
                  </p>
                  <p className="text-slate-500">
                    สาขา: <span className="font-bold text-slate-800 dark:text-slate-200">{wizardBranch === "00" ? "00 — สำนักงานใหญ่" : "01 — สาขา 1"}</span>
                  </p>
                  <p className="text-slate-500">
                    ลูกค้า: <span className="font-mono font-bold text-slate-900 dark:text-white">{wizardCustomerCode}</span> — {wizardCustomerName}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <p className="text-slate-500">
                    วันที่วางบิล: <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{wizardBillingDate}</span>
                  </p>
                  <p className="text-slate-500">
                    วันครบกำหนด: <span className="font-mono font-bold text-red-700 dark:text-red-400">{wizardDueDate}</span>
                  </p>
                  <p className="text-slate-500">
                    จำนวนรายการ: <span className="font-bold text-slate-800 dark:text-slate-200">{chosenInvoices.length} ใบกำกับ</span>
                  </p>
                </div>
              </div>

              {/* Total Amount & Thai Baht Text */}
              <div className="bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg p-4 text-center">
                <span className="text-xs text-slate-500 block mb-1">ยอดเงินรวมที่ออกใบวางบิลทั้งสิ้น</span>
                <span className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(chosenTotalAmount)}
                </span>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-1">
                  ({thaiBahtText(chosenTotalAmount)})
                </p>
              </div>

              {/* Invoice list overview */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 bg-white dark:bg-slate-950">
                <span className="font-bold text-slate-700 dark:text-slate-300 block mb-2">
                  รายการใบกำกับภาษีที่เลือก:
                </span>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {chosenInvoices.map((inv, i) => (
                    <div
                      key={inv.invoice_no}
                      className="flex justify-between items-center text-[11px] py-1 px-2 rounded bg-slate-50 dark:bg-slate-900"
                    >
                      <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                        {i + 1}. {inv.invoice_no} (วันที่ {inv.invoice_date})
                      </span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(inv.balance_amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Stepper Footer Controls */}
          <DialogFooter className="mt-4 border-t border-slate-200 dark:border-slate-800 pt-3 flex justify-between">
            <div>
              {wizardStep > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setWizardStep((s) => (s - 1) as 1 | 2 | 3)}
                  disabled={submitting}
                  className="text-xs"
                >
                  <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                  ย้อนกลับ
                </Button>
              )}
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCreateModalOpen(false)}
                disabled={submitting}
                className="text-xs"
              >
                ยกเลิก
              </Button>

              {wizardStep < 3 ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (wizardStep === 1) handleProceedToStep2()
                    else if (wizardStep === 2) {
                      if (chosenInvoices.length === 0) {
                        alert("กรุณาเลือกใบกำกับภาษีอย่างน้อย 1 รายการ")
                        return
                      }
                      setWizardStep(3)
                    }
                  }}
                  disabled={loadingUnpaid}
                  className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
                >
                  ถัดไป
                  <ChevronRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSubmitCreateBilling}
                  disabled={submitting}
                  className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin mr-1.5" /> กำลังบันทึก...
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5 mr-1.5" /> ยืนยันออกใบวางบิล (Enter)
                    </>
                  )}
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Customer Lookup Dialog Modal (F4 Prompt SFLCNO) ─── */}
      <Dialog open={customerModalOpen} onOpenChange={setCustomerModalOpen}>
        <DialogContent className="max-w-xl p-5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800">
          <DialogHeader className="border-b border-slate-200 dark:border-slate-800 pb-2">
            <DialogTitle className="text-sm font-bold text-slate-900 dark:text-white flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Search className="w-4 h-4 text-emerald-600" />
                ค้นหาข้อมูลลูกค้า (F4 Prompt: SFLCNO)
              </span>
              <Badge variant="outline" className="text-[10px] font-mono">
                BIKCM1 / BIKRT4 / BIKSV1
              </Badge>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={customerSearch}
                onChange={(e) => {
                  setCustomerSearch(e.target.value)
                  fetchCustomersLookup(e.target.value)
                }}
                placeholder="พิมพ์รหัสลูกค้า หรือชื่อลูกค้าเพื่อค้นหา..."
                className="pl-8 h-8 text-xs bg-slate-50 dark:bg-slate-950"
                autoFocus
              />
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-lg max-h-64 overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                  <TableRow className="text-xs">
                    <TableHead className="w-24 text-center">รหัสลูกค้า</TableHead>
                    <TableHead className="text-left">ชื่อลูกค้า / คู่ค้า</TableHead>
                    <TableHead className="w-16 text-center">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingCustomers ? (
                    <TableRow>
                      <TableCell colSpan={3} className="h-24 text-center text-slate-500">
                        <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-1 text-emerald-600" />
                        <span>กำลังค้นหาข้อมูล...</span>
                      </TableCell>
                    </TableRow>
                  ) : customersList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="h-20 text-center text-slate-500">
                        ไม่พบข้อมูลลูกค้า
                      </TableCell>
                    </TableRow>
                  ) : (
                    customersList.map((c) => (
                      <TableRow
                        key={c.customer_code}
                        onClick={() => handleSelectCustomer(c)}
                        className="cursor-pointer text-xs hover:bg-emerald-50/60 dark:hover:bg-emerald-950/40"
                      >
                        <TableCell className="text-center font-mono font-bold text-slate-900 dark:text-slate-100">
                          {c.customer_code}
                        </TableCell>
                        <TableCell className="text-left font-medium text-slate-800 dark:text-slate-200">
                          {c.customer_name}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleSelectCustomer(c)
                            }}
                            className="h-6 px-2 text-xs text-emerald-700 font-bold"
                          >
                            เลือก
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          <DialogFooter className="border-t border-slate-200 dark:border-slate-800 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCustomerModalOpen(false)}
              className="text-xs"
            >
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Single-Row Light Sticky Footer (AGENTS.md Standard) ─── */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-t border-slate-200 dark:border-slate-800 px-6 py-2 shadow-md">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
            <Button
              size="sm"
              onClick={openCreateWizard}
              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-xs"
            >
              <kbd className="mr-1 rounded bg-emerald-800/60 px-1.5 py-0.5 font-mono text-[10px]">F6</kbd>
              เพิ่มใบวางบิล
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (currentPageRows[selectedRowIndex]) {
                  handleOpenVoucher(currentPageRows[selectedRowIndex], "header")
                }
              }}
              disabled={currentPageRows.length === 0}
              className="h-7 text-xs text-slate-700 dark:text-slate-300"
            >
              <kbd className="mr-1 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px]">F1</kbd>
              ดูรายละเอียด
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (currentPageRows[selectedRowIndex]) {
                  handleOpenVoucher(currentPageRows[selectedRowIndex], "voucher")
                }
              }}
              disabled={currentPageRows.length === 0}
              className="h-7 text-xs text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800"
            >
              <kbd className="mr-1 rounded bg-emerald-100 dark:bg-emerald-950 px-1.5 py-0.5 font-mono text-[10px]">F2</kbd>
              พิมพ์ใบวางบิล (ARR410P)
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              className="h-7 text-xs text-slate-700 dark:text-slate-300"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 mr-1 text-emerald-600" />
              Excel
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.back()}
              className="h-7 text-xs text-slate-600 dark:text-slate-400 hover:text-red-600"
            >
              <kbd className="mr-1 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px]">F3</kbd>
              ย้อนกลับ / ออก
            </Button>
          </div>

          <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400 text-[11px]">
            <span>ใช้ ↑ / ↓ เลื่อนแถว</span>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span>กด Enter ดูเอกสาร</span>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span className="font-mono text-emerald-600 dark:text-emerald-400 font-medium">AS/400 ARM200C</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
