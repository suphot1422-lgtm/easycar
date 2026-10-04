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
  Plus,
  FileText,
  Building2,
  Check,
  Eye,
  X,
  Calendar,
  Layers,
  CheckSquare,
  Square,
  CreditCard,
  Banknote,
  Landmark,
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

interface ReceiptSummaryRow {
  company_code: string
  branch_code: string
  receipt_no: string
  receipt_doc_code: string
  customer_code: string
  customer_name: string
  receipt_date: string
  amount_paid: number
  items_count: number
  ref_invoices: string
  payment_type: string
  payment_type_name: string
  bank_code: string
  cheque_no: string
  cheque_date: string
  department: string
  status: string
}

interface ReceiptDetailRow {
  company_code: string
  branch_code: string
  receipt_no: string
  receipt_doc_code: string
  invoice_no: string
  invoice_doc_code: string
  customer_code: string
  customer_name: string
  receipt_date: string
  invoice_date: string
  amount_paid: number
  payment_type: string
  payment_type_name: string
  bank_code: string
  cheque_no: string
  cheque_date: string
  department: string
  status: string
}

interface ReceiptVoucherDetail {
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  receipt_no: string
  receipt_doc_code: string
  receipt_date: string
  customer_code: string
  customer_name: string
  customer_address1: string
  customer_address2: string
  payment_type: string
  payment_type_name: string
  bank_code: string
  bank_name: string
  cheque_no: string
  cheque_date: string
  department: string
  department_name: string
  total_amount: number
  items_count: number
  invoices: {
    invoice_no: string
    invoice_doc_code: string
    invoice_date: string
    invoice_total: number
    amount_paid: number
  }[]
}

interface CustomerLookup {
  customer_code: string
  customer_name: string
  address?: string
  credit_days?: number
}

interface BankLookup {
  bank_code: string
  bank_name: string
}

