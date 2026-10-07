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
  Eye,
  Check,
  Receipt,
  FileText,
  CreditCard,
  Building2,
  Calendar,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Coins,
  ShieldCheck,
} from "lucide-react"
import { formatCurrency, cn, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { printElement } from "@/lib/print-utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

// AGENTS.md Rule: PAGE_SIZE = 10 according to AS/400 screen standard
const PAGE_SIZE = 10

// Dynamic current AS/400 date helper (DD/MM/YY)
const getTodayAS400Date = () => {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

interface AdvanceRow {
  company_code: string
  branch_code: string
  advance_no: string
  doc_code: string
  doc_name: string
  seq_no: number
  customer_code: string
  customer_name: string
  customer_address: string
  receipt_date: string
  receipt_date_raw: number | null
  amount: number
  balance: number
  pay_in_type: string
  pay_in_type_name: string
  bank_code: string
  cheque_no: string
  cheque_date: string
  department: string
  process_flag: string
  status: string
  raw_status: string
  is_settled: boolean
}

interface InvoiceRow {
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

interface CustomerLookup {
  customer_code: string
  customer_name: string
  address: string
  credit_days: number
}

interface AllocationRecord {
  seq: number
  invoice_doc_code: string
  invoice_no: string
  invoice_date: string
  applied_date: string
  applied_amount: number
  apply_doc_code: string
  bank_code: string
  cheque_no: string
}

interface AdvanceDetail {
  company_code: string
  branch_code: string
  advance_no: string
  doc_code: string
  customer_code: string
  customer_name: string
  customer_address: string
  receipt_date: string
  amount: number
  balance: number
  department: string
  bank_code: string
  cheque_no: string
  allocations: AllocationRecord[]
}

const COMMON_REMARKS = [
  "ตัดยอดเงินรับล่วงหน้าตามใบกำกับ",
  "ตัดรับชำระเงินมัดจำค่าสินค้า",
  "ตัดยอดใบลดหนี้ค่าบริการ",
  "ตัดยอดเงินล่วงหน้าส่วนลดการค้า",
]

export default function ARM230CPage() {
  const router = useRouter()
  const searchInputRef = useRef<HTMLInputElement>(null)

  // ─── Filter State ──────────────────────────────────────────────────────────
  const [searchTerm, setSearchTerm] = useState("")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [selectedDocCode, setSelectedDocCode] = useState("ALL")
  const [selectedStatus, setSelectedStatus] = useState("all") // all, unpaid, settled
  const [customerFilter, setCustomerFilter] = useState("")
  const [customerFilterName, setCustomerFilterName] = useState("")

  // ─── Data State ────────────────────────────────────────────────────────────
  const [advances, setAdvances] = useState<AdvanceRow[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [totalBalance, setTotalBalance] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState(0)

  // ─── Modals ────────────────────────────────────────────────────────────────
  const [openWizardModal, setOpenWizardModal] = useState(false)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1)
  const [openVoucherModal, setOpenVoucherModal] = useState(false)
  const [selectedAdvanceForVoucher, setSelectedAdvanceForVoucher] = useState<AdvanceDetail | null>(null)
  const [loadingVoucher, setLoadingVoucher] = useState(false)

  // ─── F4 Customer Lookup Modal ──────────────────────────────────────────────
  const [openCustLookup, setOpenCustLookup] = useState(false)
  const [custLookupTarget, setCustLookupTarget] = useState<"filter" | "wizard">("wizard")
  const [custLookupSearch, setCustLookupSearch] = useState("")
  const [custLookupList, setCustLookupList] = useState<CustomerLookup[]>([])
  const [loadingCustLookup, setLoadingCustLookup] = useState(false)

  // ─── Wizard Form State (AS/400 SCRN00, SCRR01, SCRN01 - SCRN06) ────────────
  // Step 1: Conditions & Customer
  const [productType, setProductType] = useState<"Y" | "N">("Y") // Y = Car (รถยนต์), N = Non-Car (สินค้าอื่น)
  const [receiptType, setReceiptType] = useState<"Y" | "N">("N") // Y = Cash (112), N = Credit (115)
  const [wizardCompany] = useState("99")
  const [wizardBranch] = useState("00")
  const [wizardCustomerCode, setWizardCustomerCode] = useState("")
  const [wizardCustomerName, setWizardCustomerName] = useState("")
  const [wizardCustomerAddress, setWizardCustomerAddress] = useState("")

  // Step 2: Available Advances (Subfile 1)
  const [customerAdvances, setCustomerAdvances] = useState<AdvanceRow[]>([])
  const [loadingCustAdvances, setLoadingCustAdvances] = useState(false)
  const [selectedAdvanceRow, setSelectedAdvanceRow] = useState<AdvanceRow | null>(null)

  // Step 3: Available Invoices (Subfile 2) & Settlement
  const [customerInvoices, setCustomerInvoices] = useState<InvoiceRow[]>([])
  const [loadingCustInvoices, setLoadingCustInvoices] = useState(false)
  const [selectedInvoiceRow, setSelectedInvoiceRow] = useState<InvoiceRow | null>(null)
  const [applyAmount, setApplyAmount] = useState<number>(0)
  const [applyNotes, setApplyNotes] = useState("")
  const [submittingApply, setSubmittingApply] = useState(false)

  // ─── 1. Fetch Advances Master List ─────────────────────────────────────────
  const fetchAdvances = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (searchTerm.trim()) params.append("search", searchTerm.trim())
      if (fromDate) params.append("from_date", fromDate)
      if (toDate) params.append("to_date", toDate)
      if (selectedDocCode !== "ALL") params.append("doc_code", selectedDocCode)
      if (selectedStatus !== "all") params.append("status", selectedStatus)
      if (customerFilter.trim()) params.append("customer_code", customerFilter.trim())
      params.append("company_code", "99")
      params.append("limit", "500")

      const res = await fetch(`/api/v1/receipts/advances?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        const items: AdvanceRow[] = data.items || []
        setAdvances(items)
        setTotalCount(data.total || items.length)
        setTotalAmount(data.total_amount || 0)
        setTotalBalance(data.total_balance || 0)
      } else {
        setAdvances([])
        setTotalCount(0)
        setTotalAmount(0)
        setTotalBalance(0)
      }
    } catch (e) {
      console.error("Error fetching advances:", e)
      setAdvances([])
    } finally {
      setLoading(false)
    }
  }, [searchTerm, fromDate, toDate, selectedDocCode, selectedStatus, customerFilter])

  useEffect(() => {
    fetchAdvances()
  }, [fetchAdvances])

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(advances.length / PAGE_SIZE))
  const paginatedAdvances = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return advances.slice(start, start + PAGE_SIZE)
  }, [advances, currentPage])

  // Initial cursor highlight
  useEffect(() => {
    if (paginatedAdvances.length > 0) {
      setSelectedRowIndex(0)
    }
  }, [currentPage, paginatedAdvances.length])

  // ─── 2. Fetch Customer Lookup (F4 Prompt) ──────────────────────────────────
  const handleOpenCustLookup = (target: "filter" | "wizard") => {
    setCustLookupTarget(target)
    setCustLookupSearch("")
    setOpenCustLookup(true)
    fetchCustomers("")
  }

  const fetchCustomers = async (searchQuery: string) => {
    setLoadingCustLookup(true)
    try {
      const q = searchQuery.trim()
      const res = await fetch(`/api/v1/receipts/customers/lookup?search=${encodeURIComponent(q)}&limit=50`)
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

  const handleSelectCustomer = (c: CustomerLookup) => {
    if (custLookupTarget === "filter") {
      setCustomerFilter(c.customer_code)
      setCustomerFilterName(c.customer_name)
    } else {
      setWizardCustomerCode(c.customer_code)
      setWizardCustomerName(c.customer_name)
      setWizardCustomerAddress(c.address || "")
    }
    setOpenCustLookup(false)
  }

  // ─── 3. Step Wizard Transitions ────────────────────────────────────────────
  const handleOpenWizard = () => {
    setWizardStep(1)
    setWizardCustomerCode(customerFilter || "")
    setWizardCustomerName(customerFilterName || "")
    setWizardCustomerAddress("")
    setSelectedAdvanceRow(null)
    setSelectedInvoiceRow(null)
    setApplyAmount(0)
    setApplyNotes("")
    setOpenWizardModal(true)
  }

  // Transition Step 1 -> Step 2: Fetch Customer's open Advances (Subfile 1)
  const handleGoToStep2 = async () => {
    if (!wizardCustomerCode.trim()) {
      alert("กรุณาระบุหรือเลือก รหัสลูกค้า (F4) ก่อนดำเนินการต่อ")
      return
    }
    setLoadingCustAdvances(true)
    setWizardStep(2)
    try {
      const res = await fetch(`/api/v1/receipts/advances?customer_code=${encodeURIComponent(wizardCustomerCode.trim())}&status=unpaid&limit=100`)
      if (res.ok) {
        const data = await res.json()
        const items = data.items || []
        setCustomerAdvances(items)
        if (items.length > 0) {
          setSelectedAdvanceRow(items[0])
        } else {
          setSelectedAdvanceRow(null)
        }
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingCustAdvances(false)
    }
  }

  // Transition Step 2 -> Step 3: Fetch Customer's open Invoices (Subfile 2)
  const handleGoToStep3 = async () => {
    if (!selectedAdvanceRow) {
      alert("กรุณาเลือกรายการ เงินรับล่วงหน้า / ใบลดหนี้ ที่ต้องการนำมาตัดยอด")
      return
    }
    setLoadingCustInvoices(true)
    setWizardStep(3)
    try {
      // Determine target document code based on Receipt Type (Y -> 112, N -> 115)
      const targetDoc = receiptType === "Y" ? "112" : "115"
      const res = await fetch(`/api/v1/receipts/invoices?customer_code=${encodeURIComponent(wizardCustomerCode.trim())}&unpaid_only=true&limit=100`)
      if (res.ok) {
        const data = await res.json()
        const items: InvoiceRow[] = data.items || []
        // Sort matching receipt type invoices first, but display all unpaid invoices
        const sorted = [...items].sort((a, b) => {
          if (a.doc_code === targetDoc && b.doc_code !== targetDoc) return -1
          if (a.doc_code !== targetDoc && b.doc_code === targetDoc) return 1
          return 0
        })
        setCustomerInvoices(sorted)
        if (sorted.length > 0) {
          setSelectedInvoiceRow(sorted[0])
          // Default amount is the minimum between advance balance and invoice balance
          const defAmt = Math.min(selectedAdvanceRow.balance, sorted[0].balance_amount)
          setApplyAmount(defAmt)
        } else {
          setSelectedInvoiceRow(null)
          setApplyAmount(0)
        }
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingCustInvoices(false)
    }
  }

  // When changing invoice selection in Step 3
  const handleSelectInvoiceRow = (inv: InvoiceRow) => {
    setSelectedInvoiceRow(inv)
    if (selectedAdvanceRow) {
      const defAmt = Math.min(selectedAdvanceRow.balance, inv.balance_amount)
      setApplyAmount(defAmt)
    }
  }

  // ─── 4. Settlement Execution (AS/400 Action Keys) ───────────────────────────
  const handleExecuteSettlement = async (actionType: "NORMAL" | "F1_CLEAR_BAL" | "F2_CN_CV" | "F3_CN_DISC" | "F4_RETAIN") => {
    if (!selectedAdvanceRow || !selectedInvoiceRow) {
      alert("กรุณาเลือกทั้ง เงินรับล่วงหน้า และ ใบกำกับภาษี ให้ครบถ้วน")
      return
    }
    if (applyAmount <= 0) {
      alert("กรุณาระบุจำนวนเงินที่ต้องการตัดยอดให้มากกว่า 0.00 บาท")
      return
    }
    if (applyAmount > selectedAdvanceRow.balance) {
      alert(`จำนวนเงินที่ตัด (${formatCurrency(applyAmount)}) เกินยอดเงินล่วงหน้าคงเหลือ (${formatCurrency(selectedAdvanceRow.balance)})`)
      return
    }

    setSubmittingApply(true)
    try {
      const res = await fetch("/api/v1/receipts/advances/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: wizardCompany,
          branch_code: wizardBranch,
          customer_code: wizardCustomerCode.trim(),
          advance_no: selectedAdvanceRow.advance_no,
          advance_doc_code: selectedAdvanceRow.doc_code,
          advance_seq: selectedAdvanceRow.seq_no,
          invoice_no: selectedInvoiceRow.invoice_no,
          invoice_doc_code: selectedInvoiceRow.doc_code,
          invoice_seq: 0,
          amount_to_apply: applyAmount,
          action_type: actionType,
          department: selectedInvoiceRow.department || "01",
          bank_code: selectedAdvanceRow.bank_code,
          cheque_no: selectedAdvanceRow.cheque_no,
          notes: applyNotes.trim() || undefined,
        }),
      })

      if (res.ok) {
        const data = await res.json()
        alert(data.message || "บันทึกตัดยอดสำเร็จ")
        setOpenWizardModal(false)
        fetchAdvances()
        // Automatically open voucher modal for the settled advance
        handleOpenVoucherModal(selectedAdvanceRow.advance_no, selectedAdvanceRow.doc_code)
      } else {
        const err = await res.json()
        alert(err.detail || "เกิดข้อผิดพลาดในการตัดยอด")
      }
    } catch (e) {
      console.error(e)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSubmittingApply(false)
    }
  }

  // ─── 5. Voucher Print / Detail Modal ───────────────────────────────────────
  const handleOpenVoucherModal = async (advanceNo: string, docCode?: string) => {
    setLoadingVoucher(true)
    setOpenVoucherModal(true)
    try {
      const params = new URLSearchParams()
      if (docCode) params.append("doc_code", docCode)
      params.append("company_code", "99")

      const res = await fetch(`/api/v1/receipts/advances/${encodeURIComponent(advanceNo)}?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setSelectedAdvanceForVoucher(data)
      } else {
        alert("ไม่สามารถดึงข้อมูลใบสำคัญได้")
        setOpenVoucherModal(false)
      }
    } catch (e) {
      console.error(e)
      setOpenVoucherModal(false)
    } finally {
      setLoadingVoucher(false)
    }
  }

  // Export to Excel (F9)
  const handleExportExcel = () => {
    if (advances.length === 0) return
    exportReportToExcel({
      reportCode: "ARM230C",
      reportTitle: "รายงานเงินรับล่วงหน้าและใบลดหนี้ (Advance Receipts & Credit Notes Settlement)",
      params: {
        หมวดเอกสาร: selectedDocCode,
        สถานะ: selectedStatus === "all" ? "ทั้งหมด" : selectedStatus === "unpaid" ? "คงค้างนำไปหัก" : "ตัดยอดครบแล้ว",
        ช่วงวันที่: fromDate && toDate ? `${fromDate} - ${toDate}` : "ทั้งหมด",
      },
      headers: [
        "เลขที่เอกสาร",
        "รหัสเอกสาร",
        "ประเภทเอกสาร",
        "วันที่รับ",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "วิธีชำระ",
        "ธนาคาร/เช็ค",
        "แผนก",
        "จำนวนเงินเดิม (บาท)",
        "ยอดคงเหลือ (บาท)",
        "สถานะ",
      ],
      rows: advances.map((r) => [
        r.advance_no,
        r.doc_code,
        r.doc_name,
        r.receipt_date,
        r.customer_code,
        r.customer_name,
        r.pay_in_type_name,
        r.bank_code || r.cheque_no ? `${r.bank_code} ${r.cheque_no}`.trim() : "-",
        r.department,
        r.amount,
        r.balance,
        r.status,
      ]),
      summary: {
        "จำนวนรายการ": advances.length,
        "ยอดเงินเดิมรวม": totalAmount,
        "ยอดคงเหลือรวม": totalBalance,
      },
    })
  }

  // ─── Keyboard Navigation (AS/400 Standard) ──────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Avoid hotkeys when typing inside inputs
      const targetTag = (e.target as HTMLElement)?.tagName?.toLowerCase()
      const isInput = targetTag === "input" || targetTag === "textarea" || targetTag === "select"

      if (e.key === "F3") {
        e.preventDefault()
        if (openWizardModal) {
          setOpenWizardModal(false)
        } else if (openVoucherModal) {
          setOpenVoucherModal(false)
        } else if (openCustLookup) {
          setOpenCustLookup(false)
        } else {
          router.push("/receipts")
        }
      } else if (e.key === "F4" && !isInput) {
        e.preventDefault()
        handleOpenCustLookup("filter")
      } else if (e.key === "F5" && !isInput) {
        e.preventDefault()
        fetchAdvances()
      } else if (e.key === "F6" && !isInput) {
        e.preventDefault()
        handleOpenWizard()
      } else if (e.key === "F8" && !isInput) {
        e.preventDefault()
        if (paginatedAdvances[selectedRowIndex]) {
          handleOpenVoucherModal(paginatedAdvances[selectedRowIndex].advance_no, paginatedAdvances[selectedRowIndex].doc_code)
        }
      } else if (e.key === "F9" && !isInput) {
        e.preventDefault()
        handleExportExcel()
      } else if (e.key === "ArrowDown" && !isInput) {
        e.preventDefault()
        setSelectedRowIndex((prev) => Math.min(prev + 1, paginatedAdvances.length - 1))
      } else if (e.key === "ArrowUp" && !isInput) {
        e.preventDefault()
        setSelectedRowIndex((prev) => Math.max(prev - 1, 0))
      } else if (e.key === "Enter" && !isInput) {
        if (!openWizardModal && !openVoucherModal && !openCustLookup && paginatedAdvances[selectedRowIndex]) {
          e.preventDefault()
          handleOpenVoucherModal(paginatedAdvances[selectedRowIndex].advance_no, paginatedAdvances[selectedRowIndex].doc_code)
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [openWizardModal, openVoucherModal, openCustLookup, paginatedAdvances, selectedRowIndex, router, fetchAdvances])

  const selectedCurrentRow = paginatedAdvances[selectedRowIndex]

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 pb-12">
      {/* ─── Header Bar (AS/400 Title Standard) ──────────────────────────────── */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="font-mono bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 font-bold px-2 py-0.5 rounded text-xs">
              ARM230C
            </span>
            <div>
              <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                บันทึกรับเงิน โดยใบรับเงิน/เครดิตโน้ต ล่วงหน้า
              </h1>
              <p className="text-[11px] text-muted-foreground font-mono">
                ISZLIB/CUSSRC/ARM230 • Online Adv.Receipt & Adv.Credit Note for Invoice
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={fetchAdvances}
              className="h-7 text-xs gap-1"
              title="รีเฟรชข้อมูล (F5)"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              รีเฟรช (F5)
            </Button>

            <Button
              size="sm"
              onClick={handleOpenWizard}
              className="h-7 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
              title="บันทึกตัดยอดเงินรับล่วงหน้าใหม่ (F6)"
            >
              <Receipt className="w-3.5 h-3.5" />
              ตัดยอดเงินรับล่วงหน้า (F6)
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
      </header>

      {/* ─── 2-Row Filter Bar (AS/400 Standard) ──────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 text-xs space-y-2">
        {/* Row 1: Company, Branch, Date Range, Doc Code Filter */}
        <div className="grid grid-cols-1 md:grid-cols-4 lg:grid-cols-5 gap-2.5 items-end">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              บริษัท (Company)
            </label>
            <Input
              value="99 — บ.ระยองอีซูซุเซลส์ จก."
              disabled
              className="h-7 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-900 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              สาขา (Branch)
            </label>
            <Input
              value="00 — สำนักงานใหญ่"
              disabled
              className="h-7 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-900 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              ตั้งแต่วันที่ (From Date)
            </label>
            <AS400DatePicker
              value={fromDate}
              onChange={setFromDate}
              className="h-7 text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              ถึงวันที่ (To Date)
            </label>
            <AS400DatePicker
              value={toDate}
              onChange={setToDate}
              className="h-7 text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              หมวดเอกสาร (Doc Code)
            </label>
            <select
              value={selectedDocCode}
              onChange={(e) => setSelectedDocCode(e.target.value)}
              className="h-7 w-full px-2 text-xs rounded border border-input bg-background font-sans"
            >
              <option value="ALL">ทั้งหมด (15x, 171, 175, 102)</option>
              <option value="175">175 — เอกสารรับเช็คล่วงหน้า</option>
              <option value="171">171 — ใบรับเงินล่วงหน้า/มัดจำ</option>
              <option value="151">151 — ใบลดหนี้-ปรับราคาขาย</option>
              <option value="152">152 — ใบลดหนี้-ลูกหนี้การค้า</option>
              <option value="102">102 — คำขอซื้อ/มัดจำรถยนต์</option>
              <option value="120">120 — เอกสารรับเงินป้ายแดง</option>
            </select>
          </div>
        </div>

        {/* Row 2: Customer Filter with F4, Status, Search */}
        <div className="grid grid-cols-1 md:grid-cols-4 lg:grid-cols-5 gap-2.5 items-end pt-1">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                รหัสลูกค้า (Customer)
              </label>
              <button
                type="button"
                onClick={() => handleOpenCustLookup("filter")}
                className="text-[10px] text-blue-600 hover:underline flex items-center gap-0.5"
              >
                <Search className="w-2.5 h-2.5" /> ค้นหา (F4)
              </button>
            </div>
            <Input
              value={customerFilter}
              onChange={(e) => {
                setCustomerFilter(e.target.value)
                setCustomerFilterName("")
              }}
              maxLength={7}
              placeholder=""
              className="h-7 text-xs font-mono uppercase"
            />
          </div>

          <div className="space-y-1 md:col-span-2">
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              ชื่อลูกค้า
            </label>
            <Input
              value={customerFilterName || (customerFilter ? `กรองรหัส: ${customerFilter}` : "")}
              disabled
              placeholder=""
              className="h-7 text-xs bg-slate-50 dark:bg-slate-900 border-slate-200"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              สถานะเอกสาร (Status)
            </label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="h-7 w-full px-2 text-xs rounded border border-input bg-background font-sans"
            >
              <option value="all">ทั้งหมด (All Records)</option>
              <option value="unpaid">คงค้างนำไปหัก (Remaining &gt; 0)</option>
              <option value="settled">ตัดยอดครบแล้ว (Settled)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              ค้นหาทั่วไป (Search)
            </label>
            <div className="relative">
              <Input
                ref={searchInputRef}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder=""
                className="h-7 text-xs pr-7"
              />
              <Search className="w-3.5 h-3.5 absolute right-2 top-1.5 text-muted-foreground pointer-events-none" />
            </div>
          </div>
        </div>
      </div>

      {/* ─── Helper Action Hint Banner ───────────────────────────────────────── */}
      <div className="bg-emerald-50/80 dark:bg-emerald-950/40 border-b border-emerald-100 dark:border-emerald-900/50 px-4 py-1.5 flex items-center justify-between text-[11px] text-emerald-900 dark:text-emerald-300">
        <div className="flex items-center gap-2">
          <span>💡 ดับเบิลคลิกแถวเพื่อดูตัวอย่าง/พิมพ์ใบสำคัญ • F1: ดูรายละเอียด • F4: ค้นหาลูกค้า • F6: ตัดยอดเงินรับล่วงหน้า • F8: พิมพ์ใบสำคัญ • ↑/↓: นำทางแถว</span>
        </div>
        <div className="font-mono text-muted-foreground text-[10px]">
          แสดง 10 รายการต่อหน้า (Subfile SFLPAG 10)
        </div>
      </div>

      {/* ─── Main Table Data Grid (Subfile 10 Rows Standard) ─────────────────── */}
      <div className="flex-1 px-4 py-2">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80 sticky top-0 z-10">
              <TableRow className="text-[11px] hover:bg-transparent">
                <TableHead className="w-10 text-center">#</TableHead>
                <TableHead className="w-24 text-center font-bold">เลขที่เอกสาร</TableHead>
                <TableHead className="w-16 text-center">รหัส</TableHead>
                <TableHead className="w-32">ประเภทเอกสาร</TableHead>
                <TableHead className="w-20 text-center">วันที่รับ</TableHead>
                <TableHead className="w-20 text-center">รหัสลูกค้า</TableHead>
                <TableHead className="min-w-[170px]">ชื่อลูกค้า</TableHead>
                <TableHead className="w-14 text-center">แผนก</TableHead>
                <TableHead className="w-20 text-center">วิธีชำระ</TableHead>
                <TableHead className="w-24 text-center">ธนาคาร/เช็ค</TableHead>
                <TableHead className="w-28 text-right font-bold">จำนวนเงินเดิม</TableHead>
                <TableHead className="w-28 text-right font-bold text-emerald-700 dark:text-emerald-400">คงเหลือ</TableHead>
                <TableHead className="w-24 text-center">สถานะ</TableHead>
                <TableHead className="w-12 text-center">พิมพ์</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={14} className="h-48 text-center text-muted-foreground text-xs">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-emerald-600" />
                      กำลังดึงข้อมูลเงินรับล่วงหน้าและใบลดหนี้จาก AS/400 (BIKAM1)...
                    </div>
                  </TableCell>
                </TableRow>
              ) : paginatedAdvances.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={14} className="h-48 text-center text-muted-foreground text-xs">
                    ไม่พบรายการเงินรับล่วงหน้าหรือใบลดหนี้ตามเงื่อนไขที่กำหนด
                  </TableCell>
                </TableRow>
              ) : (
                paginatedAdvances.map((row, idx) => {
                  const isSelected = idx === selectedRowIndex
                  return (
                    <TableRow
                      key={`${row.doc_code}-${row.advance_no}-${row.seq_no}`}
                      onClick={() => setSelectedRowIndex(idx)}
                      onDoubleClick={() => handleOpenVoucherModal(row.advance_no, row.doc_code)}
                      className={cn(
                        "text-xs cursor-pointer border-b border-slate-100 dark:border-slate-800 transition-colors h-8",
                        isSelected
                          ? "bg-emerald-50 dark:bg-emerald-950/50 font-medium border-l-4 border-l-emerald-600"
                          : "hover:bg-slate-50/80 dark:hover:bg-slate-900/60"
                      )}
                      title="ดับเบิลคลิกเพื่อดูตัวอย่าง/พิมพ์ใบสำคัญ (Enter)"
                    >
                      <TableCell className="text-center font-mono text-[11px] text-muted-foreground">
                        {(currentPage - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {row.advance_no}
                      </TableCell>
                      <TableCell className="text-center font-mono text-muted-foreground">
                        {row.doc_code}
                      </TableCell>
                      <TableCell className="truncate max-w-[130px] text-[11px]">
                        {row.doc_name}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px]">
                        {row.receipt_date}
                      </TableCell>
                      <TableCell className="text-center font-mono font-semibold">
                        {row.customer_code}
                      </TableCell>
                      <TableCell className="truncate max-w-[180px]">
                        {row.customer_name}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px]">
                        {row.department}
                      </TableCell>
                      <TableCell className="text-center text-[11px]">
                        {row.pay_in_type_name}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px] truncate max-w-[100px]">
                        {row.bank_code || row.cheque_no ? `${row.bank_code} ${row.cheque_no}`.trim() : "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-slate-600 dark:text-slate-300">
                        {formatCurrency(row.amount)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(row.balance)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] px-1 py-0 font-normal",
                            row.is_settled
                              ? "bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300"
                          )}
                        >
                          {row.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenVoucherModal(row.advance_no, row.doc_code)
                          }}
                          className="h-6 w-6 text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50"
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
            จำนวน: <strong className="text-slate-900 dark:text-slate-100">{advances.length}</strong> รายการ
          </span>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span className="text-slate-600 dark:text-slate-400">
            ยอดเงินเดิม:{" "}
            <strong className="text-slate-800 dark:text-slate-200 font-semibold text-xs">
              {formatCurrency(totalAmount)}
            </strong>
          </span>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span className="text-slate-600 dark:text-slate-400">
            คงเหลือรวม:{" "}
            <strong className="text-emerald-700 dark:text-emerald-400 font-semibold text-xs">
              {formatCurrency(totalBalance)}
            </strong>{" "}
            บาท
          </span>
          {selectedCurrentRow && (
            <>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-sans truncate max-w-xs">
                เลือก: <strong>#{selectedCurrentRow.advance_no}</strong> ({selectedCurrentRow.customer_name})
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

        {/* Right: Functional Action Keys Matching AS/400 */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (selectedCurrentRow) {
                handleOpenVoucherModal(selectedCurrentRow.advance_no, selectedCurrentRow.doc_code)
              }
            }}
            className="h-7 text-xs gap-1 border-slate-300"
          >
            <Eye className="w-3.5 h-3.5 text-blue-600" />
            <span>ดูรายละเอียด (F1)</span>
          </Button>

          <Button
            size="sm"
            onClick={handleOpenWizard}
            className="h-7 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>ตัดยอดเงินรับล่วงหน้า (F6)</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (selectedCurrentRow) {
                handleOpenVoucherModal(selectedCurrentRow.advance_no, selectedCurrentRow.doc_code)
              }
            }}
            className="h-7 text-xs gap-1 text-slate-700 dark:text-slate-200 border-slate-300"
          >
            <Printer className="w-3.5 h-3.5 text-emerald-600" />
            <span>พิมพ์ใบสำคัญ (F8)</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => router.push("/receipts")}
            className="h-7 text-xs gap-1 text-slate-700 dark:text-slate-200 border-slate-300"
          >
            <LogOut className="w-3.5 h-3.5 text-red-500" />
            <span>ออก (F3)</span>
          </Button>
        </div>
      </footer>

      {/* ─── 3-Step Settlement Wizard Modal (AS/400 ARM230 Standard) ────────── */}
      <Dialog open={openWizardModal} onOpenChange={setOpenWizardModal}>
        <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-0">
          <DialogHeader className="px-5 py-3 border-b bg-slate-50 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-mono bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-xs font-bold">
                  ARM230
                </span>
                <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  บันทึกรับเงิน โดยใบรับเงิน/เครดิตโน้ต ล่วงหน้า — ขั้นตอนที่ {wizardStep} จาก 3
                </DialogTitle>
              </div>

              {/* Step indicator badges */}
              <div className="flex items-center gap-1.5 font-mono text-[11px]">
                <Badge
                  variant={wizardStep === 1 ? "default" : "outline"}
                  className={cn("text-[10px] px-2 py-0.5", wizardStep === 1 && "bg-emerald-600 text-white")}
                >
                  1. เลือกลูกค้า (SCRR01/01)
                </Badge>
                <ArrowRight className="w-3 h-3 text-muted-foreground" />
                <Badge
                  variant={wizardStep === 2 ? "default" : "outline"}
                  className={cn("text-[10px] px-2 py-0.5", wizardStep === 2 && "bg-emerald-600 text-white")}
                >
                  2. เลือกเงินล่วงหน้า (SCRDA1)
                </Badge>
                <ArrowRight className="w-3 h-3 text-muted-foreground" />
                <Badge
                  variant={wizardStep === 3 ? "default" : "outline"}
                  className={cn("text-[10px] px-2 py-0.5", wizardStep === 3 && "bg-emerald-600 text-white")}
                >
                  3. ตัดยอดใบกำกับ (SCRDA2/06)
                </Badge>
              </div>
            </div>
          </DialogHeader>

          {/* Wizard Body by Step */}
          <div className="flex-1 overflow-y-auto p-5 text-xs">
            {/* ─── STEP 1: Conditions & Customer (SCRR01, SCRN00, SCRN01) ─── */}
            {wizardStep === 1 && (
              <div className="space-y-4">
                <div className="bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 p-3 rounded-md text-[11px] text-emerald-900 dark:text-emerald-300">
                  <strong>คำแนะนำ AS/400 (SCRR01 / SCRN00 / SCRN01):</strong> กำหนดประเภทสินค้าที่ต้องการประมวลผล (รถยนต์ หรือ สินค้าอื่น), ชนิดการรับชำระ (เงินสด หรือ เงินเชื่อ), และเลือกรหัสลูกค้าที่ต้องการนำเงินรับล่วงหน้ามาตัดยอด
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Product To Process (ACCFA) */}
                  <div className="space-y-1.5 border border-slate-200 dark:border-slate-800 p-3 rounded bg-white dark:bg-slate-900">
                    <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      ประเภทสินค้า (Product To Process Car - ACCFA)
                    </label>
                    <div className="flex items-center gap-3 pt-1">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="productType"
                          value="Y"
                          checked={productType === "Y"}
                          onChange={() => setProductType("Y")}
                          className="text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="font-semibold text-slate-800 dark:text-slate-200">Y — รถยนต์ (Car)</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="productType"
                          value="N"
                          checked={productType === "N"}
                          onChange={() => setProductType("N")}
                          className="text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="text-slate-700 dark:text-slate-300">N — สินค้าอื่น/ทั่วไป (Non-Car)</span>
                      </label>
                    </div>
                  </div>

                  {/* Receipt Type (RCTTP) */}
                  <div className="space-y-1.5 border border-slate-200 dark:border-slate-800 p-3 rounded bg-white dark:bg-slate-900">
                    <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      ชนิดการรับชำระ (Receipt Type - RCTTP)
                    </label>
                    <div className="flex items-center gap-3 pt-1">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="receiptType"
                          value="N"
                          checked={receiptType === "N"}
                          onChange={() => setReceiptType("N")}
                          className="text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="font-semibold text-slate-800 dark:text-slate-200">N — เงินเชื่อ (Credit: Doc 115)</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="receiptType"
                          value="Y"
                          checked={receiptType === "Y"}
                          onChange={() => setReceiptType("Y")}
                          className="text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="text-slate-700 dark:text-slate-300">Y — เงินสด (Cash: Doc 112)</span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* Company & Branch */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      บริษัท (Company Code)
                    </label>
                    <Input
                      value="99 — บ.ระยองอีซูซุเซลส์ จก."
                      disabled
                      className="h-8 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-900 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      สาขา (Branch Code)
                    </label>
                    <Input
                      value="00 — สำนักงานใหญ่"
                      disabled
                      className="h-8 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-900 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                </div>

                {/* Customer Code & Name (SCRN01) */}
                <div className="p-3.5 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 space-y-3">
                  <div className="flex items-center justify-between border-b pb-2">
                    <label className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-emerald-600" />
                      ข้อมูลลูกค้า (Customer Information - SCRN01)
                    </label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenCustLookup("wizard")}
                      className="h-7 text-xs text-blue-600 border-blue-200 gap-1 hover:bg-blue-50"
                    >
                      <Search className="w-3.5 h-3.5" />
                      ค้นหารหัสลูกค้า (F4)
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        รหัสลูกค้า (7 หลัก) <span className="text-red-500">*</span>
                      </label>
                      <Input
                        value={wizardCustomerCode}
                        onChange={(e) => setWizardCustomerCode(e.target.value.trim())}
                        maxLength={7}
                        placeholder=""
                        className="h-8 text-xs font-mono font-bold uppercase"
                      />
                    </div>

                    <div className="space-y-1 md:col-span-2">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        ชื่อลูกค้า (Customer Name)
                      </label>
                      <Input
                        value={wizardCustomerName}
                        onChange={(e) => setWizardCustomerName(e.target.value)}
                        placeholder=""
                        className="h-8 text-xs font-semibold"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] text-muted-foreground">
                      ที่อยู่ลูกค้า (Customer Address)
                    </label>
                    <Input
                      value={wizardCustomerAddress}
                      onChange={(e) => setWizardCustomerAddress(e.target.value)}
                      placeholder=""
                      className="h-8 text-xs text-muted-foreground"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ─── STEP 2: Select Advance (SCRDA1, SCRN03, SCRN04 - Subfile 1) ─ */}
            {wizardStep === 2 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between bg-slate-100 dark:bg-slate-800 p-2.5 rounded">
                  <div className="space-y-0.5">
                    <div className="text-xs">
                      ลูกค้า: <strong className="font-semibold text-slate-900 dark:text-slate-100">{wizardCustomerName || wizardCustomerCode}</strong> ({wizardCustomerCode})
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      เลือกรายการ เงินรับล่วงหน้า / มัดจำ / ใบลดหนี้ ที่ต้องการนำไปตัดยอด (Subfile SCRDA1)
                    </div>
                  </div>
                  <Badge variant="outline" className="font-mono text-emerald-700 border-emerald-300">
                    พบ {customerAdvances.length} รายการ
                  </Badge>
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden max-h-72 overflow-y-auto">
                  <Table>
                    <TableHeader className="bg-slate-50 dark:bg-slate-900 text-[11px] sticky top-0 z-10">
                      <TableRow>
                        <TableHead className="w-12 text-center">เลือก</TableHead>
                        <TableHead className="w-24 text-center font-bold">เลขที่เอกสาร</TableHead>
                        <TableHead className="w-16 text-center">รหัส</TableHead>
                        <TableHead className="min-w-[140px]">ประเภทเอกสาร</TableHead>
                        <TableHead className="w-20 text-center">วันที่รับ</TableHead>
                        <TableHead className="w-16 text-center">วิธีชำระ</TableHead>
                        <TableHead className="w-24 text-center">เช็ค/ธนาคาร</TableHead>
                        <TableHead className="w-28 text-right font-bold">จำนวนเงินเดิม</TableHead>
                        <TableHead className="w-28 text-right font-bold text-emerald-700 dark:text-emerald-400">ยอดคงเหลือ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {loadingCustAdvances ? (
                        <TableRow>
                          <TableCell colSpan={9} className="py-8 text-center text-muted-foreground text-xs">
                            กำลังค้นหารายการเงินรับล่วงหน้า...
                          </TableCell>
                        </TableRow>
                      ) : customerAdvances.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={9} className="py-8 text-center text-red-600 text-xs font-semibold">
                            ไม่พบรายการเงินรับล่วงหน้าหรือใบลดหนี้ที่มียอดคงเหลือสำหรับลูกค้ารายนี้
                          </TableCell>
                        </TableRow>
                      ) : (
                        customerAdvances.map((adv) => {
                          const isSelected = selectedAdvanceRow?.advance_no === adv.advance_no && selectedAdvanceRow?.doc_code === adv.doc_code
                          return (
                            <TableRow
                              key={`${adv.doc_code}-${adv.advance_no}-${adv.seq_no}`}
                              onClick={() => setSelectedAdvanceRow(adv)}
                              className={cn(
                                "cursor-pointer text-xs h-8 border-b transition-colors",
                                isSelected
                                  ? "bg-emerald-50 dark:bg-emerald-950/60 font-semibold border-l-4 border-l-emerald-600"
                                  : "hover:bg-slate-50 dark:hover:bg-slate-900"
                              )}
                            >
                              <TableCell className="text-center">
                                <input
                                  type="radio"
                                  checked={isSelected}
                                  onChange={() => setSelectedAdvanceRow(adv)}
                                  className="text-emerald-600 focus:ring-emerald-500"
                                />
                              </TableCell>
                              <TableCell className="text-center font-mono font-bold text-emerald-700 dark:text-emerald-400">
                                {adv.advance_no}
                              </TableCell>
                              <TableCell className="text-center font-mono text-muted-foreground">
                                {adv.doc_code}
                              </TableCell>
                              <TableCell className="truncate max-w-[140px] text-[11px]">
                                {adv.doc_name}
                              </TableCell>
                              <TableCell className="text-center font-mono text-[11px]">
                                {adv.receipt_date}
                              </TableCell>
                              <TableCell className="text-center text-[11px]">
                                {adv.pay_in_type_name}
                              </TableCell>
                              <TableCell className="text-center font-mono text-[11px] truncate max-w-[100px]">
                                {adv.bank_code || adv.cheque_no ? `${adv.bank_code} ${adv.cheque_no}`.trim() : "-"}
                              </TableCell>
                              <TableCell className="text-right font-mono text-slate-600 dark:text-slate-300">
                                {formatCurrency(adv.amount)}
                              </TableCell>
                              <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                                {formatCurrency(adv.balance)}
                              </TableCell>
                            </TableRow>
                          )
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>

                {selectedAdvanceRow && (
                  <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-3 rounded-md flex items-center justify-between text-xs">
                    <div>
                      เอกสารที่เลือก: <strong className="font-mono text-sm text-emerald-800 dark:text-emerald-300">{selectedAdvanceRow.advance_no}</strong> ({selectedAdvanceRow.doc_name})
                    </div>
                    <div className="text-right">
                      ยอดเงินคงเหลือที่นำมาตัดได้:{" "}
                      <strong className="text-sm font-mono text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(selectedAdvanceRow.balance)} บาท
                      </strong>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ─── STEP 3: Select Invoice & Settlement Confirmation ────────── */}
            {wizardStep === 3 && (
              <div className="space-y-3.5">
                {/* Header Information Card */}
                {selectedAdvanceRow && (
                  <div className="bg-slate-100 dark:bg-slate-800 p-3 rounded-md grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-muted-foreground block">เลขที่เงินรับล่วงหน้า:</span>
                      <strong className="font-mono text-emerald-700 text-sm">{selectedAdvanceRow.advance_no}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-muted-foreground block">ประเภทเอกสาร:</span>
                      <strong className="text-xs">{selectedAdvanceRow.doc_name}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-muted-foreground block">ลูกค้า:</span>
                      <strong className="truncate block text-xs">{wizardCustomerName}</strong>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-muted-foreground block">ยอดเงินล่วงหน้าคงเหลือ:</span>
                      <strong className="font-mono text-emerald-700 text-sm">{formatCurrency(selectedAdvanceRow.balance)} บาท</strong>
                    </div>
                  </div>
                )}

                {/* Subfile 2: List of unpaid Invoices (SCRDA2) */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label className="font-semibold text-slate-800 dark:text-slate-200">
                      เลือกใบกำกับภาษี / หนี้ค้างชำระที่ต้องการตัดยอด (Subfile SCRDA2)
                    </label>
                    <span className="text-muted-foreground text-[11px] font-mono">
                      พบ {customerInvoices.length} รายการ
                    </span>
                  </div>

                  <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden max-h-52 overflow-y-auto">
                    <Table>
                      <TableHeader className="bg-slate-50 dark:bg-slate-900 text-[11px] sticky top-0 z-10">
                        <TableRow>
                          <TableHead className="w-12 text-center">เลือก</TableHead>
                          <TableHead className="w-24 text-center font-bold">เลขที่ใบกำกับ</TableHead>
                          <TableHead className="w-16 text-center">รหัส</TableHead>
                          <TableHead className="w-20 text-center">วันที่เอกสาร</TableHead>
                          <TableHead className="w-16 text-center">แผนก</TableHead>
                          <TableHead className="w-28 text-right">ยอดรวม (บาท)</TableHead>
                          <TableHead className="w-28 text-right font-bold text-red-600 dark:text-red-400">ยอดค้างชำระ</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {loadingCustInvoices ? (
                          <TableRow>
                            <TableCell colSpan={7} className="py-6 text-center text-muted-foreground text-xs">
                              กำลังค้นหาใบกำกับภาษีคงค้าง...
                            </TableCell>
                          </TableRow>
                        ) : customerInvoices.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={7} className="py-6 text-center text-red-600 text-xs font-semibold">
                              ไม่พบใบกำกับภาษีที่มียอดค้างชำระสำหรับลูกค้ารายนี้
                            </TableCell>
                          </TableRow>
                        ) : (
                          customerInvoices.map((inv) => {
                            const isSelected = selectedInvoiceRow?.invoice_no === inv.invoice_no
                            return (
                              <TableRow
                                key={inv.invoice_no}
                                onClick={() => handleSelectInvoiceRow(inv)}
                                className={cn(
                                  "cursor-pointer text-xs h-7 border-b transition-colors",
                                  isSelected
                                    ? "bg-blue-50 dark:bg-blue-950/60 font-semibold border-l-4 border-l-blue-600"
                                    : "hover:bg-slate-50 dark:hover:bg-slate-900"
                                )}
                              >
                                <TableCell className="text-center">
                                  <input
                                    type="radio"
                                    checked={isSelected}
                                    onChange={() => handleSelectInvoiceRow(inv)}
                                    className="text-blue-600 focus:ring-blue-500"
                                  />
                                </TableCell>
                                <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                                  {inv.invoice_no}
                                </TableCell>
                                <TableCell className="text-center font-mono text-muted-foreground">
                                  {inv.doc_code}
                                </TableCell>
                                <TableCell className="text-center font-mono text-[11px]">
                                  {inv.invoice_date}
                                </TableCell>
                                <TableCell className="text-center font-mono text-[11px]">
                                  {inv.department}
                                </TableCell>
                                <TableCell className="text-right font-mono text-slate-600 dark:text-slate-300">
                                  {formatCurrency(inv.total_amount)}
                                </TableCell>
                                <TableCell className="text-right font-mono font-bold text-red-600 dark:text-red-400">
                                  {formatCurrency(inv.balance_amount)}
                                </TableCell>
                              </TableRow>
                            )
                          })
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                {/* Amount to Apply Input & Calculation (SCRN05, SCRN06) */}
                {selectedInvoiceRow && selectedAdvanceRow && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-2 border border-slate-200 dark:border-slate-800 p-3 rounded bg-white dark:bg-slate-900">
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          จำนวนเงินที่ต้องการตัดยอด (Amt to Pay - AMTP#) <span className="text-red-500">*</span>
                        </label>
                        <Input
                          type="number"
                          step="0.01"
                          value={applyAmount || 0}
                          onChange={(e) => setApplyAmount(parseFloat(e.target.value) || 0)}
                          onFocus={(e) => e.target.select()}
                          className="h-8 text-sm font-mono font-bold text-emerald-700 dark:text-emerald-400"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] text-muted-foreground">
                          บันทึกช่วยจำ (หมายเหตุ)
                        </label>
                        <Input
                          value={applyNotes}
                          onChange={(e) => setApplyNotes(e.target.value)}
                          maxLength={60}
                          placeholder=""
                          className="h-7 text-xs"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        <span className="text-[10px] text-muted-foreground">ข้อความด่วน:</span>
                        {COMMON_REMARKS.map((txt) => (
                          <button
                            key={txt}
                            type="button"
                            onClick={() => setApplyNotes(txt)}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                          >
                            + {txt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Balance Calculation Card (SCRN06) */}
                    <div className="border border-slate-200 dark:border-slate-800 p-3 rounded bg-slate-50 dark:bg-slate-900 space-y-1.5 font-mono text-xs">
                      <div className="font-sans font-bold text-slate-800 dark:text-slate-200 border-b pb-1 text-[11px]">
                        สรุปยอดเงินและผลการคำนวณ (SCRN06 Settlement Balances)
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground font-sans">ยอดหนี้ใบกำกับก่อนตัด (RBFBL$):</span>
                        <span>{formatCurrency(selectedInvoiceRow.balance_amount)} บาท</span>
                      </div>
                      <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-semibold">
                        <span className="font-sans">ยอดเงินที่จะตัดยอด (WPAYAT):</span>
                        <span>- {formatCurrency(applyAmount)} บาท</span>
                      </div>
                      <div className="flex justify-between border-t pt-1 font-bold text-slate-900 dark:text-slate-100">
                        <span className="font-sans">ยอดหนี้ใบกำกับคงเหลือ (RAFBL$):</span>
                        <span>{formatCurrency(Math.max(0, selectedInvoiceRow.balance_amount - applyAmount))} บาท</span>
                      </div>
                      <div className="flex justify-between border-t pt-1 text-slate-600 dark:text-slate-400">
                        <span className="font-sans">เงินรับล่วงหน้าคงเหลือ (ADVBF$):</span>
                        <span className="font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(Math.max(0, selectedAdvanceRow.balance - applyAmount))} บาท
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Wizard Footer with Navigation & AS/400 Action Keys */}
          <DialogFooter className="px-5 py-3 border-t bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-2">
            <div>
              {wizardStep > 1 ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setWizardStep((s) => (s - 1) as any)}
                  className="h-7 text-xs gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  ย้อนกลับ (F12)
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setOpenWizardModal(false)}
                  className="h-7 text-xs"
                >
                  ยกเลิก
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {wizardStep === 1 && (
                <Button
                  size="sm"
                  onClick={handleGoToStep2}
                  className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                >
                  <span>ต่อไป (Step 2: เลือกเงินล่วงหน้า)</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              )}

              {wizardStep === 2 && (
                <Button
                  size="sm"
                  onClick={handleGoToStep3}
                  disabled={!selectedAdvanceRow}
                  className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                >
                  <span>ต่อไป (Step 3: เลือกใบกำกับภาษี)</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              )}

              {wizardStep === 3 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleExecuteSettlement("F4_RETAIN")}
                    disabled={submittingApply || !selectedInvoiceRow}
                    className="h-7 text-[11px] border-slate-300"
                    title="คงเงินรับล่วงหน้าที่เหลือไว้ใช้ครั้งต่อไป (F4)"
                  >
                    คงเงินล่วงหน้าไว้ (F4)
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleExecuteSettlement("F1_CLEAR_BAL")}
                    disabled={submittingApply || !selectedInvoiceRow}
                    className="h-7 text-[11px] text-amber-700 dark:text-amber-400 border-amber-300 hover:bg-amber-50"
                    title="ตัดยอดเงินล่วงหน้าคงเหลือเป็น 0 (Doc 132 - F1)"
                  >
                    เคลียร์เศษล่วงหน้า (F1)
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleExecuteSettlement("F2_CN_CV")}
                    disabled={submittingApply || !selectedInvoiceRow}
                    className="h-7 text-[11px] text-blue-700 dark:text-blue-400 border-blue-300 hover:bg-blue-50"
                    title="ออกใบลดหนี้ C/N ปิดยอดหนี้คงเหลือ (Doc 159 - F2)"
                  >
                    ออก C/N ยอดคงเหลือ (F2)
                  </Button>

                  <Button
                    size="sm"
                    onClick={() => handleExecuteSettlement("NORMAL")}
                    disabled={submittingApply || !selectedInvoiceRow}
                    className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                  >
                    <Check className="w-3.5 h-3.5 mr-1" />
                    {submittingApply ? "กำลังบันทึก..." : "ยืนยันตัดยอด (Enter)"}
                  </Button>
                </div>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Customer Lookup Modal (F4 Prompt) ───────────────────────────────── */}
      <Dialog open={openCustLookup} onOpenChange={setOpenCustLookup}>
        <DialogContent className="max-w-md max-h-[85vh] flex flex-col p-0">
          <DialogHeader className="px-4 py-3 border-b bg-slate-50 dark:bg-slate-900">
            <DialogTitle className="text-xs font-semibold flex items-center gap-2">
              <span className="font-mono bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded text-[10px]">SFLCNO</span>
              ค้นหารหัสลูกค้า (Customer Prompt - F4)
            </DialogTitle>
          </DialogHeader>

          <div className="p-3 border-b bg-white dark:bg-slate-900">
            <Input
              value={custLookupSearch}
              onChange={(e) => {
                setCustLookupSearch(e.target.value)
                fetchCustomers(e.target.value)
              }}
              placeholder=""
              className="h-7 text-xs font-mono"
              autoFocus
            />
          </div>

          <div className="flex-1 overflow-y-auto max-h-72 p-1">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0 text-[11px] text-muted-foreground">
                <tr className="border-b h-7">
                  <th className="px-2 w-20">รหัส</th>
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
                      onClick={() => handleSelectCustomer(c)}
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

      {/* ─── Voucher Print Preview Modal (Settlement Voucher) ─────────────────── */}
      <Dialog open={openVoucherModal} onOpenChange={setOpenVoucherModal}>
        <DialogContent className="max-w-3xl max-h-[92vh] flex flex-col p-0">
          <DialogHeader className="px-4 py-2.5 border-b bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <Printer className="w-4 h-4 text-emerald-600" />
              <DialogTitle className="text-xs font-semibold">
                ใบสำคัญการตัดยอดเงินรับล่วงหน้า / ใบลดหนี้ (Settlement Voucher - ARM230)
              </DialogTitle>
            </div>
            <Button
              size="sm"
              onClick={() => printElement("arm230c-voucher-area")}
              className="h-7 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Printer className="w-3.5 h-3.5" />
              พิมพ์เอกสาร (F8)
            </Button>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-4 bg-slate-200/50 dark:bg-slate-950/50 flex justify-center">
            {loadingVoucher ? (
              <div className="py-16 text-center text-muted-foreground text-xs">
                กำลังเตรียมข้อมูลเอกสารใบสำคัญ...
              </div>
            ) : selectedAdvanceForVoucher ? (
              <div
                id="arm230c-voucher-area"
                className="bg-white text-slate-900 p-8 shadow-md rounded border border-slate-300 w-full max-w-2xl text-xs space-y-4"
                style={{ fontFamily: "'Sarabun', 'Inter', sans-serif" }}
              >
                {/* Voucher Header */}
                <div className="text-center border-b border-slate-300 pb-3 space-y-1">
                  <h2 className="text-base font-bold tracking-tight">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                  <h3 className="text-xs font-bold text-slate-700">
                    ใบสำคัญการตัดยอดเงินรับล่วงหน้า / ใบลดหนี้ (SETTLEMENT VOUCHER)
                  </h3>
                  <div className="text-[10px] text-slate-500 font-mono">
                    โปรแกรม: ARM230C • อ้างอิง AS/400 BIKAM1 / BIKAM2
                  </div>
                </div>

                {/* Document Information Grid */}
                <div className="grid grid-cols-2 gap-2 text-xs border border-slate-300 p-3 rounded bg-slate-50/50">
                  <div>
                    <span className="font-semibold text-slate-600">เลขที่เงินรับล่วงหน้า:</span>{" "}
                    <strong className="font-mono text-sm">{selectedAdvanceForVoucher.advance_no}</strong>
                  </div>
                  <div className="text-right">
                    <span className="font-semibold text-slate-600">วันที่ตัดยอด:</span>{" "}
                    <strong className="font-mono">{getTodayAS400Date()}</strong>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-600">รหัสลูกค้า:</span>{" "}
                    <strong className="font-mono">{selectedAdvanceForVoucher.customer_code}</strong>
                  </div>
                  <div className="text-right">
                    <span className="font-semibold text-slate-600">วันที่รับเงินเดิม:</span>{" "}
                    <strong className="font-mono">{selectedAdvanceForVoucher.receipt_date}</strong>
                  </div>
                  <div className="col-span-2">
                    <span className="font-semibold text-slate-600">ชื่อลูกค้า:</span>{" "}
                    <strong>{selectedAdvanceForVoucher.customer_name}</strong>
                  </div>
                  {selectedAdvanceForVoucher.customer_address && (
                    <div className="col-span-2 text-muted-foreground text-[11px]">
                      <span>ที่อยู่:</span> {selectedAdvanceForVoucher.customer_address}
                    </div>
                  )}
                </div>

                {/* Advance Balance Status Card */}
                <div className="grid grid-cols-3 gap-2 p-2.5 bg-emerald-50/40 border border-emerald-200 rounded text-center">
                  <div>
                    <span className="text-[10px] text-muted-foreground block">ยอดเงินล่วงหน้าเดิม</span>
                    <strong className="font-mono text-xs">{formatCurrency(selectedAdvanceForVoucher.amount)}</strong> บาท
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground block">ยอดคงเหลือในระบบ</span>
                    <strong className="font-mono text-xs text-emerald-700">{formatCurrency(selectedAdvanceForVoucher.balance)}</strong> บาท
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground block">แผนก / ธนาคาร</span>
                    <span className="font-mono text-xs">{selectedAdvanceForVoucher.department} / {selectedAdvanceForVoucher.bank_code || "-"}</span>
                  </div>
                </div>

                {/* Allocation History Table from BIKAM2 */}
                <div className="space-y-1">
                  <div className="font-bold text-slate-800 text-[11px]">
                    รายการใบกำกับภาษีที่ตัดยอดชำระ (Applied Settlement Invoices - BIKAM2)
                  </div>
                  <table className="w-full text-xs border border-slate-300 border-collapse">
                    <thead className="bg-slate-100 text-slate-700 font-semibold text-[11px]">
                      <tr className="border-b border-slate-300 h-6">
                        <th className="px-2 text-center w-10">ลำดับ</th>
                        <th className="px-2 text-center w-28">เลขที่ใบกำกับ</th>
                        <th className="px-2 text-center w-16">รหัส</th>
                        <th className="px-2 text-center w-20">วันที่ตัดยอด</th>
                        <th className="px-2 text-center w-20">ธนาคาร/เช็ค</th>
                        <th className="px-2 text-right w-28">จำนวนเงินที่ตัดยอด (บาท)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedAdvanceForVoucher.allocations.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-4 text-center text-muted-foreground text-xs">
                            ยังไม่มีประวัติการตัดยอดใบกำกับภาษีสำหรับเอกสารนี้ (มียอดคงเหลือเต็มจำนวน)
                          </td>
                        </tr>
                      ) : (
                        selectedAdvanceForVoucher.allocations.map((al, i) => (
                          <tr key={i} className="border-b border-slate-200 h-6">
                            <td className="text-center font-mono text-[11px]">{i + 1}</td>
                            <td className="text-center font-mono font-semibold">{al.invoice_no}</td>
                            <td className="text-center font-mono">{al.apply_doc_code}</td>
                            <td className="text-center font-mono">{al.applied_date}</td>
                            <td className="text-center font-mono text-[11px]">{al.bank_code} {al.cheque_no}</td>
                            <td className="text-right font-mono font-semibold">{formatCurrency(al.applied_amount)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Amount in Words */}
                <div className="bg-slate-50 border border-slate-300 p-2.5 rounded flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">จำนวนเงินตัวอักษร:</span>
                  <span className="font-bold text-slate-900 font-serif">
                    ({thaiBahtText(selectedAdvanceForVoucher.amount)})
                  </span>
                </div>

                {/* Signatures Container (Anti-split protection for printing) */}
                <div
                  className="signature-container grid grid-cols-3 gap-4 pt-6 border-t border-slate-300 text-center"
                  style={{ breakInside: "avoid" }}
                >
                  <div className="space-y-8">
                    <div className="text-xs font-semibold text-slate-700">ผู้จัดทำ (Prepared By)</div>
                    <div className="border-b border-slate-400 w-3/4 mx-auto"></div>
                    <div className="text-[11px] text-muted-foreground">วันที่ ...../...../.....</div>
                  </div>
                  <div className="space-y-8">
                    <div className="text-xs font-semibold text-slate-700">ผู้ตรวจสอบ (Checked By)</div>
                    <div className="border-b border-slate-400 w-3/4 mx-auto"></div>
                    <div className="text-[11px] text-muted-foreground">วันที่ ...../...../.....</div>
                  </div>
                  <div className="space-y-8">
                    <div className="text-xs font-semibold text-slate-700">ผู้อนุมัติ (Approved By)</div>
                    <div className="border-b border-slate-400 w-3/4 mx-auto"></div>
                    <div className="text-[11px] text-muted-foreground">วันที่ ...../...../.....</div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <DialogFooter className="px-4 py-2.5 border-t bg-slate-50 dark:bg-slate-900">
            <Button size="sm" variant="outline" onClick={() => setOpenVoucherModal(false)} className="h-7 text-xs">
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
