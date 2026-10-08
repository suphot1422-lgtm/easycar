"use client"

import React, { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Printer,
  FileSpreadsheet,
  Building2,
  Receipt,
  Clock,
  DollarSign,
  TrendingUp,
  CreditCard,
  UserCheck,
  Calendar,
  FileText,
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
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import {
  CustomerLookupModal,
  ArVoucherModal,
  CustomerLookupItem,
} from "../components/ArLookupModals"

const PAGE_SIZE = 10

type TabType =
  | "customers"
  | "fix_info"
  | "outstanding"
  | "statement"
  | "summary"
  | "aging"
  | "cheques"

interface CustomerItem {
  status: string
  customer_code: string
  eng_name: string
  thai_name: string
  address1: string
  address2: string
  region_code: string
  area_code: string
  sub_area_code: string
  amphur_code: string
  customer_type: string
  detailer_code: string
  contact_person: string
  currency_code: string
  order_type: string
  start_date: number
  start_date_formatted: string
  full_address: string
}

interface FixInfoData {
  status: string
  customer_code: string
  eng_name: string
  thai_name: string
  address1: string
  address2: string
  full_address: string
  region_code: string
  area_code: string
  sub_area_code: string
  amphur_code: string
  customer_type: string
  detailer_code: string
  contact_person: string
  currency_code: string
  order_type: string
  start_date: number
  start_date_formatted: string
  region_name: string
  area_name: string
  customer_type_name: string
  order_type_desc: string
}

interface OutstandingItem {
  status: string
  customer_code: string
  account_type: string
  doc_code: string
  doc_no: string
  doc_date: number
  order_no: number
  payment_type: string | null
  bank_code: string | null
  cheque_no: string | null
  cheque_due_date: number
  doc_due_date: number
  doc_amount: number
  balance_amount: number
  doc_date_formatted: string
  cheque_due_date_formatted: string
  doc_due_date_formatted: string
}

interface StatementItem {
  status: string
  customer_code: string
  account_type: string
  doc_code: string
  doc_no: string
  doc_date: number
  order_no: number
  payment_type: string | null
  bank_code: string | null
  cheque_no: string | null
  cheque_due_date: number
  doc_due_date: number
  dr_cr_amount: number
  balance_amount: number
  running_balance: number
  doc_date_formatted: string
  cheque_due_date_formatted: string
  doc_due_date_formatted: string
}

interface SummaryData {
  customer_code: string
  customer_name: string
  balance_forward: number
  mtd_sales_invoice: number
  mtd_receipt: number
  mtd_debit_note: number
  mtd_credit_note: number
  mtd_adjustment: number
  post_date_cheque_bal: number
  unclear_cheque_bal: number
  cheque_return_bal: number
  advance_debit_note: number
  advance_credit_note: number
  advance_payment_bal: number
  ytd_sales_order: number
  ytd_receipt: number
  total_balance: number
}

interface AgingData {
  customer_code: string
  customer_name: string
  sales_invoice: {
    not_yet_due: number[]
    over_due: number[]
    total_not_yet_due: number
    total_over_due: number
  }
  cheque: {
    not_yet_due: number[]
    over_due: number[]
    total_not_yet_due: number
    total_over_due: number
  }
  grand_total: number
}

interface ChequeDueItem {
  due_date: number
  due_date_formatted: string
  process_code: string
  status_code: string
  payment_type: string
  bank_code: string
  cheque_no: string
  doc_code: string
  doc_no: string
  doc_date: number
  doc_date_formatted: string
  account_type: string
  customer_code: string
  cheque_amount: number
}

export default function ARQ110CPage() {
  const router = useRouter()

  // Navigation & Active States
  const [activeTab, setActiveTab] = useState<TabType>("customers")
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerItem | null>(null)

  // Filters & Search
  const [filterSearch, setFilterSearch] = useState("")
  const [filterCustomerType, setFilterCustomerType] = useState("ALL")
  const [page, setPage] = useState(1)

  // Data Stores
  const [customers, setCustomers] = useState<CustomerItem[]>([])
  const [loadingCustomers, setLoadingCustomers] = useState(false)

  const [fixInfo, setFixInfo] = useState<FixInfoData | null>(null)
  const [loadingFixInfo, setLoadingFixInfo] = useState(false)

  const [outstandingItems, setOutstandingItems] = useState<OutstandingItem[]>([])
  const [loadingOutstanding, setLoadingOutstanding] = useState(false)
  const [filterAccountType, setFilterAccountType] = useState("")

  const [statementItems, setStatementItems] = useState<StatementItem[]>([])
  const [loadingStatement, setLoadingStatement] = useState(false)

  const [summaryData, setSummaryData] = useState<SummaryData | null>(null)
  const [loadingSummary, setLoadingSummary] = useState(false)

  const [agingData, setAgingData] = useState<AgingData | null>(null)
  const [loadingAging, setLoadingAging] = useState(false)

  const [chequesDue, setChequesDue] = useState<ChequeDueItem[]>([])
  const [loadingCheques, setLoadingCheques] = useState(false)
  const [chequesTotal, setChequesTotal] = useState(0)

  // Lookup & Voucher Modals
  const [customerLookupOpen, setCustomerLookupOpen] = useState(false)
  const [voucherModalOpen, setVoucherModalOpen] = useState(false)
  const [voucherType, setVoucherType] = useState<"INVOICE" | "CHEQUE" | "STATEMENT">("INVOICE")
  const [selectedVoucher, setSelectedVoucher] = useState<any>(null)

  // 1. Fetch Customer List (F1)
  const fetchCustomers = useCallback(async () => {
    setLoadingCustomers(true)
    try {
      const q = new URLSearchParams()
      if (filterSearch.trim()) q.set("search", filterSearch.trim())
      if (filterCustomerType && filterCustomerType !== "ALL") q.set("customer_type", filterCustomerType)
      q.set("limit", "500")

      const res = await fetch(`/api/v1/ar/customers?${q.toString()}`)
      if (!res.ok) throw new Error("HTTP " + res.status)
      const data = await res.json()
      const list = data.items || []
      setCustomers(list)

      // Auto-select first customer if none selected
      if (!selectedCustomer && list.length > 0) {
        setSelectedCustomer(list[0])
      }
    } catch (err) {
      console.error("Error fetching customers:", err)
      setCustomers([])
    } finally {
      setLoadingCustomers(false)
    }
  }, [filterSearch, filterCustomerType, selectedCustomer])

  useEffect(() => {
    fetchCustomers()
  }, [fetchCustomers])

  // 2. Fetch Fix Info (F5)
  const fetchFixInfo = useCallback(async (cno: string) => {
    setLoadingFixInfo(true)
    try {
      const res = await fetch(`/api/v1/ar/customers/${encodeURIComponent(cno)}/fix-info`)
      if (!res.ok) throw new Error("HTTP " + res.status)
      const data = await res.json()
      setFixInfo(data)
    } catch (err) {
      console.error("Error fetching fix info:", err)
      setFixInfo(null)
    } finally {
      setLoadingFixInfo(false)
    }
  }, [])

  // 3. Fetch Outstanding (F6)
  const fetchOutstanding = useCallback(async (cno: string, acct?: string) => {
    setLoadingOutstanding(true)
    try {
      const q = new URLSearchParams()
      if (acct) q.set("account_type", acct)
      const res = await fetch(`/api/v1/ar/customers/${encodeURIComponent(cno)}/outstanding?${q.toString()}`)
      if (!res.ok) throw new Error("HTTP " + res.status)
      const data = await res.json()
      setOutstandingItems(data.items || [])
    } catch (err) {
      console.error("Error fetching outstanding:", err)
      setOutstandingItems([])
    } finally {
      setLoadingOutstanding(false)
    }
  }, [])

  // 4. Fetch Statement (F7)
  const fetchStatement = useCallback(async (cno: string) => {
    setLoadingStatement(true)
    try {
      const res = await fetch(`/api/v1/ar/customers/${encodeURIComponent(cno)}/statement`)
      if (!res.ok) throw new Error("HTTP " + res.status)
      const data = await res.json()
      setStatementItems(data.items || [])
    } catch (err) {
      console.error("Error fetching statement:", err)
      setStatementItems([])
    } finally {
      setLoadingStatement(false)
    }
  }, [])

  // 5. Fetch Summary (F8)
  const fetchSummary = useCallback(async (cno: string) => {
    setLoadingSummary(true)
    try {
      const res = await fetch(`/api/v1/ar/customers/${encodeURIComponent(cno)}/summary`)
      if (!res.ok) throw new Error("HTTP " + res.status)
      const data = await res.json()
      setSummaryData(data)
    } catch (err) {
      console.error("Error fetching summary:", err)
      setSummaryData(null)
    } finally {
      setLoadingSummary(false)
    }
  }, [])

  // 6. Fetch Aging (F9)
  const fetchAging = useCallback(async (cno: string) => {
    setLoadingAging(true)
    try {
      const res = await fetch(`/api/v1/ar/customers/${encodeURIComponent(cno)}/aging`)
      if (!res.ok) throw new Error("HTTP " + res.status)
      const data = await res.json()
      setAgingData(data)
    } catch (err) {
      console.error("Error fetching aging:", err)
      setAgingData(null)
    } finally {
      setLoadingAging(false)
    }
  }, [])

  // 7. Fetch Cheques Due (F11)
  const fetchChequesDue = useCallback(async () => {
    setLoadingCheques(true)
    try {
      const res = await fetch("/api/v1/ar/cheques-by-due?limit=200")
      if (!res.ok) throw new Error("HTTP " + res.status)
      const data = await res.json()
      setChequesDue(data.items || [])
      setChequesTotal(data.total_amount || 0)
    } catch (err) {
      console.error("Error fetching cheques by due date:", err)
      setChequesDue([])
      setChequesTotal(0)
    } finally {
      setLoadingCheques(false)
    }
  }, [])

  // Load active tab data when customer or activeTab changes
  useEffect(() => {
    if (!selectedCustomer) return
    const cno = selectedCustomer.customer_code

    if (activeTab === "fix_info") {
      fetchFixInfo(cno)
    } else if (activeTab === "outstanding") {
      fetchOutstanding(cno, filterAccountType)
    } else if (activeTab === "statement") {
      fetchStatement(cno)
    } else if (activeTab === "summary") {
      fetchSummary(cno)
    } else if (activeTab === "aging") {
      fetchAging(cno)
    } else if (activeTab === "cheques") {
      fetchChequesDue()
    }
  }, [
    activeTab,
    selectedCustomer,
    filterAccountType,
    fetchFixInfo,
    fetchOutstanding,
    fetchStatement,
    fetchSummary,
    fetchAging,
    fetchChequesDue,
  ])

  // Select Customer Helper
  const handleSelectCustomer = (cust: CustomerItem, nextTab?: TabType) => {
    setSelectedCustomer(cust)
    if (nextTab) {
      setActiveTab(nextTab)
    }
  }

  // AS/400 Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setCustomerLookupOpen(true)
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/ar")
      } else if (e.key === "F5") {
        e.preventDefault()
        setActiveTab("fix_info")
      } else if (e.key === "F6") {
        e.preventDefault()
        setActiveTab("outstanding")
      } else if (e.key === "F7") {
        e.preventDefault()
        setActiveTab("statement")
      } else if (e.key === "F8") {
        e.preventDefault()
        setActiveTab("summary")
      } else if (e.key === "F9") {
        e.preventDefault()
        setActiveTab("aging")
      } else if (e.key === "F11") {
        e.preventDefault()
        setActiveTab("cheques")
      } else if (e.key === "F12") {
        e.preventDefault()
        fetchCustomers()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [fetchCustomers, router])

  // EBCDIC Sorted Customers
  const sortedCustomers = useMemo(() => {
    return [...customers].sort((a, b) =>
      as400SortCompare(a.customer_code, b.customer_code)
    )
  }, [customers])

  // Customer List Pagination
  const totalPages = Math.max(1, Math.ceil(sortedCustomers.length / PAGE_SIZE))
  const paginatedCustomers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sortedCustomers.slice(start, start + PAGE_SIZE)
  }, [sortedCustomers, page])

  // Outstanding Totals
  const outstandingTotal = useMemo(() => {
    return outstandingItems.reduce((acc, it) => acc + it.balance_amount, 0)
  }, [outstandingItems])

  const outstandingDocTotal = useMemo(() => {
    return outstandingItems.reduce((acc, it) => acc + it.doc_amount, 0)
  }, [outstandingItems])

  // Export Excel
  const handleExportExcel = () => {
    if (activeTab === "customers") {
      exportReportToExcel({
        reportCode: "ARQ110C_CUST",
        reportTitle: "รายชื่อลูกหนี้การค้า (Customer Inquiry)",
        params: { "จำนวนที่พบ": `${customers.length} ราย` },
        headers: ["ลำดับ", "สถานะ", "รหัสลูกหนี้", "ชื่อภาษาไทย", "ชื่อภาษาอังกฤษ", "ประเภท", "เขต", "ผู้ติดต่อ", "ที่อยู่"],
        rows: sortedCustomers.map((c, idx) => [
          idx + 1,
          c.status === "A" ? "Active" : "Inactive",
          c.customer_code,
          c.thai_name,
          c.eng_name || "-",
          c.customer_type || "01",
          c.region_code || "-",
          c.contact_person || "-",
          c.full_address || "-",
        ]),
        summary: { "รวมทั้งสิ้น": `${customers.length} ราย` },
      })
    } else if (activeTab === "outstanding") {
      exportReportToExcel({
        reportCode: "ARQ110C_OUT",
        reportTitle: `ยอดหนี้คงค้างลูกหนี้ ${selectedCustomer?.customer_code} ${selectedCustomer?.thai_name}`,
        params: { "รหัสลูกหนี้": selectedCustomer?.customer_code || "-" },
        headers: ["ลำดับ", "สถานะ", "รหัสเอกสาร", "เลขที่เอกสาร", "วันที่เอกสาร", "วันครบกำหนด", "เลขที่เช็ค", "วันครบกำหนดเช็ค", "ยอดเงิน", "หนี้คงค้าง"],
        rows: outstandingItems.map((it, idx) => [
          idx + 1,
          it.status || "A",
          it.doc_code,
          it.doc_no,
          it.doc_date_formatted,
          it.doc_due_date_formatted,
          it.cheque_no || "-",
          it.cheque_due_date_formatted || "-",
          it.doc_amount,
          it.balance_amount,
        ]),
        summary: { "ยอดคงค้างรวม": formatCurrency(outstandingTotal) },
      })
    } else if (activeTab === "cheques") {
      exportReportToExcel({
        reportCode: "ARQ110C_CHQ",
        reportTitle: "เช็ครับตามวันครบกำหนด (Cheques by Due Date)",
        params: { "จำนวนเช็ค": `${chequesDue.length} ฉบับ` },
        headers: ["ลำดับ", "วันครบกำหนด", "เลขที่เช็ค", "ธนาคาร", "ยอดเงินเช็ค", "เลขที่เอกสาร", "วันที่เอกสาร", "สถานะ", "ลูกหนี้"],
        rows: chequesDue.map((it, idx) => [
          idx + 1,
          it.due_date_formatted,
          it.cheque_no,
          it.bank_code,
          it.cheque_amount,
          it.doc_no,
          it.doc_date_formatted,
          it.status_code || "Active",
          it.customer_code,
        ]),
        summary: { "ยอดเงินเช็ครวม": formatCurrency(chequesTotal) },
      })
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-6 text-slate-800 dark:text-slate-100 flex flex-col justify-between">
      <div className="space-y-3 max-w-[1700px] mx-auto w-full">

        {/* ── 1. Header Card (APM120 Gold Standard) ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold px-1.5 py-0.5 bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 rounded border border-blue-200 dark:border-blue-800">
                  ARQ110C
                </span>
                <h1 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  สอบถามข้อมูลระบบลูกหนี้ (Inquiry A/R Information By Customer)
                </h1>
                <Badge variant="outline" className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-600 border-slate-300">
                  INQUIRY MODE
                </Badge>
                <span className="text-[10px] text-slate-400 font-mono">ISZLIB/ARSRC/ARQ110</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                สอบถามข้อมูลหลัก หนี้คงค้าง สเตทเมนท์ สรุปยอดบัญชี และอายุหนี้ (iszdta.BIKAM1 / BIKAM2 / BIKRT2 / BIKCM1)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              className="text-[11px] font-mono px-2 py-0.5 bg-slate-100 text-slate-800 border-slate-300 hidden md:inline-flex"
            >
              99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สนญ.)
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCustomerLookupOpen(true)}
              className="border-slate-300 dark:border-slate-700 text-xs h-8 flex items-center gap-1.5 bg-blue-50/50 hover:bg-blue-100/50 text-blue-700"
            >
              <UserCheck className="w-3.5 h-3.5 text-blue-600" />
              <span>ค้นหาลูกหนี้ (F1)</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              className="border-slate-300 dark:border-slate-700 text-xs h-8 flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Excel</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="border-slate-300 dark:border-slate-700 text-xs h-8 flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              <span>พิมพ์</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={fetchCustomers}
              disabled={loadingCustomers}
              className="border-slate-300 dark:border-slate-700 text-xs h-8 flex items-center gap-1.5"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loadingCustomers && "animate-spin")} />
              <span>รีเฟรช (F12)</span>
            </Button>
          </div>
        </div>

        {/* ── 2. Filter Bar & Search ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-2.5 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div className="md:col-span-2 flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">ค้นหารหัส / ชื่อลูกหนี้ / ที่อยู่:</label>
              <div className="relative">
                <Input
                  value={filterSearch}
                  onChange={(e) => {
                    setFilterSearch(e.target.value)
                    setPage(1)
                  }}
                  className="h-8 text-xs pl-7 bg-white dark:bg-slate-800 border-slate-300"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2.5" />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">ประเภทลูกหนี้ (Customer Type):</label>
              <select
                value={filterCustomerType}
                onChange={(e) => {
                  setFilterCustomerType(e.target.value)
                  setPage(1)
                }}
                className="h-8 text-xs border border-slate-300 rounded px-2 bg-white dark:bg-slate-800"
              >
                <option value="ALL">-- ทุกประเภท --</option>
                <option value="01">01 บุคคลทั่วไป / ธุรกิจทั่วไป</option>
                <option value="02">02 ตัวแทนจำหน่ายหลัก</option>
                <option value="03">03 ศูนย์บริการและอะไหล่</option>
              </select>
            </div>

            <div>
              <Button
                type="button"
                size="sm"
                onClick={fetchCustomers}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 font-medium"
              >
                ค้นหา (F1)
              </Button>
            </div>
          </div>
        </div>

        {/* ── 2.5 Active Customer Banner ── */}
        {selectedCustomer && (
          <div className="bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 rounded px-4 py-2 flex flex-wrap items-center justify-between text-xs gap-3">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs font-bold text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/80 px-2 py-0.5 rounded border border-red-200 dark:border-red-800">
                {selectedCustomer.customer_code}
              </span>
              <span className="font-bold text-sm text-slate-800 dark:text-slate-100">
                {selectedCustomer.thai_name}
              </span>
              {selectedCustomer.eng_name && (
                <span className="text-slate-500 font-normal">
                  ({selectedCustomer.eng_name})
                </span>
              )}
              <Badge
                variant="outline"
                className={cn(
                  "text-[10px] px-1.5 py-0.2",
                  selectedCustomer.status === "A"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                    : "bg-red-50 text-red-700 border-red-300"
                )}
              >
                {selectedCustomer.status === "A" ? "Active" : "Inactive"}
              </Badge>
            </div>

            <div className="flex items-center gap-4 text-slate-600 dark:text-slate-400 text-[11px]">
              <div>
                <span className="font-semibold text-slate-500">ที่อยู่: </span>
                <span>{selectedCustomer.full_address || "-"}</span>
              </div>
              <div>
                <span className="font-semibold text-slate-500">ผู้ติดต่อ: </span>
                <span>{selectedCustomer.contact_person || "-"}</span>
              </div>
            </div>
          </div>
        )}

        {/* ── 3. Inquiry Tabs (AS/400 Function Keys) ── */}
        <div className="flex items-center gap-1 border-b border-slate-300 dark:border-slate-800 px-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("customers")}
            className={cn(
              "px-3.5 py-2 text-xs font-semibold rounded-t border-t border-x transition-colors flex items-center gap-1.5 whitespace-nowrap",
              activeTab === "customers"
                ? "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-400 border-b-white dark:border-b-slate-900 -mb-px z-10"
                : "bg-slate-100 dark:bg-slate-800/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200/60"
            )}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>[F1] รายชื่อลูกหนี้</span>
            <span className="text-[10px] font-mono px-1 py-0.2 bg-slate-200 dark:bg-slate-700 rounded ml-1">
              {customers.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("fix_info")}
            className={cn(
              "px-3.5 py-2 text-xs font-semibold rounded-t border-t border-x transition-colors flex items-center gap-1.5 whitespace-nowrap",
              activeTab === "fix_info"
                ? "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-400 border-b-white dark:border-b-slate-900 -mb-px z-10"
                : "bg-slate-100 dark:bg-slate-800/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200/60"
            )}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>[F5] ข้อมูลทั่วไป</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("outstanding")}
            className={cn(
              "px-3.5 py-2 text-xs font-semibold rounded-t border-t border-x transition-colors flex items-center gap-1.5 whitespace-nowrap",
              activeTab === "outstanding"
                ? "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-400 border-b-white dark:border-b-slate-900 -mb-px z-10"
                : "bg-slate-100 dark:bg-slate-800/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200/60"
            )}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>[F6] หนี้คงค้าง</span>
            {selectedCustomer && (
              <span className="text-[10px] font-mono px-1.5 py-0.2 bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 rounded ml-1">
                {selectedCustomer.customer_code}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("statement")}
            className={cn(
              "px-3.5 py-2 text-xs font-semibold rounded-t border-t border-x transition-colors flex items-center gap-1.5 whitespace-nowrap",
              activeTab === "statement"
                ? "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-400 border-b-white dark:border-b-slate-900 -mb-px z-10"
                : "bg-slate-100 dark:bg-slate-800/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200/60"
            )}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>[F7] สเตทเมนท์</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("summary")}
            className={cn(
              "px-3.5 py-2 text-xs font-semibold rounded-t border-t border-x transition-colors flex items-center gap-1.5 whitespace-nowrap",
              activeTab === "summary"
                ? "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-400 border-b-white dark:border-b-slate-900 -mb-px z-10"
                : "bg-slate-100 dark:bg-slate-800/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200/60"
            )}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>[F8] สรุปยอดลูกหนี้</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("aging")}
            className={cn(
              "px-3.5 py-2 text-xs font-semibold rounded-t border-t border-x transition-colors flex items-center gap-1.5 whitespace-nowrap",
              activeTab === "aging"
                ? "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-400 border-b-white dark:border-b-slate-900 -mb-px z-10"
                : "bg-slate-100 dark:bg-slate-800/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200/60"
            )}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>[F9] วิเคราะห์อายุหนี้</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("cheques")}
            className={cn(
              "px-3.5 py-2 text-xs font-semibold rounded-t border-t border-x transition-colors flex items-center gap-1.5 whitespace-nowrap",
              activeTab === "cheques"
                ? "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-400 border-b-white dark:border-b-slate-900 -mb-px z-10"
                : "bg-slate-100 dark:bg-slate-800/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200/60"
            )}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>[F11] เช็ครับตามวันครบกำหนด</span>
          </button>
        </div>

        {/* ── 4. Main Tab Content ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm overflow-hidden">

          {/* ──────── TAB 1: CUSTOMERS (F1 - SCRDA01) ──────── */}
          {activeTab === "customers" && (
            <div>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-100 dark:bg-slate-800/80">
                    <TableRow className="h-8">
                      <TableHead className="w-12 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        ลำดับ
                      </TableHead>
                      <TableHead className="w-20 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        สถานะ
                      </TableHead>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        รหัสลูกหนี้
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        ชื่อลูกหนี้ (ภาษาไทย)
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        ชื่อภาษาอังกฤษ
                      </TableHead>
                      <TableHead className="w-24 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        ประเภท
                      </TableHead>
                      <TableHead className="w-20 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        เขต
                      </TableHead>
                      <TableHead className="w-32 text-xs font-bold text-slate-700 dark:text-slate-300">
                        ผู้ติดต่อ
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        ที่อยู่
                      </TableHead>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        การกระทำ
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingCustomers ? (
                      <TableRow>
                        <TableCell colSpan={10} className="text-center py-12 text-xs text-slate-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                          กำลังโหลดข้อมูลลูกหนี้...
                        </TableCell>
                      </TableRow>
                    ) : paginatedCustomers.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={10} className="text-center py-12 text-xs text-slate-400">
                          ไม่พบข้อมูลลูกหนี้ตามเงื่อนไขที่ระบุ
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedCustomers.map((cust, idx) => {
                        const isSelected = selectedCustomer?.customer_code === cust.customer_code
                        return (
                          <TableRow
                            key={cust.customer_code}
                            onClick={() => handleSelectCustomer(cust)}
                            onDoubleClick={() => {
                              handleSelectCustomer(cust)
                              setActiveTab("fix_info")
                            }}
                            title="คลิกเพื่อเลือก หรือดับเบิลคลิกเพื่อดูข้อมูลหลัก (Fix Info)"
                            className={cn(
                              "h-8 py-1 cursor-pointer transition-colors border-b border-slate-200 dark:border-slate-800 text-xs select-none",
                              isSelected
                                ? "bg-blue-50/90 dark:bg-blue-950/60 font-medium"
                                : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                            )}
                          >
                            <TableCell className="text-center text-slate-400 py-1">
                              {(page - 1) * PAGE_SIZE + idx + 1}
                            </TableCell>
                            <TableCell className="text-center py-1">
                              <Badge
                                variant="outline"
                                className={cn(
                                  "text-[10px] px-1.5 py-0.2",
                                  cust.status === "A"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                                    : "bg-red-50 text-red-700 border-red-300"
                                )}
                              >
                                {cust.status === "A" ? "Active" : "Inactive"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400 py-1">
                              {cust.customer_code}
                            </TableCell>
                            <TableCell className="font-medium text-slate-800 dark:text-slate-100 py-1">
                              {cust.thai_name}
                            </TableCell>
                            <TableCell className="text-slate-600 dark:text-slate-400 py-1">
                              {cust.eng_name || "-"}
                            </TableCell>
                            <TableCell className="text-center py-1">
                              <span className="font-mono">{cust.customer_type || "01"}</span>
                            </TableCell>
                            <TableCell className="text-center py-1">
                              {cust.region_code || "-"}
                            </TableCell>
                            <TableCell className="text-slate-600 dark:text-slate-400 py-1">
                              {cust.contact_person || "-"}
                            </TableCell>
                            <TableCell className="text-slate-600 dark:text-slate-400 max-w-[280px] truncate py-1">
                              {cust.full_address || "-"}
                            </TableCell>
                            <TableCell className="text-center py-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleSelectCustomer(cust, "outstanding")
                                }}
                                className="h-6 text-[11px] px-2 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                              >
                                ดูยอดหนี้ (F6)
                              </Button>
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination Controls */}
              <div className="flex items-center justify-between px-4 py-2 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-xs">
                <span className="text-slate-500">
                  แสดง {sortedCustomers.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง{" "}
                  {Math.min(page * PAGE_SIZE, sortedCustomers.length)} จากทั้งหมด{" "}
                  <strong className="text-slate-800 dark:text-slate-200 font-mono">
                    {sortedCustomers.length}
                  </strong>{" "}
                  ราย
                </span>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-7 w-7 p-0"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </Button>
                  <span className="font-mono text-slate-700 dark:text-slate-300 px-2">
                    {page} / {totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="h-7 w-7 p-0"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* ──────── TAB 2: FIX INFORMATION (F5 - SCRN02) ──────── */}
          {activeTab === "fix_info" && (
            <div className="p-6">
              {loadingFixInfo ? (
                <div className="text-center py-12 text-xs text-slate-400">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                  กำลังโหลดข้อมูลทั่วไปของลูกหนี้...
                </div>
              ) : fixInfo ? (
                <div className="max-w-4xl mx-auto space-y-6">
                  {/* AS/400 Header */}
                  <div className="border-b border-slate-200 dark:border-slate-800 pb-3 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        <span>A/R Fix Information Details</span>
                        <span className="font-mono text-xs text-slate-400">(SCRN02)</span>
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        ข้อมูลหลักและโครงสร้างของลูกหนี้ตามทะเบียน AS/400 BIKCM1
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-xs px-2 py-0.5",
                        fixInfo.status === "A"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                          : "bg-red-50 text-red-700 border-red-300"
                      )}
                    >
                      Record Activity: {fixInfo.status === "A" ? "A (Active)" : "I (Inactive)"}
                    </Badge>
                  </div>

                  {/* Profile Fields Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded border border-slate-200 dark:border-slate-800 space-y-3">
                      <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-700 pb-2">
                        <span className="font-semibold text-slate-600 dark:text-slate-400">Custom Code (รหัสลูกหนี้):</span>
                        <span className="font-mono font-bold text-red-700 dark:text-red-400 text-sm">
                          {fixInfo.customer_code}
                        </span>
                      </div>
                      <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-700 pb-2">
                        <span className="font-semibold text-slate-600 dark:text-slate-400">Customer Thai Name (ชื่อไทย):</span>
                        <span className="font-bold text-slate-800 dark:text-slate-100">
                          {fixInfo.thai_name}
                        </span>
                      </div>
                      <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-700 pb-2">
                        <span className="font-semibold text-slate-600 dark:text-slate-400">English Name (ชื่ออังกฤษ):</span>
                        <span className="text-slate-700 dark:text-slate-300">
                          {fixInfo.eng_name || "-"}
                        </span>
                      </div>
                      <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-700 pb-2">
                        <span className="font-semibold text-slate-600 dark:text-slate-400">Address (ที่อยู่บรรทัด 1):</span>
                        <span className="text-slate-700 dark:text-slate-300">
                          {fixInfo.address1 || "-"}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="font-semibold text-slate-600 dark:text-slate-400">Address (ที่อยู่บรรทัด 2):</span>
                        <span className="text-slate-700 dark:text-slate-300">
                          {fixInfo.address2 || "-"}
                        </span>
                      </div>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded border border-slate-200 dark:border-slate-800 space-y-3">
                      <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-700 pb-2">
                        <span className="font-semibold text-slate-600 dark:text-slate-400">Region Code (ภาค):</span>
                        <span className="font-mono">
                          {fixInfo.region_code || "-"} {fixInfo.region_name && `(${fixInfo.region_name})`}
                        </span>
                      </div>
                      <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-700 pb-2">
                        <span className="font-semibold text-slate-600 dark:text-slate-400">Area Code (เขต):</span>
                        <span className="font-mono">
                          {fixInfo.area_code || "-"} {fixInfo.area_name && `(${fixInfo.area_name})`}
                        </span>
                      </div>
                      <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-700 pb-2">
                        <span className="font-semibold text-slate-600 dark:text-slate-400">Customer Type (ประเภทลูกหนี้):</span>
                        <span>
                          {fixInfo.customer_type || "01"} {fixInfo.customer_type_name && `(${fixInfo.customer_type_name})`}
                        </span>
                      </div>
                      <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-700 pb-2">
                        <span className="font-semibold text-slate-600 dark:text-slate-400">Order Type (การสั่งซื้อ):</span>
                        <span>
                          {fixInfo.order_type} ({fixInfo.order_type_desc})
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="font-semibold text-slate-600 dark:text-slate-400">Start Date (วันที่เริ่มต้น):</span>
                        <span className="font-mono">{fixInfo.start_date_formatted || "-"}</span>
                      </div>
                    </div>
                  </div>

                  {/* Navigation Actions */}
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setActiveTab("outstanding")}
                      className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-8"
                    >
                      ไปยังหนี้คงค้าง (F6)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setActiveTab("statement")}
                      variant="outline"
                      className="text-xs h-8"
                    >
                      สเตทเมนท์ (F7)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setActiveTab("summary")}
                      variant="outline"
                      className="text-xs h-8"
                    >
                      สรุปยอดลูกหนี้ (F8)
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="text-center py-12 text-xs text-slate-400">
                  กรุณาเลือกลูกหนี้จากแท็บ [F1] รายชื่อลูกหนี้
                </div>
              )}
            </div>
          )}

          {/* ──────── TAB 3: OUTSTANDING (F6 - SCRDA04) ──────── */}
          {activeTab === "outstanding" && (
            <div>
              {/* Account Type Sub-Filter */}
              <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">ประเภทบัญชี (Account Type):</span>
                  <select
                    value={filterAccountType}
                    onChange={(e) => {
                      setFilterAccountType(e.target.value)
                      if (selectedCustomer) {
                        fetchOutstanding(selectedCustomer.customer_code, e.target.value)
                      }
                    }}
                    className="h-7 text-xs border border-slate-300 rounded px-2 bg-white dark:bg-slate-800"
                  >
                    <option value="">-- ทั้งหมด --</option>
                    <option value="AR">AR - ลูกหนี้การค้า</option>
                    <option value="OTH">OTH - อื่นๆ</option>
                  </select>
                </div>

                <div className="text-xs text-slate-500">
                  พบเอกสารคงค้าง <strong className="text-slate-800 dark:text-slate-200">{outstandingItems.length}</strong> รายการ
                </div>
              </div>

              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-100 dark:bg-slate-800/80">
                    <TableRow className="h-8">
                      <TableHead className="w-12 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        ลำดับ
                      </TableHead>
                      <TableHead className="w-20 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        รหัสเอกสาร
                      </TableHead>
                      <TableHead className="w-36 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        เลขที่เอกสาร
                      </TableHead>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        วันที่เอกสาร
                      </TableHead>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        วันครบกำหนด
                      </TableHead>
                      <TableHead className="w-24 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        ชำระโดย
                      </TableHead>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        เลขที่เช็ค
                      </TableHead>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        วันครบเช็ค
                      </TableHead>
                      <TableHead className="w-32 text-right text-xs font-bold text-slate-700 dark:text-slate-300">
                        ยอดเงินเอกสาร
                      </TableHead>
                      <TableHead className="w-32 text-right text-xs font-bold text-slate-700 dark:text-slate-300">
                        หนี้คงค้าง
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingOutstanding ? (
                      <TableRow>
                        <TableCell colSpan={10} className="text-center py-12 text-xs text-slate-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                          กำลังโหลดหนี้คงค้าง...
                        </TableCell>
                      </TableRow>
                    ) : outstandingItems.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={10} className="text-center py-12 text-xs text-slate-400">
                          ไม่มีหนี้คงค้างสำหรับลูกหนี้รายนี้
                        </TableCell>
                      </TableRow>
                    ) : (
                      outstandingItems.map((it, idx) => (
                        <TableRow
                          key={`${it.doc_no}-${idx}`}
                          onDoubleClick={() => {
                            setSelectedVoucher({
                              ...it,
                              customer_name: selectedCustomer?.thai_name || selectedCustomer?.eng_name,
                            })
                            setVoucherType("INVOICE")
                            setVoucherModalOpen(true)
                          }}
                          title="ดับเบิลคลิกเพื่อดูรายละเอียดและพิมพ์เอกสารใบแจ้งหนี้"
                          className="h-8 py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-xs cursor-pointer select-none"
                        >
                          <TableCell className="text-center text-slate-400 py-1">
                            {idx + 1}
                          </TableCell>
                          <TableCell className="text-center font-mono py-1">
                            {it.doc_code}
                          </TableCell>
                          <TableCell className="text-center font-mono font-medium py-1">
                            {it.doc_no}
                          </TableCell>
                          <TableCell className="text-center font-mono py-1">
                            {it.doc_date_formatted}
                          </TableCell>
                          <TableCell className="text-center font-mono py-1">
                            {it.doc_due_date_formatted}
                          </TableCell>
                          <TableCell className="text-center py-1">
                            {it.payment_type || "-"}
                          </TableCell>
                          <TableCell className="text-center font-mono py-1">
                            {it.cheque_no || "-"}
                          </TableCell>
                          <TableCell className="text-center font-mono py-1">
                            {it.cheque_due_date_formatted || "-"}
                          </TableCell>
                          <TableCell className="text-right font-mono py-1">
                            {formatCurrency(it.doc_amount)}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-red-600 dark:text-red-400 py-1">
                            {formatCurrency(it.balance_amount)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Single-Line Sticky Footer */}
              <div className="bg-slate-100 dark:bg-slate-800/90 border-t border-slate-300 dark:border-slate-700 px-4 py-2.5 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  รวมหนี้คงค้างทั้งสิ้น: {outstandingItems.length} รายการ
                </span>
                <div className="flex items-center gap-6">
                  <div>
                    <span className="text-slate-500 mr-2">ยอดเงินเอกสารรวม:</span>
                    <strong className="font-mono text-slate-800 dark:text-slate-100">
                      {formatCurrency(outstandingDocTotal)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 mr-2">ยอดหนี้คงค้างรวม:</span>
                    <strong className="font-mono text-red-600 dark:text-red-400 text-sm">
                      {formatCurrency(outstandingTotal)}
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ──────── TAB 4: STATEMENT (F7 - SCRDA05) ──────── */}
          {activeTab === "statement" && (
            <div>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-100 dark:bg-slate-800/80">
                    <TableRow className="h-8">
                      <TableHead className="w-12 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        ลำดับ
                      </TableHead>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        วันที่เอกสาร
                      </TableHead>
                      <TableHead className="w-20 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        รหัสเอกสาร
                      </TableHead>
                      <TableHead className="w-36 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        เลขที่เอกสาร
                      </TableHead>
                      <TableHead className="w-24 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        เลขที่ใบสั่ง
                      </TableHead>
                      <TableHead className="w-24 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        ประเภทบัญชี
                      </TableHead>
                      <TableHead className="w-32 text-right text-xs font-bold text-slate-700 dark:text-slate-300">
                        เดบิต / เครดิต
                      </TableHead>
                      <TableHead className="w-36 text-right text-xs font-bold text-slate-700 dark:text-slate-300">
                        ยอดคงเหลือสะสม
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingStatement ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-12 text-xs text-slate-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                          กำลังโหลดสเตทเมนท์...
                        </TableCell>
                      </TableRow>
                    ) : statementItems.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-12 text-xs text-slate-400">
                          ไม่มีข้อมูลสเตทเมนท์สำหรับลูกหนี้รายนี้
                        </TableCell>
                      </TableRow>
                    ) : (
                      statementItems.map((it, idx) => (
                        <TableRow
                          key={`${it.doc_no}-${idx}`}
                          onDoubleClick={() => {
                            setSelectedVoucher({
                              ...it,
                              customer_code: selectedCustomer?.customer_code,
                              customer_name: selectedCustomer?.thai_name || selectedCustomer?.eng_name,
                            })
                            setVoucherType("STATEMENT")
                            setVoucherModalOpen(true)
                          }}
                          title="ดับเบิลคลิกเพื่อดูรายละเอียดและพิมพ์เอกสารสเตทเมนท์"
                          className="h-8 py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-xs cursor-pointer select-none"
                        >
                          <TableCell className="text-center text-slate-400 py-1">
                            {idx + 1}
                          </TableCell>
                          <TableCell className="text-center font-mono py-1">
                            {it.doc_date_formatted}
                          </TableCell>
                          <TableCell className="text-center font-mono py-1">
                            {it.doc_code}
                          </TableCell>
                          <TableCell className="text-center font-mono font-medium py-1">
                            {it.doc_no}
                          </TableCell>
                          <TableCell className="text-center font-mono py-1">
                            {it.order_no || "-"}
                          </TableCell>
                          <TableCell className="text-center font-mono py-1">
                            {it.account_type || "-"}
                          </TableCell>
                          <TableCell className="text-right font-mono py-1">
                            {formatCurrency(it.dr_cr_amount)}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-blue-600 dark:text-blue-400 py-1">
                            {formatCurrency(it.running_balance)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Single-Line Sticky Footer */}
              <div className="bg-slate-100 dark:bg-slate-800/90 border-t border-slate-300 dark:border-slate-700 px-4 py-2.5 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  ความเคลื่อนไหวทั้งหมด: {statementItems.length} รายการ
                </span>
                <div>
                  <span className="text-slate-500 mr-2">ยอดคงเหลือปลายงวด:</span>
                  <strong className="font-mono text-blue-600 dark:text-blue-400 text-sm">
                    {formatCurrency(
                      statementItems.length > 0
                        ? statementItems[statementItems.length - 1].running_balance
                        : 0
                    )}
                  </strong>
                </div>
              </div>
            </div>
          )}

          {/* ──────── TAB 5: SUMMARY (F8 - SCRN03) ──────── */}
          {activeTab === "summary" && (
            <div className="p-6">
              {loadingSummary ? (
                <div className="text-center py-12 text-xs text-slate-400">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                  กำลังคำนวณสรุปยอดลูกหนี้...
                </div>
              ) : summaryData ? (
                <div className="max-w-4xl mx-auto space-y-6">
                  {/* Header */}
                  <div className="border-b border-slate-200 dark:border-slate-800 pb-3 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        <span>A/R Summary Financial Card</span>
                        <span className="font-mono text-xs text-slate-400">(SCRN03)</span>
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        สรุปยอดขาย การชำระเงิน และยอดคงเหลือตามงวดบัญชี
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-500 text-xs">ยอดหนี้คงค้างสุทธิ:</span>
                      <div className="font-mono font-bold text-lg text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(summaryData.total_balance)}
                      </div>
                    </div>
                  </div>

                  {/* Summary Breakdown Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    {/* Left: Sales & Receipts */}
                    <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded border border-slate-200 dark:border-slate-800 space-y-3">
                      <h3 className="font-bold text-slate-700 dark:text-slate-300 pb-1 border-b border-slate-200 dark:border-slate-700">
                        ยอดขายและการรับชำระประจำงวด (M.T.D.)
                      </h3>
                      <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-700/50">
                        <span className="text-slate-600 dark:text-slate-400">Balance Forward (ยอดยกมา):</span>
                        <span className="font-mono">{formatCurrency(summaryData.balance_forward)}</span>
                      </div>
                      <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-700/50">
                        <span className="text-slate-600 dark:text-slate-400">M.T.D. Sales (ยอดขายเดือนนี้):</span>
                        <span className="font-mono font-semibold">{formatCurrency(summaryData.mtd_sales_invoice)}</span>
                      </div>
                      <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-700/50">
                        <span className="text-slate-600 dark:text-slate-400">M.T.D. Receipt (ยอดรับชำระ):</span>
                        <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                          {formatCurrency(summaryData.mtd_receipt)}
                        </span>
                      </div>
                      <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-700/50">
                        <span className="text-slate-600 dark:text-slate-400">M.T.D. Debit Note (เพิ่มหนี้):</span>
                        <span className="font-mono">{formatCurrency(summaryData.mtd_debit_note)}</span>
                      </div>
                      <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-700/50">
                        <span className="text-slate-600 dark:text-slate-400">M.T.D. Credit Note (ลดหนี้):</span>
                        <span className="font-mono">{formatCurrency(summaryData.mtd_credit_note)}</span>
                      </div>
                      <div className="flex justify-between items-center py-1">
                        <span className="text-slate-600 dark:text-slate-400">M.T.D. Adjustment (ปรับปรุงยอด):</span>
                        <span className="font-mono">{formatCurrency(summaryData.mtd_adjustment)}</span>
                      </div>
                    </div>

                    {/* Right: Cheques & Balances */}
                    <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded border border-slate-200 dark:border-slate-800 space-y-3">
                      <h3 className="font-bold text-slate-700 dark:text-slate-300 pb-1 border-b border-slate-200 dark:border-slate-700">
                        ยอดเช็คและยอดล่วงหน้า (Cheque Balances)
                      </h3>
                      <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-700/50">
                        <span className="text-slate-600 dark:text-slate-400">Post Date Cheque (เช็ครอเรียกเก็บ):</span>
                        <span className="font-mono">{formatCurrency(summaryData.post_date_cheque_bal)}</span>
                      </div>
                      <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-700/50">
                        <span className="text-slate-600 dark:text-slate-400">Unclear Cheque (เช็คยังไม่ผ่าน):</span>
                        <span className="font-mono">{formatCurrency(summaryData.unclear_cheque_bal)}</span>
                      </div>
                      <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-700/50">
                        <span className="text-slate-600 dark:text-slate-400">Cheque Return (เช็คคืน):</span>
                        <span className="font-mono text-red-600 font-semibold">{formatCurrency(summaryData.cheque_return_bal)}</span>
                      </div>
                      <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-700/50">
                        <span className="text-slate-600 dark:text-slate-400">Advance Payment (เงินรับล่วงหน้า):</span>
                        <span className="font-mono">{formatCurrency(summaryData.advance_payment_bal)}</span>
                      </div>
                      <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-700/50">
                        <span className="text-slate-600 dark:text-slate-400">Y.T.D. Sales (ยอดขายสะสมทั้งปี):</span>
                        <span className="font-mono">{formatCurrency(summaryData.ytd_sales_order)}</span>
                      </div>
                      <div className="flex justify-between items-center py-1">
                        <span className="text-slate-600 dark:text-slate-400">Y.T.D. Receipt (ยอดรับชำระสะสมทั้งปี):</span>
                        <span className="font-mono">{formatCurrency(summaryData.ytd_receipt)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-12 text-xs text-slate-400">
                  กรุณาเลือกลูกหนี้จากแท็บ [F1] รายชื่อลูกหนี้
                </div>
              )}
            </div>
          )}

          {/* ──────── TAB 6: AGING (F9 - SCRN04) ──────── */}
          {activeTab === "aging" && (
            <div className="p-6">
              {loadingAging ? (
                <div className="text-center py-12 text-xs text-slate-400">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                  กำลังคำนวณการวิเคราะห์อายุหนี้...
                </div>
              ) : agingData ? (
                <div className="max-w-4xl mx-auto space-y-6">
                  {/* Header */}
                  <div className="border-b border-slate-200 dark:border-slate-800 pb-3 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        <span>A/R Aging Buckets Analysis</span>
                        <span className="font-mono text-xs text-slate-400">(SCRN04)</span>
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        วิเคราะห์อายุหนี้คงค้างแบ่งตามช่วงเวลา (ยังไม่ถึงกำหนด / เกินกำหนดชำระ)
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-500 text-xs">ยอดหนี้รวมทั้งสิ้น:</span>
                      <div className="font-mono font-bold text-lg text-red-600 dark:text-red-400">
                        {formatCurrency(agingData.grand_total)}
                      </div>
                    </div>
                  </div>

                  {/* Matrix Table */}
                  <div className="border border-slate-300 dark:border-slate-700 rounded overflow-hidden">
                    <Table>
                      <TableHeader className="bg-slate-100 dark:bg-slate-800">
                        <TableRow className="h-8">
                          <TableHead className="w-48 text-xs font-bold text-slate-700 dark:text-slate-300">
                            ประเภทเอกสาร
                          </TableHead>
                          <TableHead className="text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                            ยังไม่ถึงกำหนด
                          </TableHead>
                          <TableHead className="text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                            เกิน 1 - 30 วัน
                          </TableHead>
                          <TableHead className="text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                            เกิน 31 - 60 วัน
                          </TableHead>
                          <TableHead className="text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                            เกิน 61 - 90 วัน
                          </TableHead>
                          <TableHead className="text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                            เกิน 90 วันขึ้นไป
                          </TableHead>
                          <TableHead className="text-right text-xs font-bold text-slate-700 dark:text-slate-300">
                            รวมตามประเภท
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {/* Sales Invoices Row */}
                        <TableRow className="h-9 hover:bg-slate-50 text-xs">
                          <TableCell className="font-semibold text-slate-800 dark:text-slate-200">
                            Sales Invoice (ใบกำกับภาษี)
                          </TableCell>
                          <TableCell className="text-center font-mono text-emerald-600">
                            {formatCurrency(agingData.sales_invoice.total_not_yet_due)}
                          </TableCell>
                          <TableCell className="text-center font-mono">
                            {formatCurrency(agingData.sales_invoice.over_due[0] || 0)}
                          </TableCell>
                          <TableCell className="text-center font-mono">
                            {formatCurrency(agingData.sales_invoice.over_due[1] || 0)}
                          </TableCell>
                          <TableCell className="text-center font-mono">
                            {formatCurrency(agingData.sales_invoice.over_due[2] || 0)}
                          </TableCell>
                          <TableCell className="text-center font-mono text-red-600 font-bold">
                            {formatCurrency(agingData.sales_invoice.over_due[3] || 0)}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold">
                            {formatCurrency(
                              agingData.sales_invoice.total_not_yet_due +
                                agingData.sales_invoice.total_over_due
                            )}
                          </TableCell>
                        </TableRow>

                        {/* Cheque Row */}
                        <TableRow className="h-9 hover:bg-slate-50 text-xs">
                          <TableCell className="font-semibold text-slate-800 dark:text-slate-200">
                            Post Date Cheque (เช็ครอเคลียร์)
                          </TableCell>
                          <TableCell className="text-center font-mono text-emerald-600">
                            {formatCurrency(agingData.cheque.total_not_yet_due)}
                          </TableCell>
                          <TableCell className="text-center font-mono">
                            {formatCurrency(agingData.cheque.over_due[0] || 0)}
                          </TableCell>
                          <TableCell className="text-center font-mono">
                            {formatCurrency(agingData.cheque.over_due[1] || 0)}
                          </TableCell>
                          <TableCell className="text-center font-mono">
                            {formatCurrency(agingData.cheque.over_due[2] || 0)}
                          </TableCell>
                          <TableCell className="text-center font-mono text-red-600 font-bold">
                            {formatCurrency(agingData.cheque.over_due[3] || 0)}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold">
                            {formatCurrency(
                              agingData.cheque.total_not_yet_due +
                                agingData.cheque.total_over_due
                            )}
                          </TableCell>
                        </TableRow>

                        {/* Total Row */}
                        <TableRow className="h-10 bg-slate-100 dark:bg-slate-800/90 font-bold text-xs border-t-2 border-slate-300">
                          <TableCell className="text-slate-800 dark:text-slate-100">
                            รวมทุกประเภทเอกสาร
                          </TableCell>
                          <TableCell className="text-center font-mono text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(
                              agingData.sales_invoice.total_not_yet_due +
                                agingData.cheque.total_not_yet_due
                            )}
                          </TableCell>
                          <TableCell className="text-center font-mono">
                            {formatCurrency(
                              (agingData.sales_invoice.over_due[0] || 0) +
                                (agingData.cheque.over_due[0] || 0)
                            )}
                          </TableCell>
                          <TableCell className="text-center font-mono">
                            {formatCurrency(
                              (agingData.sales_invoice.over_due[1] || 0) +
                                (agingData.cheque.over_due[1] || 0)
                            )}
                          </TableCell>
                          <TableCell className="text-center font-mono">
                            {formatCurrency(
                              (agingData.sales_invoice.over_due[2] || 0) +
                                (agingData.cheque.over_due[2] || 0)
                            )}
                          </TableCell>
                          <TableCell className="text-center font-mono text-red-700 dark:text-red-400">
                            {formatCurrency(
                              (agingData.sales_invoice.over_due[3] || 0) +
                                (agingData.cheque.over_due[3] || 0)
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm text-red-700 dark:text-red-400">
                            {formatCurrency(agingData.grand_total)}
                          </TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </div>
                </div>
              ) : (
                <div className="text-center py-12 text-xs text-slate-400">
                  กรุณาเลือกลูกหนี้จากแท็บ [F1] รายชื่อลูกหนี้
                </div>
              )}
            </div>
          )}

          {/* ──────── TAB 7: CHEQUES DUE (F11 - SCRDA06) ──────── */}
          {activeTab === "cheques" && (
            <div>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-100 dark:bg-slate-800/80">
                    <TableRow className="h-8">
                      <TableHead className="w-12 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        ลำดับ
                      </TableHead>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        วันครบกำหนด
                      </TableHead>
                      <TableHead className="w-32 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        เลขที่เช็ค
                      </TableHead>
                      <TableHead className="w-20 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        ธนาคาร
                      </TableHead>
                      <TableHead className="w-32 text-right text-xs font-bold text-slate-700 dark:text-slate-300">
                        ยอดเงินเช็ค
                      </TableHead>
                      <TableHead className="w-36 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        เลขที่เอกสาร
                      </TableHead>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        วันที่เอกสาร
                      </TableHead>
                      <TableHead className="w-24 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        สถานะ
                      </TableHead>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        รหัสลูกหนี้
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingCheques ? (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center py-12 text-xs text-slate-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                          กำลังโหลดทะเบียนเช็คตามวันครบกำหนด...
                        </TableCell>
                      </TableRow>
                    ) : chequesDue.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center py-12 text-xs text-slate-400">
                          ไม่พบข้อมูลเช็คในระบบ
                        </TableCell>
                      </TableRow>
                    ) : (
                      chequesDue.map((it, idx) => (
                        <TableRow
                          key={`${it.cheque_no}-${idx}`}
                          onDoubleClick={() => {
                            setSelectedVoucher(it)
                            setVoucherType("CHEQUE")
                            setVoucherModalOpen(true)
                          }}
                          title="ดับเบิลคลิกเพื่อดูรายละเอียดและพิมพ์เช็ค"
                          className="h-8 py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-xs cursor-pointer select-none"
                        >
                          <TableCell className="text-center text-slate-400 py-1">
                            {idx + 1}
                          </TableCell>
                          <TableCell className="text-center font-mono font-medium py-1">
                            {it.due_date_formatted}
                          </TableCell>
                          <TableCell className="text-center font-mono font-bold text-blue-600 dark:text-blue-400 py-1">
                            {it.cheque_no}
                          </TableCell>
                          <TableCell className="text-center font-mono py-1">
                            {it.bank_code}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold py-1">
                            {formatCurrency(it.cheque_amount)}
                          </TableCell>
                          <TableCell className="text-center font-mono py-1">
                            {it.doc_no}
                          </TableCell>
                          <TableCell className="text-center font-mono py-1">
                            {it.doc_date_formatted}
                          </TableCell>
                          <TableCell className="text-center py-1">
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0.2 bg-blue-50 text-blue-700 border-blue-200"
                            >
                              {it.status_code || "Normal"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-center font-mono text-red-700 dark:text-red-400 py-1">
                            {it.customer_code}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Single-Line Sticky Footer */}
              <div className="bg-slate-100 dark:bg-slate-800/90 border-t border-slate-300 dark:border-slate-700 px-4 py-2.5 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  รวมเช็คตามวันครบกำหนด: {chequesDue.length} ฉบับ
                </span>
                <div>
                  <span className="text-slate-500 mr-2">ยอดเงินเช็ครวม:</span>
                  <strong className="font-mono text-emerald-600 dark:text-emerald-400 text-sm">
                    {formatCurrency(chequesTotal)}
                  </strong>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* ── 5. AS/400 Function Keys Bar ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded px-4 py-2 flex flex-wrap items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              F1=ค้นหาลูกหนี้
            </span>
            <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              F5=ข้อมูลทั่วไป
            </span>
            <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              F6=หนี้คงค้าง
            </span>
            <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              F7=สเตทเมนท์
            </span>
            <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              F8=สรุปยอดลูกหนี้
            </span>
            <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              F9=อายุหนี้
            </span>
            <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              F11=เช็ครับตามครบกำหนด
            </span>
            <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              F12=รีเฟรช
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-[11px] text-slate-400">
              IBM AS/400 (iSeries) ISZLIB/ARSRC/ARQ110 Modernized
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push("/ar")}
              className="h-7 text-xs text-slate-600 dark:text-slate-300 border-slate-300 hover:bg-slate-100"
            >
              ออก (F3)
            </Button>
          </div>
        </div>

        {/* ── 6. Modals (Customer Lookup & Voucher Detail) ── */}
        <CustomerLookupModal
          open={customerLookupOpen}
          onOpenChange={setCustomerLookupOpen}
          onSelect={(cust: CustomerLookupItem) => {
            const found = customers.find((c) => c.customer_code === cust.customer_code)
            if (found) {
              handleSelectCustomer(found)
            } else {
              const item: CustomerItem = {
                status: cust.status || "A",
                customer_code: cust.customer_code,
                thai_name: cust.customer_name,
                eng_name: cust.customer_eng_name || "",
                address1: "",
                address2: "",
                region_code: "",
                area_code: "",
                sub_area_code: "",
                amphur_code: "",
                customer_type: cust.customer_type || "01",
                detailer_code: "",
                contact_person: "",
                currency_code: "THB",
                order_type: "01",
                start_date: 0,
                start_date_formatted: "-",
                full_address: "-",
              }
              handleSelectCustomer(item)
            }
            setActiveTab("fix_info")
          }}
        />

        <ArVoucherModal
          open={voucherModalOpen}
          onOpenChange={setVoucherModalOpen}
          voucherType={voucherType}
          data={selectedVoucher}
          programCode="ARQ110C"
        />

      </div>
    </div>
  )
}