interface DepartmentLookup {
  department_code: string
  department_name: string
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

const COMMON_REMARKS = [
  "ชำระค่าสินค้าตามใบวางบิล",
  "ชำระค่าบริการศูนย์ซ่อม",
  "ชำระค่างวดรถยนต์",
  "รับเงินโอนเข้าบัญชีบริษัท",
  "เช็คสั่งจ่ายในนามบริษัท",
]

export default function ARM210CPage() {
  const router = useRouter()
  const searchInputRef = useRef<HTMLInputElement>(null)

  // Filters & View Mode
  const [searchTerm, setSearchTerm] = useState("")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [selectedDept, setSelectedDept] = useState("ALL")
  const [selectedPayType, setSelectedPayType] = useState("ALL")
  const [selectedBranch, setSelectedBranch] = useState("ALL")
  const [viewMode, setViewMode] = useState<"summary" | "detail">("summary")

  // Data State
  const [summaryRows, setSummaryRows] = useState<ReceiptSummaryRow[]>([])
  const [detailRows, setDetailRows] = useState<ReceiptDetailRow[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState(0)

  // Voucher Detail & Print Modal
  const [openVoucherModal, setOpenVoucherModal] = useState(false)
  const [loadingVoucher, setLoadingVoucher] = useState(false)
  const [selectedVoucher, setSelectedVoucher] = useState<ReceiptVoucherDetail | null>(null)

  // New Receipt Modal (F6)
  const [openCreateModal, setOpenCreateModal] = useState(false)
  const [newCompany] = useState("99")
  const [newBranch] = useState("00")
  const [newReceiptDate, setNewReceiptDate] = useState(getTodayAS400Date())
  const [newCustomerCode, setNewCustomerCode] = useState("")
  const [newCustomerName, setNewCustomerName] = useState("")
  const [newCustomerAddress, setNewCustomerAddress] = useState("")
  const [newPaymentType, setNewPaymentType] = useState("L") // L = Cash, C = Cheque, T = Transfer
  const [newBankCode, setNewBankCode] = useState("")
  const [newBankName, setNewBankName] = useState("")
  const [newChequeNo, setNewChequeNo] = useState("")
  const [newChequeDate, setNewChequeDate] = useState(getTodayAS400Date())
  const [newPayInType, setNewPayInType] = useState("L") // L = Local, U = Upcountry
  const [newDepartment, setNewDepartment] = useState("01")
  const [newNotes, setNewNotes] = useState("")

  // Unpaid Invoices in Create Modal
  const [unpaidInvoices, setUnpaidInvoices] = useState<UnpaidInvoice[]>([])
  const [loadingInvoices, setLoadingInvoices] = useState(false)
  const [selectedInvoiceMap, setSelectedInvoiceMap] = useState<Record<string, boolean>>({})
  const [paidAmountMap, setPaidAmountMap] = useState<Record<string, number>>({})
  const [submitting, setSubmitting] = useState(false)

  // Lookups (F4)
  const [openCustLookup, setOpenCustLookup] = useState(false)
  const [custLookupSearch, setCustLookupSearch] = useState("")
  const [custLookupList, setCustLookupList] = useState<CustomerLookup[]>([])
  const [loadingCustLookup, setLoadingCustLookup] = useState(false)

  const [openBankLookup, setOpenBankLookup] = useState(false)
  const [bankLookupSearch, setBankLookupSearch] = useState("")
  const [bankLookupList, setBankLookupList] = useState<BankLookup[]>([])

  const [openDeptLookup, setOpenDeptLookup] = useState(false)
  const [deptLookupList, setDeptLookupList] = useState<DepartmentLookup[]>([])

  // Fetch receipts list
  const fetchReceipts = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (searchTerm.trim()) params.append("search", searchTerm.trim())
      if (fromDate.trim()) params.append("from_date", fromDate.trim())
      if (toDate.trim()) params.append("to_date", toDate.trim())
      if (selectedDept !== "ALL") params.append("department", selectedDept)
      if (selectedPayType !== "ALL") params.append("payment_type", selectedPayType)
      if (selectedBranch !== "ALL") params.append("branch_code", selectedBranch)
      params.append("view_mode", viewMode)
      params.append("limit", "1000")

      const res = await fetch(`/api/v1/receipts/receipts?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        if (viewMode === "summary") {
          setSummaryRows(data.items || [])
          setTotalCount(data.total || 0)
        } else {
          setDetailRows(data.items || [])
          setTotalCount(data.total || 0)
        }
        setTotalAmount(data.total_amount || 0)
        setCurrentPage(1)
        setSelectedRowIndex(0)
      }
    } catch (err) {
      console.error("Failed to fetch receipts:", err)
    } finally {
      setLoading(false)
    }
  }, [searchTerm, fromDate, toDate, selectedDept, selectedPayType, selectedBranch, viewMode])

  useEffect(() => {
    fetchReceipts()
  }, [fetchReceipts])

  // Fetch lookups (Departments and Banks)
  useEffect(() => {
    fetch("/api/v1/receipts/departments/lookup")
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((data) => setDeptLookupList(data.items || []))
      .catch(console.error)

    fetch("/api/v1/receipts/banks/lookup")
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((data) => setBankLookupList(data.items || []))
      .catch(console.error)
  }, [])

  // Pagination slicing (10 rows per page per AS/400 SFLPAG standard)
  const activeRows = viewMode === "summary" ? summaryRows : detailRows
  const totalPages = Math.max(1, Math.ceil(activeRows.length / PAGE_SIZE))
  const displayedRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return activeRows.slice(start, start + PAGE_SIZE)
  }, [activeRows, currentPage])

  // Active selected row
  const selectedReceiptRow = displayedRows[selectedRowIndex] || null

  // Fetch Voucher Detail for Modal / Print
  const handleOpenVoucherModal = async (receiptNo: string) => {
    if (!receiptNo) return
    setLoadingVoucher(true)
    setOpenVoucherModal(true)
    try {
      const res = await fetch(`/api/v1/receipts/receipts/${receiptNo}`)
      if (res.ok) {
        const data = await res.json()
        setSelectedVoucher(data)
      } else {
        alert("ไม่พบรายละเอียดใบเสร็จรับเงิน")
      }
    } catch (e) {
      console.error(e)
      alert("เกิดข้อผิดพลาดในการดึงข้อมูลใบเสร็จ")
    } finally {
      setLoadingVoucher(false)
    }
  }

  // Print voucher handler
  const handlePrintVoucher = () => {
    printElement("receipt-voucher-print", `ใบสำคัญรับเงิน_${selectedVoucher?.receipt_no || "ARM210"}`)
  }

  // Export Excel
  const handleExportExcel = () => {
    if (activeRows.length === 0) return
    if (viewMode === "summary") {
      exportReportToExcel({
        reportCode: "ARM210C",
        reportTitle: "รายงานสรุปใบเสร็จรับเงิน (Official Receipts Summary)",
        params: {
          แผนก: selectedDept,
          ประเภทชำระ: selectedPayType,
          ช่วงวันที่: fromDate && toDate ? `${fromDate} - ${toDate}` : "ทั้งหมด",
        },
        headers: [
          "เลขที่ใบเสร็จ",
          "วันที่รับเงิน",
          "สาขา",
          "รหัสลูกค้า",
          "ชื่อลูกค้า",
          "จำนวนใบกำกับ",
          "ใบกำกับภาษีอ้างอิง",
          "วิธีชำระ",
          "ธนาคาร",
          "เลขที่เช็ค",
          "ยอดเงินชำระสุทธิ (บาท)",
          "สถานะ",
        ],
        rows: (activeRows as ReceiptSummaryRow[]).map((r) => [
          r.receipt_no,
          r.receipt_date,
          r.branch_code,
          r.customer_code,
          r.customer_name,
          r.items_count,
          r.ref_invoices,
          r.payment_type_name,
          r.bank_code || "-",
          r.cheque_no || "-",
          r.amount_paid,
          r.status,
        ]),
        summary: {
          จำนวนรวม: `${activeRows.length} รายการ`,
          ยอดรวมสุทธิ: totalAmount,
        },
      })
    } else {
      exportReportToExcel({
        reportCode: "ARM210C",
        reportTitle: "รายงานรายละเอียดใบเสร็จรับเงินแยกรายใบกำกับ (Receipts Detail Lines)",
        params: {
          แผนก: selectedDept,
          ประเภทชำระ: selectedPayType,
          ช่วงวันที่: fromDate && toDate ? `${fromDate} - ${toDate}` : "ทั้งหมด",
        },
        headers: [
          "เลขที่ใบเสร็จ",
          "วันที่รับเงิน",
          "สาขา",
          "รหัสลูกค้า",
          "ชื่อลูกค้า",
          "เลขที่ใบกำกับภาษี",
          "วันที่ใบกำกับ",
          "วิธีชำระ",
          "ธนาคาร",
          "เลขที่เช็ค",
          "ยอดเงินชำระ (บาท)",
          "สถานะ",
        ],
        rows: (activeRows as ReceiptDetailRow[]).map((r) => [
          r.receipt_no,
          r.receipt_date,
          r.branch_code,
          r.customer_code,
          r.customer_name,
          r.invoice_no,
          r.invoice_date,
          r.payment_type_name,
          r.bank_code || "-",
          r.cheque_no || "-",
          r.amount_paid,
          r.status,
        ]),
        summary: {
          จำนวนรวม: `${activeRows.length} บรรทัด`,
          ยอดรวมสุทธิ: totalAmount,
        },
      })
    }
  }

  // Auto lookup customer and invoices on driver key entry
  const handleDriverKeyCustomerLookup = async (code: string) => {
    const trimmed = code.trim()
    if (!trimmed) {
      setNewCustomerName("")
      setNewCustomerAddress("")
      setUnpaidInvoices([])
      setSelectedInvoiceMap({})
      setPaidAmountMap({})
      return
    }

    setLoadingInvoices(true)
    try {
      // 1. Fetch customer info
      const resCust = await fetch(`/api/v1/receipts/customers/lookup?search=${encodeURIComponent(trimmed)}&limit=1`)
      if (resCust.ok) {
        const dataCust = await resCust.json()
        if (dataCust.items && dataCust.items.length > 0) {
          const c = dataCust.items[0]
          setNewCustomerName(c.customer_name || "")
          setNewCustomerAddress(c.address || "")
        }
      }

      // 2. Fetch unpaid invoices for customer from BIKAM1
      const resInv = await fetch(`/api/v1/receipts/invoices?customer_code=${encodeURIComponent(trimmed)}&unpaid_only=true&limit=100`)
      if (resInv.ok) {
        const dataInv = await resInv.json()
        const items: UnpaidInvoice[] = dataInv.items || []
        setUnpaidInvoices(items)

        // Select all by default
        const sel: Record<string, boolean> = {}
        const amts: Record<string, number> = {}
        items.forEach((inv) => {
          sel[inv.invoice_no] = true
          amts[inv.invoice_no] = inv.balance_amount
        })
        setSelectedInvoiceMap(sel)
        setPaidAmountMap(amts)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingInvoices(false)
    }
  }

  // Reset form in Create Modal
  const handleOpenCreateModal = () => {
    setNewCustomerCode("")
    setNewCustomerName("")
    setNewCustomerAddress("")
    setNewReceiptDate(getTodayAS400Date())
    setNewPaymentType("L")
    setNewBankCode("")
    setNewBankName("")
    setNewChequeNo("")
    setNewChequeDate(getTodayAS400Date())
    setNewPayInType("L")
    setNewDepartment("01")
    setNewNotes("")
    setUnpaidInvoices([])
    setSelectedInvoiceMap({})
    setPaidAmountMap({})
    setOpenCreateModal(true)
  }

  // Submit payment & create receipt
  const handleCreatePaymentSubmit = async () => {
    if (!newCustomerCode.trim()) {
      alert("กรุณากรอกหรือเลือกรหัสลูกค้า")
      return
    }

    const chosen = unpaidInvoices.filter((inv) => selectedInvoiceMap[inv.invoice_no])
    if (chosen.length === 0) {
      alert("กรุณาเลือกใบกำกับภาษีอย่างน้อย 1 รายการเพื่อตัดชำระหนี้")
      return
    }

    if (newPaymentType === "C" && !newChequeNo.trim()) {
      alert("กรุณาระบุเลขที่เช็คสำหรับการชำระด้วยเช็ค")
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        company_code: newCompany,
        branch_code: newBranch,
        customer_code: newCustomerCode.trim(),
        payment_date: newReceiptDate.trim() || undefined,
        payment_type: newPaymentType,
        bank_code: newPaymentType === "C" ? newBankCode.trim() || undefined : undefined,
        cheque_no: newPaymentType === "C" ? newChequeNo.trim() || undefined : undefined,
        cheque_date: newPaymentType === "C" ? newChequeDate.trim() || undefined : undefined,
        pay_in_type: newPayInType,
        department: newDepartment,
        notes: newNotes.trim() || undefined,
        invoices: chosen.map((inv) => ({
          invoice_no: inv.invoice_no,
          doc_code: inv.doc_code || "125",
          amount_paid: paidAmountMap[inv.invoice_no] ?? inv.balance_amount,
        })),
      }

      const res = await fetch("/api/v1/receipts/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (res.ok) {
        const data = await res.json()
        alert(data.message || `ออกใบเสร็จรับเงินเลขที่ ${data.receipt_no} เรียบร้อยแล้ว`)
        setOpenCreateModal(false)
        fetchReceipts()
        if (data.receipt_no) {
          handleOpenVoucherModal(data.receipt_no)
        }
      } else {
        const err = await res.json()
        alert(`เกิดข้อผิดพลาด: ${err.detail || "ไม่สามารถบันทึกข้อมูลได้"}`)
      }
    } catch (e) {
      console.error(e)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSubmitting(false)
    }
  }

  // Total amount selected for settlement
  const currentTotalSettled = unpaidInvoices
    .filter((inv) => selectedInvoiceMap[inv.invoice_no])
    .reduce((sum, inv) => sum + (Number(paidAmountMap[inv.invoice_no]) || 0), 0)

  // Keyboard navigation & F-Keys
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Hotkey F1: Submit Create Form if open
      if (e.key === "F1") {
        e.preventDefault()
        if (openCreateModal && !submitting) {
          handleCreatePaymentSubmit()
        }
      }

      // Hotkey F2: View / Edit voucher
      if (e.key === "F2") {
        e.preventDefault()
        if (selectedReceiptRow) {
          handleOpenVoucherModal(selectedReceiptRow.receipt_no)
        }
      }

      // Hotkey F3: Exit / Back to dashboard
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/receipts")
      }

      // Hotkey F5: Refresh
      if (e.key === "F5") {
        e.preventDefault()
        fetchReceipts()
      }

      // Hotkey F6: New Receipt
      if (e.key === "F6") {
        e.preventDefault()
        if (!openCreateModal && !openVoucherModal) {
          handleOpenCreateModal()
        }
      }

      // Hotkey F8: Print voucher
      if (e.key === "F8") {
        e.preventDefault()
        if (openVoucherModal) {
          handlePrintVoucher()
        } else if (selectedReceiptRow) {
          handleOpenVoucherModal(selectedReceiptRow.receipt_no)
        }
      }

      // Hotkey F9: Excel Export
      if (e.key === "F9") {
        e.preventDefault()
        handleExportExcel()
      }

      // Hotkey F12 / Escape: Close dialogs
      if (e.key === "F12" || e.key === "Escape") {
        if (openCustLookup) {
          e.preventDefault()
          setOpenCustLookup(false)
        } else if (openBankLookup) {
          e.preventDefault()
          setOpenBankLookup(false)
        } else if (openDeptLookup) {
          e.preventDefault()
          setOpenDeptLookup(false)
        } else if (openVoucherModal) {
          e.preventDefault()
          setOpenVoucherModal(false)
        } else if (openCreateModal) {
          e.preventDefault()
          setOpenCreateModal(false)
        }
      }

      // Up / Down arrow navigation in main table (when modals closed)
      if (!openCreateModal && !openVoucherModal && !openCustLookup && !openBankLookup && !openDeptLookup) {
        if (e.key === "ArrowDown") {
          e.preventDefault()
          setSelectedRowIndex((prev) => Math.min(displayedRows.length - 1, prev + 1))
        } else if (e.key === "ArrowUp") {
          e.preventDefault()
          setSelectedRowIndex((prev) => Math.max(0, prev - 1))
        } else if (e.key === "PageDown") {
          e.preventDefault()
          setCurrentPage((prev) => Math.min(totalPages, prev + 1))
          setSelectedRowIndex(0)
        } else if (e.key === "PageUp") {
          e.preventDefault()
          setCurrentPage((prev) => Math.max(1, prev - 1))
          setSelectedRowIndex(0)
        } else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
          if (selectedReceiptRow && document.activeElement !== searchInputRef.current) {
            e.preventDefault()
            handleOpenVoucherModal(selectedReceiptRow.receipt_no)
          }
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    openCreateModal,
    openVoucherModal,
    openCustLookup,
    openBankLookup,
    openDeptLookup,
    selectedReceiptRow,
    displayedRows.length,
    totalPages,
    submitting,
    fetchReceipts,
    router,
  ])

  // Customer Lookup Search Handler
  const handleSearchCustomerLookup = async () => {
    setLoadingCustLookup(true)
    try {
      const res = await fetch(`/api/v1/receipts/customers/lookup?search=${encodeURIComponent(custLookupSearch.trim())}&limit=50`)
      if (res.ok) {
        const data = await res.json()
        setCustLookupList(data.items || [])
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingCustLookup(false)
    }
  }

  // Filtered banks for lookup dialog
  const filteredBankLookupList = useMemo(() => {
    if (!bankLookupSearch.trim()) return bankLookupList
    const q = bankLookupSearch.trim().toLowerCase()
    return bankLookupList.filter(
      (b) => b.bank_code.toLowerCase().includes(q) || b.bank_name.toLowerCase().includes(q)
    )
  }, [bankLookupList, bankLookupSearch])

  return (
    <div className="flex flex-col min-h-screen bg-slate-50/50 dark:bg-slate-950 pb-16">
      {/* ─── Standard AS/400 Header ────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
              ARM210C
            </span>
            <div>
              <h1 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                ออกใบเสร็จรับเงิน อ้างถึงใบกำกับภาษี (Official Receipts & Payment Settlement)
              </h1>
              <p className="text-[11px] text-muted-foreground font-mono">
                [AS/400: BIKAM2 / BIKAM1 / BIKCM1 / CUSSRC/ARM210]
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="text-right text-[11px] text-slate-600 dark:text-slate-400 font-medium">
              <span className="text-slate-900 dark:text-slate-200 font-semibold">99 — บ.ระยองอีซูซุเซลส์ จก.</span>
              <span className="mx-1.5 text-slate-300 dark:text-slate-700">|</span>
              <span className="text-slate-700 dark:text-slate-300">00 — สำนักงานใหญ่</span>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Standard 2-Row Filter Bar ──────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 space-y-2">
        {/* Row 1: Search & Date Range */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") fetchReceipts()
              }}
              placeholder="ค้นหาเลขที่ใบเสร็จ, รหัส/ชื่อลูกค้า, ใบกำกับ, หรือเลขที่เช็ค..."
              className="h-8 pl-8 pr-3 text-xs bg-slate-50/50 dark:bg-slate-950"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground text-[11px] whitespace-nowrap">วันที่รับเงิน:</span>
            <div className="w-32">
              <AS400DatePicker
                value={fromDate}
                onChange={setFromDate}
                className="h-8 text-xs font-mono"
              />
            </div>
            <span className="text-muted-foreground text-xs">-</span>
            <div className="w-32">
              <AS400DatePicker
                value={toDate}
                onChange={setToDate}
                className="h-8 text-xs font-mono"
              />
            </div>
          </div>

          <Button
            size="sm"
            onClick={fetchReceipts}
            className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1 px-3 shadow-sm"
          >
            <Search className="w-3.5 h-3.5" />
            ค้นหา (Enter)
          </Button>

          {(searchTerm || fromDate || toDate || selectedDept !== "ALL" || selectedPayType !== "ALL" || selectedBranch !== "ALL") && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSearchTerm("")
                setFromDate("")
                setToDate("")
                setSelectedDept("ALL")
                setSelectedPayType("ALL")
                setSelectedBranch("ALL")
              }}
              className="h-8 text-xs text-muted-foreground hover:text-slate-900"
            >
              <X className="w-3.5 h-3.5 mr-1" />
              ล้างตัวกรอง
            </Button>
          )}
        </div>

        {/* Row 2: Dropdowns & Mode Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-slate-100 dark:border-slate-800/60">
          <div className="flex flex-wrap items-center gap-2">
            {/* Department Dropdown */}
            <div className="flex items-center gap-1">
              <span className="text-muted-foreground text-[11px]">แผนก:</span>
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="h-7 px-2 text-xs rounded border border-input bg-background font-mono"
              >
                <option value="ALL">ทั้งหมด</option>
                {deptLookupList.map((d) => (
                  <option key={d.department_code} value={d.department_code}>
                    {d.department_code} — {d.department_name}
                  </option>
                ))}
              </select>
            </div>

            {/* Payment Type Dropdown */}
            <div className="flex items-center gap-1">
              <span className="text-muted-foreground text-[11px]">วิธีชำระ:</span>
              <select
                value={selectedPayType}
                onChange={(e) => setSelectedPayType(e.target.value)}
                className="h-7 px-2 text-xs rounded border border-input bg-background font-mono"
              >
                <option value="ALL">ทั้งหมด (All Types)</option>
                <option value="L">เงินสด (L - Cash)</option>
                <option value="C">เช็ค (C - Cheque)</option>
                <option value="T">โอนเงิน (T - Transfer)</option>
              </select>
            </div>

            {/* Branch Dropdown */}
            <div className="flex items-center gap-1">
              <span className="text-muted-foreground text-[11px]">สาขา:</span>
              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="h-7 px-2 text-xs rounded border border-input bg-background font-mono"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="00">00 — สำนักงานใหญ่</option>
                <option value="01">01 — สาขาปลวกแดง</option>
                <option value="02">02 — ศูนย์ซ่อมสี</option>
              </select>
            </div>
          </div>

          {/* Right actions: View mode toggle & Buttons */}
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setViewMode("summary")}
                className={cn(
                  "px-2.5 py-1 text-xs font-medium rounded transition-all",
                  viewMode === "summary"
                    ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                )}
              >
                สรุปรายใบเสร็จ
              </button>
              <button
                type="button"
                onClick={() => setViewMode("detail")}
                className={cn(
                  "px-2.5 py-1 text-xs font-medium rounded transition-all",
                  viewMode === "detail"
                    ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                )}
              >
                แยกรายใบกำกับ
              </button>
            </div>

            <Button
              size="sm"
              variant="outline"
              onClick={fetchReceipts}
              className="h-7 text-xs gap-1"
              title="รีเฟรชข้อมูล (F5)"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              รีเฟรช (F5)
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={handleExportExcel}
              className="h-7 text-xs gap-1 text-emerald-700 dark:text-emerald-400 border-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950"
              title="ส่งออกรายงาน Excel (F9)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel (F9)
            </Button>
          </div>
        </div>
      </div>

      {/* ─── Helper Action Hint Banner ───────────────────────────────────────── */}
      <div className="bg-blue-50/80 dark:bg-blue-950/40 border-b border-blue-100 dark:border-blue-900/50 px-4 py-1.5 flex items-center justify-between text-[11px] text-blue-900 dark:text-blue-300">
        <div className="flex items-center gap-2">
          <span>💡 ดับเบิลคลิกแถวเพื่อดูตัวอย่าง/พิมพ์ • F2: ดูรายละเอียด • F6: ออกใบเสร็จใหม่ • F8: พิมพ์ใบสำคัญ • ↑/↓: นำทางแถว</span>
        </div>
        <div className="font-mono text-muted-foreground text-[10px]">
          แสดง 10 รายการต่อหน้า (Subfile SFLPAG 10)
        </div>
      </div>

      {/* ─── Table Data Grid (Subfile 10 Rows Standard) ─────────────────────── */}
      <div className="flex-1 px-4 py-2">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80 sticky top-0 z-10">
              <TableRow className="text-[11px] hover:bg-transparent">
                <TableHead className="w-12 text-center">#</TableHead>
                <TableHead className="w-24 text-center font-bold">เลขที่ใบเสร็จ</TableHead>
                <TableHead className="w-20 text-center font-bold">วันที่รับเงิน</TableHead>
                <TableHead className="w-14 text-center">สาขา</TableHead>
                <TableHead className="w-24 text-center">รหัสลูกค้า</TableHead>
                <TableHead className="min-w-[180px]">ชื่อลูกค้า</TableHead>
                {viewMode === "summary" ? (
                  <>
                    <TableHead className="min-w-[200px]">ใบกำกับภาษีอ้างอิง</TableHead>
                    <TableHead className="w-24 text-center">วิธีชำระ</TableHead>
                    <TableHead className="w-36 text-center">ธนาคาร / เช็ค</TableHead>
                    <TableHead className="w-32 text-right font-bold">ยอดเงินชำระสุทธิ (บาท)</TableHead>
                  </>
                ) : (
                  <>
                    <TableHead className="w-36 text-center font-bold">เลขที่ใบกำกับภาษี</TableHead>
                    <TableHead className="w-20 text-center">วันที่ใบกำกับ</TableHead>
                    <TableHead className="w-20 text-center">วิธีชำระ</TableHead>
                    <TableHead className="w-32 text-center">ธนาคาร / เช็ค</TableHead>
                    <TableHead className="w-28 text-right font-bold">ยอดเงินชำระ (บาท)</TableHead>
                  </>
                )}
                <TableHead className="w-16 text-center">สถานะ</TableHead>
                <TableHead className="w-16 text-center">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={viewMode === "summary" ? 11 : 12} className="h-48 text-center text-muted-foreground text-xs">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
                      กำลังโหลดข้อมูลใบเสร็จรับเงิน...
                    </div>
                  </TableCell>
                </TableRow>
              ) : displayedRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={viewMode === "summary" ? 11 : 12} className="h-48 text-center text-muted-foreground text-xs">
                    ไม่พบข้อมูลใบเสร็จรับเงินตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                displayedRows.map((row: any, idx: number) => {
                  const isSelected = idx === selectedRowIndex
                  const ptBadge =
                    row.payment_type === "L" ? (
                      <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] px-1.5 py-0 font-normal">
                        เงินสด
                      </Badge>
                    ) : row.payment_type === "C" ? (
                      <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 text-[10px] px-1.5 py-0 font-normal">
                        เช็ค
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200 text-[10px] px-1.5 py-0 font-normal">
                        โอนเงิน
                      </Badge>
                    )

                  return (
                    <TableRow
                      key={`${row.receipt_no}-${idx}`}
                      onClick={() => setSelectedRowIndex(idx)}
                      onDoubleClick={() => handleOpenVoucherModal(row.receipt_no)}
                      className={cn(
                        "h-8 text-xs cursor-pointer transition-colors border-b border-slate-100 dark:border-slate-800",
                        isSelected
                          ? "bg-blue-100/70 dark:bg-blue-900/40 hover:bg-blue-100/90 font-medium"
                          : idx % 2 === 0
                          ? "bg-white dark:bg-slate-900 hover:bg-slate-50/80"
                          : "bg-slate-50/50 dark:bg-slate-950/50 hover:bg-slate-50/80"
                      )}
                    >
                      <TableCell className="text-center font-mono text-[11px] text-muted-foreground">
                        {(currentPage - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      <TableCell className="text-center font-mono font-semibold text-blue-700 dark:text-blue-400">
                        {row.receipt_no}
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300">
                        {row.receipt_date}
                      </TableCell>
                      <TableCell className="text-center font-mono text-muted-foreground">
                        {row.branch_code}
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-800 dark:text-slate-200">
                        {row.customer_code}
                      </TableCell>
                      <TableCell className="truncate max-w-[200px]" title={row.customer_name}>
                        {row.customer_name}
                      </TableCell>

                      {viewMode === "summary" ? (
                        <>
                          <TableCell className="truncate max-w-[220px]">
                            <div className="flex items-center gap-1.5 font-mono text-[11px]">
                              <span className="text-xs bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded text-slate-600 border text-[10px]">
                                {row.items_count} ใบ
                              </span>
                              <span className="truncate text-slate-600 dark:text-slate-400" title={row.ref_invoices}>
                                {row.ref_invoices || "-"}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-center">{ptBadge}</TableCell>
                          <TableCell className="text-center font-mono text-[11px] text-slate-600 dark:text-slate-400">
                            {row.bank_code || row.cheque_no ? (
                              <span>
                                {row.bank_code && <span className="font-semibold text-slate-800 dark:text-slate-200 mr-1">{row.bank_code}</span>}
                                {row.cheque_no && <span>#{row.cheque_no}</span>}
                              </span>
                            ) : (
                              "-"
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(row.amount_paid)}
                          </TableCell>
                        </>
                      ) : (
                        <>
                          <TableCell className="text-center font-mono font-medium text-slate-800 dark:text-slate-200">
                            {row.invoice_no}
                          </TableCell>
                          <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400">
                            {row.invoice_date}
                          </TableCell>
                          <TableCell className="text-center">{ptBadge}</TableCell>
                          <TableCell className="text-center font-mono text-[11px] text-slate-600 dark:text-slate-400">
                            {row.bank_code || row.cheque_no ? `${row.bank_code || ""} #${row.cheque_no || ""}` : "-"}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(row.amount_paid)}
                          </TableCell>
                        </>
                      )}

                      <TableCell className="text-center">
                        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] px-1 py-0 font-normal">
                          {row.status === "A" ? "ปกติ" : row.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenVoucherModal(row.receipt_no)
                          }}
                          className="h-6 w-6 text-blue-600 hover:text-blue-800 hover:bg-blue-50"
                          title="ดูตัวอย่าง / พิมพ์ใบสำคัญ (F8)"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* ─── Standard Sticky Footer Bar (ARM110C Standard) ───────────────────── */}
      <footer className="fixed bottom-0 left-0 right-0 h-10 bg-slate-100 dark:bg-slate-900 border-t border-slate-300 dark:border-slate-800 px-4 flex items-center justify-between z-30 shadow-lg text-xs">
        {/* Left: Summary and selection info */}
        <div className="flex items-center gap-3 font-mono text-[11px]">
          <span className="text-slate-600 dark:text-slate-400">
            จำนวน: <strong className="text-slate-900 dark:text-slate-100">{activeRows.length}</strong> รายการ
          </span>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span className="text-slate-600 dark:text-slate-400">
            ยอดรวม:{" "}
            <strong className="text-emerald-700 dark:text-emerald-400 font-semibold text-xs">
              {formatCurrency(totalAmount)}
            </strong>{" "}
            บาท
          </span>
          {selectedReceiptRow && (
            <>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span className="text-blue-700 dark:text-blue-400 font-sans truncate max-w-xs">
                เลือก: <strong>#{selectedReceiptRow.receipt_no}</strong> ({selectedReceiptRow.customer_name})
              </span>
            </>
          )}
        </div>

        {/* Center: AS/400 Subfile Pagination Control */}
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            disabled={currentPage <= 1}
            onClick={() => {
              setCurrentPage((p) => Math.max(1, p - 1))
              setSelectedRowIndex(0)
            }}
            className="h-6 w-6 p-0"
            title="หน้าก่อนหน้า (PageUp)"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </Button>
          <span className="font-mono text-[11px] px-2 text-slate-700 dark:text-slate-300">
            {currentPage} / {totalPages}
          </span>
          <Button
            size="sm"
            variant="ghost"
            disabled={currentPage >= totalPages}
            onClick={() => {
              setCurrentPage((p) => Math.min(totalPages, p + 1))
              setSelectedRowIndex(0)
            }}
            className="h-6 w-6 p-0"
            title="หน้าถัดไป (PageDown)"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>

        {/* Right: AS/400 Hotkey Actions */}
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            disabled={!selectedReceiptRow}
            onClick={() => selectedReceiptRow && handleOpenVoucherModal(selectedReceiptRow.receipt_no)}
            className="h-7 text-xs border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950 font-normal px-2.5"
          >
            ✎ ดูข้อมูล (F2)
          </Button>

          <Button
            size="sm"
            onClick={handleOpenCreateModal}
            className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white font-normal px-2.5 shadow-sm"
          >
            + ออกใบเสร็จใหม่ (F6)
          </Button>

          <Button
            size="sm"
            variant="outline"
            disabled={!selectedReceiptRow}
            onClick={() => selectedReceiptRow && handleOpenVoucherModal(selectedReceiptRow.receipt_no)}
            className="h-7 text-xs border-slate-300 dark:border-slate-700 font-normal px-2.5"
          >
            🖨 พิมพ์ (F8)
          </Button>

          <Button
            size="sm"
            variant="ghost"
            onClick={() => router.push("/receipts")}
            className="h-7 text-xs text-slate-600 hover:text-slate-900 font-normal px-2"
          >
            ⎋ ออก (F3)
          </Button>
        </div>
      </footer>

      {/* ─── Modal 1: ออกใบเสร็จรับเงินใหม่ (New Official Receipt - F6) ────── */}
      <Dialog open={openCreateModal} onOpenChange={setOpenCreateModal}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="px-5 py-3 border-b bg-slate-50 dark:bg-slate-900">
            <DialogTitle className="text-sm font-semibold flex items-center gap-2">
              <span className="font-mono text-xs bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300 px-2 py-0.5 rounded border border-emerald-200">
                ARM210
              </span>
              ออกใบเสร็จรับเงิน อ้างถึงใบกำกับภาษี (Customer Payment Voucher Settlement)
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-5 py-3 space-y-3 text-xs">
            {/* Form Section 1: Header information */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-slate-50/80 dark:bg-slate-900/40 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              {/* Company & Branch (Readonly Locked Red Text) */}
              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">บริษัท</label>
                <Input
                  disabled
                  value="99 — บ.ระยองอีซูซุเซลส์ จก."
                  className="h-7 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">สาขา</label>
                <Input
                  disabled
                  value="00 — สำนักงานใหญ่"
                  className="h-7 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>

              {/* Next Receipt No (Locked Auto) */}
              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">เลขที่ใบเสร็จรับเงิน</label>
                <Input
                  disabled
                  value="Auto (สร้างเลขอัตโนมัติ)"
                  className="h-7 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>

              {/* Payment Date */}
              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">วันที่รับเงิน</label>
                <AS400DatePicker
                  value={newReceiptDate}
                  onChange={setNewReceiptDate}
                  className="h-7 text-xs font-mono"
                />
              </div>
            </div>

            {/* Form Section 2: Customer Driver Key & Auto-fill */}
            <div className="bg-slate-50/80 dark:bg-slate-900/40 p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      รหัสลูกค้า (Customer No.) <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setCustLookupSearch("")
                        handleSearchCustomerLookup()
                        setOpenCustLookup(true)
                      }}
                      className="text-[10px] text-blue-600 hover:underline flex items-center gap-0.5"
                    >
                      <Search className="w-2.5 h-2.5" /> ค้นหาลูกค้า (F4)
                    </button>
                  </div>
                  <div className="flex gap-1">
                    <Input
                      value={newCustomerCode}
                      onChange={(e) => setNewCustomerCode(e.target.value)}
                      onBlur={() => handleDriverKeyCustomerLookup(newCustomerCode)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleDriverKeyCustomerLookup(newCustomerCode)
                      }}
                      placeholder=""
                      maxLength={7}
                      className="h-7 text-xs font-mono font-semibold"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      onClick={() => handleDriverKeyCustomerLookup(newCustomerCode)}
                      className="h-7 px-2 text-xs"
                    >
                      ดึงข้อมูล
                    </Button>
                  </div>
                </div>

                <div className="space-y-1 md:col-span-2">
                  <label className="text-[11px] text-muted-foreground">ชื่อลูกค้า</label>
                  <Input
                    readOnly
                    value={newCustomerName}
                    placeholder=""
                    className="h-7 text-xs font-semibold bg-slate-100/60 dark:bg-slate-800/60 border-slate-200 text-slate-800 dark:text-slate-200"
                  />
                </div>
              </div>

              {newCustomerAddress && (
                <div className="text-[11px] text-muted-foreground pl-1">
                  ที่อยู่: <span className="text-slate-700 dark:text-slate-300 font-mono">{newCustomerAddress}</span>
                </div>
              )}
            </div>

            {/* Form Section 3: Payment Type & Cheque Info */}
            <div className="bg-slate-50/80 dark:bg-slate-900/40 p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                    วิธีการชำระเงิน <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-1">
                    {[
                      { code: "L", label: "เงินสด", icon: Banknote },
                      { code: "C", label: "เช็ค", icon: CreditCard },
                      { code: "T", label: "โอนเงิน", icon: Landmark },
                    ].map((pt) => {
                      const Icon = pt.icon
                      const active = newPaymentType === pt.code
                      return (
                        <button
                          key={pt.code}
                          type="button"
                          onClick={() => setNewPaymentType(pt.code)}
                          className={cn(
                            "flex-1 h-7 px-2 text-xs rounded border flex items-center justify-center gap-1 transition-all",
                            active
                              ? "bg-blue-600 text-white border-blue-600 font-medium shadow-sm"
                              : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 hover:bg-slate-50"
                          )}
                        >
                          <Icon className="w-3 h-3" />
                          {pt.label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-muted-foreground">แผนก</label>
                  <select
                    value={newDepartment}
                    onChange={(e) => setNewDepartment(e.target.value)}
                    className="h-7 w-full px-2 text-xs rounded border border-input bg-background font-mono"
                  >
                    {deptLookupList.map((d) => (
                      <option key={d.department_code} value={d.department_code}>
                        {d.department_code} — {d.department_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 md:col-span-2">
                  <label className="text-[11px] text-muted-foreground">บันทึกช่วยจำ (หมายเหตุ)</label>
                  <Input
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    maxLength={60}
                    placeholder=""
                    className="h-7 text-xs"
                  />
                </div>
              </div>

              {/* Common Remarks Chips */}
              <div className="flex flex-wrap items-center gap-1 pt-1">
                <span className="text-[10px] text-muted-foreground">ข้อความด่วน:</span>
                {COMMON_REMARKS.map((txt) => (
                  <button
                    key={txt}
                    type="button"
                    onClick={() => setNewNotes(txt)}
                    className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200/70 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
                  >
                    + {txt}
                  </button>
                ))}
              </div>

              {/* Cheque Detail Row if Payment Type == 'C' */}
              {newPaymentType === "C" && (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 p-2.5 bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 rounded-md mt-2">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                        รหัสธนาคาร <span className="text-red-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setBankLookupSearch("")
                          setOpenBankLookup(true)
                        }}
                        className="text-[10px] text-blue-600 hover:underline flex items-center gap-0.5"
                      >
                        <Search className="w-2.5 h-2.5" /> ค้นหาธนาคาร (F4)
                      </button>
                    </div>
                    <Input
                      value={newBankCode}
                      onChange={(e) => setNewBankCode(e.target.value.toUpperCase())}
                      maxLength={3}
                      placeholder=""
                      className="h-7 text-xs font-mono uppercase"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      เลขที่เช็ค (8 หลัก) <span className="text-red-500">*</span>
                    </label>
                    <Input
                      value={newChequeNo}
                      onChange={(e) => setNewChequeNo(e.target.value.trim())}
                      maxLength={8}
                      placeholder=""
                      className="h-7 text-xs font-mono font-bold"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] text-muted-foreground">วันที่หน้าเช็ค</label>
                    <AS400DatePicker
                      value={newChequeDate}
                      onChange={setNewChequeDate}
                      className="h-7 text-xs font-mono"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] text-muted-foreground">ประเภทเช็ค</label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setNewPayInType("L")}
                        className={cn(
                          "flex-1 h-7 text-xs rounded border transition-all",
                          newPayInType === "L"
                            ? "bg-blue-600 text-white border-blue-600 font-medium"
                            : "bg-white dark:bg-slate-900 text-slate-700 border-slate-200"
                        )}
                      >
                        ในเขต (Local)
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewPayInType("U")}
                        className={cn(
                          "flex-1 h-7 text-xs rounded border transition-all",
                          newPayInType === "U"
                            ? "bg-blue-600 text-white border-blue-600 font-medium"
                            : "bg-white dark:bg-slate-900 text-slate-700 border-slate-200"
                        )}
                      >
                        ข้ามเขต (Upcountry)
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Form Section 4: Unpaid Invoices Selection Grid */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs px-1">
                <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-blue-600" />
                  รายการใบกำกับภาษีค้างชำระ (Unpaid Tax Invoices from BIKAM1)
                </span>
                <span className="text-[11px] text-muted-foreground font-mono">
                  พบ {unpaidInvoices.length} รายการ
                </span>
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden max-h-56 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    <tr className="border-b h-7">
                      <th className="w-10 px-2 text-center">
                        <input
                          type="checkbox"
                          checked={unpaidInvoices.length > 0 && unpaidInvoices.every((i) => selectedInvoiceMap[i.invoice_no])}
                          onChange={(e) => {
                            const val = e.target.checked
                            const nextMap: Record<string, boolean> = {}
                            unpaidInvoices.forEach((i) => {
                              nextMap[i.invoice_no] = val
                            })
                            setSelectedInvoiceMap(nextMap)
                          }}
                          className="rounded border-slate-300"
                        />
                      </th>
                      <th className="px-2 font-mono">เลขที่ใบกำกับ</th>
                      <th className="px-2 text-center font-mono">วันที่</th>
                      <th className="px-2 text-center font-mono">ครบกำหนด</th>
                      <th className="px-2 text-right font-mono">ยอดใบกำกับ</th>
                      <th className="px-2 text-right font-mono text-amber-700 dark:text-amber-400">ยอดคงค้างเดิม</th>
                      <th className="px-2 text-right font-mono text-emerald-700 dark:text-emerald-400 w-32">ยอดรับชำระ (AMTP)</th>
                      <th className="px-2 text-right font-mono w-24">คงเหลือหลังตัด</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingInvoices ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-muted-foreground">
                          <div className="flex items-center justify-center gap-2">
                            <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
                            กำลังค้นหาใบกำกับภาษีค้างชำระ...
                          </div>
                        </td>
                      </tr>
                    ) : unpaidInvoices.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-muted-foreground">
                          {newCustomerCode.trim()
                            ? "ไม่พบใบกำกับภาษีค้างชำระของลูกค้ารายนี้"
                            : "กรุณาระบุรหัสลูกค้าเพื่อดึงรายการใบกำกับภาษีค้างชำระ"}
                        </td>
                      </tr>
                    ) : (
                      unpaidInvoices.map((inv) => {
                        const isChecked = !!selectedInvoiceMap[inv.invoice_no]
                        const paidAmt = paidAmountMap[inv.invoice_no] ?? inv.balance_amount
                        const remaining = Math.max(0, inv.balance_amount - paidAmt)

                        return (
                          <tr
                            key={inv.invoice_no}
                            className={cn(
                              "border-b border-slate-100 dark:border-slate-800 h-8 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors",
                              isChecked ? "bg-blue-50/40 dark:bg-blue-950/20 font-medium" : ""
                            )}
                          >
                            <td className="px-2 text-center">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) =>
                                  setSelectedInvoiceMap((prev) => ({
                                    ...prev,
                                    [inv.invoice_no]: e.target.checked,
                                  }))
                                }
                                className="rounded border-slate-300"
                              />
                            </td>
                            <td className="px-2 font-mono font-semibold text-blue-700 dark:text-blue-400">
                              {inv.invoice_no}
                            </td>
                            <td className="px-2 text-center font-mono text-slate-600 dark:text-slate-400">
                              {inv.invoice_date}
                            </td>
                            <td className="px-2 text-center font-mono text-slate-600 dark:text-slate-400">
                              {inv.due_date}
                            </td>
                            <td className="px-2 text-right font-mono text-slate-700 dark:text-slate-300">
                              {formatCurrency(inv.total_amount)}
                            </td>
                            <td className="px-2 text-right font-mono text-amber-700 dark:text-amber-400 font-semibold">
                              {formatCurrency(inv.balance_amount)}
                            </td>
                            <td className="px-2 text-right">
                              <Input
                                type="number"
                                step="0.01"
                                disabled={!isChecked}
                                value={paidAmt}
                                onFocus={(e) => e.target.select()}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value) || 0
                                  setPaidAmountMap((prev) => ({
                                    ...prev,
                                    [inv.invoice_no]: val,
                                  }))
                                }}
                                className="h-6 w-28 text-xs font-mono text-right ml-auto font-bold text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-900 border-slate-300"
                              />
                            </td>
                            <td className="px-2 text-right font-mono text-slate-500 text-[11px]">
                              {formatCurrency(remaining)}
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Settle Summary Block */}
            <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-3 rounded-lg flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs text-emerald-900 dark:text-emerald-300">
                  เลือกชำระ:{" "}
                  <strong>{unpaidInvoices.filter((i) => selectedInvoiceMap[i.invoice_no]).length}</strong> รายการ
                </span>
                {currentTotalSettled > 0 && (
                  <div className="text-[11px] text-emerald-800 dark:text-emerald-400 italic font-mono mt-0.5">
                    ({thaiBahtText(currentTotalSettled)})
                  </div>
                )}
              </div>

              <div className="text-right">
                <span className="text-xs text-emerald-900 dark:text-emerald-300 mr-2">ยอดรับชำระสุทธิ:</span>
                <span className="text-lg font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(currentTotalSettled)}
                </span>{" "}
                <span className="text-xs text-emerald-900 dark:text-emerald-300">บาท</span>
              </div>
            </div>
          </div>

          <DialogFooter className="px-5 py-3 border-t bg-slate-50 dark:bg-slate-900 gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setOpenCreateModal(false)}
              className="h-8 text-xs"
            >
              ยกเลิก (F12 / Esc)
            </Button>
            <Button
              size="sm"
              disabled={submitting || unpaidInvoices.length === 0 || currentTotalSettled <= 0}
              onClick={handleCreatePaymentSubmit}
              className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shadow-sm"
            >
              <Check className="w-3.5 h-3.5" />
              {submitting ? "กำลังบันทึก..." : "บันทึกและออกใบเสร็จ (F1 / Enter)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Modal 2: พิมพ์ / ดูตัวอย่างใบสำคัญรับเงิน (Print Preview / Voucher) ─ */}
      <Dialog open={openVoucherModal} onOpenChange={setOpenVoucherModal}>
        <DialogContent className="max-w-3xl max-h-[92vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="px-5 py-3 border-b bg-slate-50 dark:bg-slate-900">
            <DialogTitle className="text-sm font-semibold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <span className="font-mono text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded border border-blue-200">
                  ARM210P
                </span>
                ใบสำคัญรับเงิน / ใบเสร็จรับเงิน (Payment Voucher / Official Receipt)
              </span>
              {selectedVoucher && (
                <span className="font-mono text-xs text-blue-700 font-bold mr-6">
                  เลขที่ #{selectedVoucher.receipt_no}
                </span>
              )}
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-5">
            {loadingVoucher ? (
              <div className="h-64 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
                <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
                กำลังโหลดเอกสารใบเสร็จรับเงิน...
              </div>
            ) : selectedVoucher ? (
              <div
                id="receipt-voucher-print"
                className="bg-amber-50/20 dark:bg-slate-950 font-mono text-slate-800 dark:text-slate-200 border-2 border-slate-700 dark:border-slate-600 p-6 rounded shadow-md text-xs space-y-4"
              >
                {/* Header */}
                <div className="text-center border-b pb-3 border-slate-400">
                  <h2 className="text-base font-bold tracking-wide">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                  <p className="text-[11px] text-muted-foreground">
                    สำนักงานใหญ่: 99 หมู่ 1 ต.เชิงเนิน อ.เมือง จ.ระยอง 21000
                  </p>
                  <h3 className="text-sm font-bold mt-2 text-slate-900 dark:text-slate-100">
                    ใบสำคัญรับเงิน / ใบเสร็จรับเงิน (OFFICIAL RECEIPT / PAYMENT VOUCHER)
                  </h3>
                  <p className="text-[10px] text-muted-foreground font-mono">
                    [ต้นแบบ AS/400: ARM210P / ARR410P — BIKAM2]
                  </p>
                </div>

                {/* Voucher Meta Info */}
                <div className="grid grid-cols-2 gap-3 text-[11px] bg-slate-50 dark:bg-slate-900/50 p-2.5 rounded border border-slate-300 dark:border-slate-700">
                  <div className="space-y-1">
                    <div>
                      เลขที่เอกสาร: <strong className="text-blue-700">{selectedVoucher.receipt_no}</strong> (รหัส 171)
                    </div>
                    <div>
                      วันที่รับเงิน: <strong>{selectedVoucher.receipt_date}</strong>
                    </div>
                    <div>
                      แผนก: <strong>{selectedVoucher.department} — {selectedVoucher.department_name || "รถยนต์/บริการ"}</strong>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div>
                      ลูกค้า: <strong>{selectedVoucher.customer_code}</strong> — {selectedVoucher.customer_name}
                    </div>
                    {selectedVoucher.customer_address1 && (
                      <div className="text-[10px] text-muted-foreground truncate">
                        ที่อยู่: {selectedVoucher.customer_address1} {selectedVoucher.customer_address2}
                      </div>
                    )}
                    <div>
                      วิธีการชำระ: <strong className="text-emerald-700">{selectedVoucher.payment_type_name}</strong>
                      {selectedVoucher.bank_code && (
                        <span className="ml-1.5">
                          ธนาคาร: <strong>{selectedVoucher.bank_code}</strong> ({selectedVoucher.bank_name || "-"})
                        </span>
                      )}
                      {selectedVoucher.cheque_no && (
                        <span className="ml-1.5">
                          เลขที่เช็ค: <strong>#{selectedVoucher.cheque_no}</strong> (ลงวันที่ {selectedVoucher.cheque_date})
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Settle Invoices Table */}
                <table className="w-full text-left border-collapse text-xs border border-slate-400">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-[11px] border-b border-slate-400">
                    <tr className="h-7">
                      <th className="w-10 px-2 text-center border-r border-slate-300">ลำดับ</th>
                      <th className="px-2 border-r border-slate-300">เลขที่ใบกำกับภาษี (Invoice No.)</th>
                      <th className="w-24 px-2 text-center border-r border-slate-300">วันที่ใบกำกับ</th>
                      <th className="w-32 px-2 text-right border-r border-slate-300">ยอดเงินใบกำกับ</th>
                      <th className="w-32 px-2 text-right font-bold">ยอดเงินรับชำระ (บาท)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedVoucher.invoices.map((inv, idx) => (
                      <tr key={inv.invoice_no} className="border-b border-slate-200 dark:border-slate-800 h-7">
                        <td className="px-2 text-center font-mono text-muted-foreground border-r border-slate-300">
                          {idx + 1}
                        </td>
                        <td className="px-2 font-mono font-semibold text-blue-700 border-r border-slate-300">
                          {inv.invoice_no}
                        </td>
                        <td className="px-2 text-center font-mono border-r border-slate-300">
                          {inv.invoice_date}
                        </td>
                        <td className="px-2 text-right font-mono border-r border-slate-300">
                          {formatCurrency(inv.invoice_total)}
                        </td>
                        <td className="px-2 text-right font-mono font-bold text-emerald-700">
                          {formatCurrency(inv.amount_paid)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 dark:bg-slate-800/80 font-bold border-t border-slate-400 h-8">
                      <td colSpan={3} className="px-3 text-right border-r border-slate-300">
                        จำนวนเงินตัวอักษร:{" "}
                        <span className="italic font-normal text-[11px] text-slate-700 dark:text-slate-300">
                          ({thaiBahtText(selectedVoucher.total_amount)})
                        </span>
                      </td>
                      <td className="px-2 text-right border-r border-slate-300">ยอดรวมสุทธิ:</td>
                      <td className="px-2 text-right font-mono text-emerald-700 text-sm font-bold">
                        {formatCurrency(selectedVoucher.total_amount)}
                      </td>
                    </tr>
                  </tfoot>
                </table>

                {/* Signatures */}
                <div className="grid grid-cols-3 gap-6 pt-6 text-center text-xs">
                  <div className="space-y-8">
                    <div className="border-b border-dotted border-slate-400 w-3/4 mx-auto" />
                    <div>ผู้รับเงิน / แคชเชียร์</div>
                  </div>
                  <div className="space-y-8">
                    <div className="border-b border-dotted border-slate-400 w-3/4 mx-auto" />
                    <div>ผู้ตรวจสอบบัญชี</div>
                  </div>
                  <div className="space-y-8">
                    <div className="border-b border-dotted border-slate-400 w-3/4 mx-auto" />
                    <div>ผู้มีอำนาจลงนาม / ผู้จัดการ</div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <DialogFooter className="px-5 py-3 border-t bg-slate-50 dark:bg-slate-900 gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setOpenVoucherModal(false)}
              className="h-8 text-xs"
            >
              ปิดหน้าต่าง (F12 / Esc)
            </Button>
            <Button
              size="sm"
              onClick={handlePrintVoucher}
              className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5 shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              สั่งพิมพ์เอกสาร (Print / F8)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Modal 3: F4 Customer Lookup (SFLCNO) ───────────────────────────── */}
      <Dialog open={openCustLookup} onOpenChange={setOpenCustLookup}>
        <DialogContent className="max-w-xl max-h-[85vh] flex flex-col p-0">
          <DialogHeader className="px-4 py-3 border-b bg-slate-50 dark:bg-slate-900">
            <DialogTitle className="text-xs font-semibold flex items-center gap-2">
              <span className="font-mono bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded text-[10px]">SFLCNO</span>
              ค้นหาข้อมูลลูกค้า (Customer Prompt - F4)
            </DialogTitle>
          </DialogHeader>

          <div className="p-3 border-b bg-white dark:bg-slate-900 flex gap-2">
            <div className="relative flex-1">
              <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={custLookupSearch}
                onChange={(e) => setCustLookupSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSearchCustomerLookup()
                }}
                placeholder="พิมพ์รหัส หรือชื่อลูกค้าเพื่อค้นหา..."
                className="h-7 pl-7 text-xs font-mono"
              />
            </div>
            <Button size="sm" onClick={handleSearchCustomerLookup} className="h-7 text-xs px-3">
              ค้นหา
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto max-h-72 p-1">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0 text-[11px] text-muted-foreground">
                <tr className="border-b h-7">
                  <th className="px-2 w-24">รหัสลูกค้า</th>
                  <th className="px-2">ชื่อลูกค้า</th>
                  <th className="w-16 px-2 text-center">เลือก</th>
                </tr>
              </thead>
              <tbody>
                {loadingCustLookup ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-muted-foreground">
                      กำลังค้นหาลูกค้า...
                    </td>
                  </tr>
                ) : custLookupList.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-muted-foreground">
                      ไม่พบข้อมูลลูกค้า
                    </td>
                  </tr>
                ) : (
                  custLookupList.map((c) => (
                    <tr
                      key={c.customer_code}
                      onClick={() => {
                        setNewCustomerCode(c.customer_code)
                        setNewCustomerName(c.customer_name)
                        setNewCustomerAddress(c.address || "")
                        handleDriverKeyCustomerLookup(c.customer_code)
                        setOpenCustLookup(false)
                      }}
                      className="border-b hover:bg-blue-50/70 dark:hover:bg-blue-950/40 cursor-pointer h-7"
                    >
                      <td className="px-2 font-mono font-semibold text-blue-700">{c.customer_code}</td>
                      <td className="px-2 truncate max-w-xs">{c.customer_name}</td>
                      <td className="px-2 text-center">
                        <Button size="sm" variant="ghost" className="h-5 px-2 text-[10px] text-blue-600">
                          เลือก
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <DialogFooter className="px-4 py-2 border-t bg-slate-50 dark:bg-slate-900">
            <Button size="sm" variant="outline" onClick={() => setOpenCustLookup(false)} className="h-7 text-xs">
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Modal 4: F4 Bank Lookup (SFLBNK) ─────────────────────────────────── */}
      <Dialog open={openBankLookup} onOpenChange={setOpenBankLookup}>
        <DialogContent className="max-w-md max-h-[85vh] flex flex-col p-0">
          <DialogHeader className="px-4 py-3 border-b bg-slate-50 dark:bg-slate-900">
            <DialogTitle className="text-xs font-semibold flex items-center gap-2">
              <span className="font-mono bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded text-[10px]">SFLBNK</span>
              เลือกรหัสธนาคาร (Bank Code Prompt - F4)
            </DialogTitle>
          </DialogHeader>

          <div className="p-3 border-b bg-white dark:bg-slate-900">
            <Input
              value={bankLookupSearch}
              onChange={(e) => setBankLookupSearch(e.target.value)}
              placeholder="ค้นหารหัส หรือชื่อธนาคาร/สาขา..."
              className="h-7 text-xs font-mono"
            />
          </div>

          <div className="flex-1 overflow-y-auto max-h-72 p-1">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0 text-[11px] text-muted-foreground">
                <tr className="border-b h-7">
                  <th className="px-2 w-20">รหัส</th>
                  <th className="px-2">ชื่อธนาคาร / บัญชี</th>
                  <th className="w-16 px-2 text-center">เลือก</th>
                </tr>
              </thead>
              <tbody>
                {filteredBankLookupList.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-muted-foreground">
                      ไม่พบรหัสธนาคาร
                    </td>
                  </tr>
                ) : (
                  filteredBankLookupList.map((b) => (
                    <tr
                      key={b.bank_code}
                      onClick={() => {
                        setNewBankCode(b.bank_code)
                        setNewBankName(b.bank_name)
                        setOpenBankLookup(false)
                      }}
                      className="border-b hover:bg-blue-50/70 dark:hover:bg-blue-950/40 cursor-pointer h-7"
                    >
                      <td className="px-2 font-mono font-semibold text-blue-700">{b.bank_code}</td>
                      <td className="px-2 truncate max-w-xs">{b.bank_name}</td>
                      <td className="px-2 text-center">
                        <Button size="sm" variant="ghost" className="h-5 px-2 text-[10px] text-blue-600">
                          เลือก
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <DialogFooter className="px-4 py-2 border-t bg-slate-50 dark:bg-slate-900">
            <Button size="sm" variant="outline" onClick={() => setOpenBankLookup(false)} className="h-7 text-xs">
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
