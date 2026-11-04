"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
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
  DialogDescription,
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
  Trash2,
  FileText,
  Building2,
  Check,
  Eye,
  AlertCircle,
  ArrowLeft,
  Ban,
  Calculator,
  Package,
  Receipt,
} from "lucide-react"
import { formatCurrency, formatDocNo, cn, as400SortCompare, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { printElement } from "@/lib/print-utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

// AGENTS.md Rule: PAGE_SIZE = 10 according to AS/400 screen standard
const PAGE_SIZE = 10

function getTodayAS400Date(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

function getFirstDayOfMonthAS400Date(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}

interface MasterCreditNoteRow {
  status: string
  doc_code: string
  doc_no: string
  doc_date: number
  due_date: number
  customer_code: string
  customer_name: string
  before_vat?: number
  vat_amount?: number
  total_amount: number
  balance_amount: number
  department_code: string | null
  currency_code: string
  doc_date_formatted: string
  due_date_formatted: string
  doc_name: string
  ref_doc_no?: string
  ref_doc_code?: string
  action_type?: string
  notes?: string
  can_cancel?: boolean
}

interface CustomerLookup {
  customer_code: string
  customer_name: string
  address1?: string
  address2?: string
  credit_days?: number
}

interface ProductLookup {
  item_code: string
  item_name: string
  unit_price: number
  warehouse?: string
}

interface CreditNoteLineItem {
  id: string
  product_code: string
  product_name: string
  warehouse: string
  ref_inv_no: string
  original_qty: number
  return_qty: number
  original_price: number
  unit_price: number
  adjust_amount: number
  note?: string
}

interface InvoiceAllocationItem {
  invoice_no: string
  invoice_code: string
  invoice_date: number
  invoice_date_formatted: string
  before_balance: number
  adjust_amount: number
  after_balance: number
}

interface ReferenceInvoiceRow {
  status: string
  doc_code: string
  doc_no: string
  doc_date: number
  due_date: number
  customer_code: string
  customer_name: string
  total_amount: number
  balance_amount: number
  department_code: string | null
  doc_date_formatted: string
  due_date_formatted: string
  doc_name: string
}

const COMMON_REASONS = [
  "สินค้าชำรุดเสียหายระหว่างขนส่ง",
  "คำนวณราคาสินค้าผิดพลาดสูงกว่าจริง",
  "ส่งมอบสินค้าไม่ครบตามจำนวนที่ระบุ",
  "ลูกค้ายกเลิกคำสั่งซื้อเนื่องจากส่งมอบล่าช้า",
  "สินค้าไม่ตรงตามคุณลักษณะหรือสเปกที่ตกลง",
  "ส่วนลดการค้าหรือเงินคืนตามเงื่อนไขพิเศษ",
]

export default function ARM150CPage() {
  const router = useRouter()

  // Gold Standard In-Page Switching: "list" | "form"
  const [viewMode, setViewMode] = useState<"list" | "form">("list")
  const [formMode, setFormMode] = useState<"create" | "view">("create")

  // State: Master List & 2-Row Filter Bar
  const [invoices, setInvoices] = useState<MasterCreditNoteRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [companyFilter, setCompanyFilter] = useState("99")
  const [branchFilter, setBranchFilter] = useState("00")
  const [depFilter, setDepFilter] = useState("ALL")
  const [docTypeFilter, setDocTypeFilter] = useState("ALL") // ALL | CREDIT_ONLY | DEBIT_ONLY
  const [dateFrom, setDateFrom] = useState(getFirstDayOfMonthAS400Date)
  const [dateTo, setDateTo] = useState(getTodayAS400Date)
  const [statusFilter, setStatusFilter] = useState("ALL") // ALL | A | I
  const [actionMode, setActionMode] = useState<"ALL" | "REPRINT" | "CANCEL">("ALL")
  const [searchTerm, setSearchTerm] = useState("")

  const [currentPage, setCurrentPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // State: Form Fields (SCRN02 / SCRN04 / SCRDA1 / SCRDA2)
  const [formLoading, setFormLoading] = useState(false)
  const [savingNew, setSavingNew] = useState(false)
  const [cancellingDoc, setCancellingDoc] = useState(false)

  const [wDocType, setWDocType] = useState<"15" | "13">("15") // 15=Credit Note, 13=Debit Note
  const [wAction, setWAction] = useState<"3" | "1" | "4">("3") // 3=Goods Return, 1=Price Adj, 4=Cancel Inv
  const [wDocCode, setWDocCode] = useState("153")
  const [wDocNo, setWDocNo] = useState("")
  const [wDocStatus, setWDocStatus] = useState<"A" | "I">("A")
  const [wCanCancel, setWCanCancel] = useState(true)
  const [wRefDocNo, setWRefDocNo] = useState("")
  const [wRefDocBalance, setWRefDocBalance] = useState(0)
  const [wCustomerCode, setWCustomerCode] = useState("")
  const [wCustomerName, setWCustomerName] = useState("")
  const [wCustomerAddress, setWCustomerAddress] = useState("")
  const [wProcessDate, setWProcessDate] = useState("31/10/26")
  const [wPeriodGL, setWPeriodGL] = useState("10/26")
  const [wDepartment, setWDepartment] = useState("62")
  const [wWarehouse, setWWarehouse] = useState("MKS")
  const [wVatStatus, setWVatStatus] = useState<"Y" | "N">("Y")
  const [wVatPct, setWVatPct] = useState(7.0)
  const [wVatType, setWVatType] = useState<"E" | "I">("E") // E=Excluded, I=Included
  const [wNote1, setWNote1] = useState("")
  const [wNote2, setWNote2] = useState("")
  const [wNote3, setWNote3] = useState("")
  const [wLineItems, setWLineItems] = useState<CreditNoteLineItem[]>([])
  const [wAllocations, setWAllocations] = useState<InvoiceAllocationItem[]>([])

  // Print Modal (ARM150P)
  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState("ยกเลิกเอกสารตามคำขอผู้ใช้งาน")

  // Lookups State
  const [customerModalOpen, setCustomerModalOpen] = useState(false)
  const [customerSearch, setCustomerSearch] = useState("")
  const [customers, setCustomers] = useState<CustomerLookup[]>([])
  const [customersLoading, setCustomersLoading] = useState(false)

  const [invoiceLookupOpen, setInvoiceLookupOpen] = useState(false)
  const [invoiceLookupSearch, setInvoiceLookupSearch] = useState("")
  const [lookupInvoices, setLookupInvoices] = useState<ReferenceInvoiceRow[]>([])
  const [lookupInvoicesLoading, setLookupInvoicesLoading] = useState(false)

  const [productModalOpen, setProductModalOpen] = useState(false)
  const [productSearch, setProductSearch] = useState("")
  const [products, setProducts] = useState<ProductLookup[]>([])
  const [productsLoading, setProductsLoading] = useState(false)
  const [activeLineIndexForProduct, setActiveLineIndexForProduct] = useState<number | null>(null)

  // 1. Fetch Master List (Credit / Debit Notes from BIKAM2 & BIKAM1)
  const fetchInvoices = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const url = new URL("/api/v1/general-sales/credit-notes", window.location.origin)
      url.searchParams.set("limit", "500")
      url.searchParams.set("company_code", companyFilter)
      url.searchParams.set("branch_code", branchFilter)
      if (depFilter !== "ALL") {
        url.searchParams.set("department_code", depFilter)
      }
      url.searchParams.set("doc_type", docTypeFilter)
      if (statusFilter !== "ALL") {
        url.searchParams.set("status", statusFilter)
      }
      if (dateFrom.trim()) {
        url.searchParams.set("date_from", dateFrom.trim())
      }
      if (dateTo.trim()) {
        url.searchParams.set("date_to", dateTo.trim())
      }
      if (searchTerm.trim()) {
        url.searchParams.set("search", searchTerm.trim())
      }

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการใบลดหนี้/ใบเพิ่มหนี้ได้")
      const data = await res.json()
      setInvoices(data.items || [])
    } catch (err: unknown) {
      console.error(err)
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
      setInvoices([])
    } finally {
      setLoading(false)
    }
  }, [companyFilter, branchFilter, depFilter, docTypeFilter, statusFilter, dateFrom, dateTo, searchTerm])

  useEffect(() => {
    fetchInvoices()
  }, [fetchInvoices])

  useEffect(() => {
    setCurrentPage(1)
    setSelectedRowIndex(null)
  }, [searchTerm, docTypeFilter, statusFilter, actionMode, depFilter, dateFrom, dateTo])

  // Fetch Next Running Number from BIKNB1
  const fetchNextDocNo = useCallback(async (dtype: "15" | "13", act: "3" | "1" | "4", procDate: string) => {
    const code = `${dtype}${act}`
    const validCode = ["151", "153", "154", "131", "133"].includes(code)
      ? code
      : dtype === "15"
      ? "153"
      : "131"
    setWDocCode(validCode)
    try {
      const url = new URL("/api/v1/general-sales/next-doc-no", window.location.origin)
      url.searchParams.set("doc_code", validCode)
      url.searchParams.set("company_code", companyFilter)
      url.searchParams.set("branch_code", branchFilter)
      if (procDate.trim()) {
        url.searchParams.set("doc_date", procDate.trim())
      }
      const res = await fetch(url.toString())
      if (res.ok) {
        const data = await res.json()
        if (data.next_doc_no) {
          setWDocNo(String(data.next_doc_no))
        }
      }
    } catch (e) {
      console.error("Failed to fetch next doc no from BIKNB1", e)
    }
  }, [companyFilter, branchFilter])

  // Fetch Customer's Open Tax Invoices for SCRDA2 Allocation Table
  const fetchCustomerOpenInvoices = useCallback(async (cno: string, preferredRefDoc?: string, targetTotal?: number) => {
    if (!cno.trim()) {
      setWAllocations([])
      return
    }
    try {
      const url = new URL("/api/v1/general-sales/customer-open-invoices", window.location.origin)
      url.searchParams.set("customer_code", cno.trim())
      url.searchParams.set("company_code", companyFilter)
      url.searchParams.set("branch_code", branchFilter)
      const res = await fetch(url.toString())
      if (res.ok) {
        const openInvs: any[] = await res.json()
        const mapped: InvoiceAllocationItem[] = openInvs.map((inv) => {
          const beforeBal = Number(inv.before_balance || inv.original_amount || 0)
          const isPreferred = preferredRefDoc && inv.doc_no.trim() === preferredRefDoc.trim()
          const adj = isPreferred && targetTotal ? Math.min(beforeBal, targetTotal) : 0
          return {
            invoice_no: inv.doc_no,
            invoice_code: inv.doc_code || "175",
            invoice_date: Number(inv.doc_date || 261031),
            invoice_date_formatted: inv.doc_date_formatted || "31/10/26",
            before_balance: beforeBal,
            adjust_amount: adj,
            after_balance: Math.max(0, beforeBal - adj),
          }
        })
        setWAllocations(mapped)
      }
    } catch (e) {
      console.error("Failed to load customer open invoices for SCRDA2", e)
    }
  }, [companyFilter, branchFilter])

  // Fetch Lookups
  const fetchCustomers = useCallback(async () => {
    setCustomersLoading(true)
    try {
      const url = new URL("/api/v1/customers", window.location.origin)
      url.searchParams.set("limit", "100")
      if (customerSearch.trim()) {
        url.searchParams.set("search", customerSearch.trim())
      }
      const res = await fetch(url.toString())
      if (res.ok) {
        const data = await res.json()
        setCustomers(data.items || [])
      }
    } catch (e) {
      console.error("Failed to load customers", e)
    } finally {
      setCustomersLoading(false)
    }
  }, [customerSearch])

  const fetchLookupInvoices = useCallback(async () => {
    setLookupInvoicesLoading(true)
    try {
      const url = new URL("/api/v1/general-sales/invoices", window.location.origin)
      url.searchParams.set("limit", "100")
      if (wCustomerCode.trim()) {
        url.searchParams.set("search", wCustomerCode.trim())
      } else if (invoiceLookupSearch.trim()) {
        url.searchParams.set("search", invoiceLookupSearch.trim())
      }
      const res = await fetch(url.toString())
      if (res.ok) {
        const data = await res.json()
        setLookupInvoices(data.items || [])
      }
    } catch (e) {
      console.error("Failed to load sales tax invoices", e)
    } finally {
      setLookupInvoicesLoading(false)
    }
  }, [invoiceLookupSearch, wCustomerCode])

  const fetchProducts = useCallback(async () => {
    setProductsLoading(true)
    try {
      const res = await fetch("/api/v1/general-sales/lookups/products?limit=200")
      if (res.ok) {
        const data = await res.json()
        setProducts(data)
      }
    } catch (e) {
      console.error("Failed to load products lookup", e)
    } finally {
      setProductsLoading(false)
    }
  }, [])

  // 2. Open Detail in Full-Width Form Mode (F1 / Double-Click)
  const handleOpenDetail = async (row: MasterCreditNoteRow, openPrintImmediately = false) => {
    setFormMode("view")
    setViewMode("form")
    setFormLoading(true)

    try {
      const res = await fetch(`/api/v1/general-sales/credit-notes/${encodeURIComponent(row.doc_no)}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลใบลดหนี้/เพิ่มหนี้ได้")
      const data = await res.json()

      const dCode = String(data.doc_code || row.doc_code || "153")
      const isDebit = dCode.startsWith("13") || row.action_type === "D"
      const actChar = dCode.length === 3 ? dCode[2] : "3"

      setWDocType(isDebit ? "13" : "15")
      setWAction((["1", "3", "4"].includes(actChar) ? actChar : "3") as "1" | "3" | "4")
      setWDocCode(dCode)
      setWDocNo(data.doc_no || row.doc_no)
      setWDocStatus(data.status === "I" ? "I" : "A")
      setWCanCancel(Boolean(data.can_cancel))
      setWProcessDate(data.doc_date_formatted || row.doc_date_formatted || "31/10/26")
      setWPeriodGL("10/26")
      setWDepartment(data.department_code || row.department_code || "62")
      setWCustomerCode(data.customer_code || row.customer_code || "")
      setWCustomerName(data.customer_name || row.customer_name || "")
      setWCustomerAddress("")
      setWRefDocNo(row.ref_doc_no || (data.allocations?.[0]?.invoice_no ?? ""))
      setWNote1(data.note1 || row.notes || "")
      setWNote2(data.note2 || "")
      setWNote3(data.note3 || "")
      setWVatStatus("Y")
      setWVatPct(7.0)
      setWVatType("E")

      const items: any[] = data.items || []
      setWLineItems(
        items.map((it, idx) => ({
          id: `vline-${idx + 1}`,
          product_code: it.product_code || "CN-ADJ",
          product_name: it.product_name || row.doc_name,
          warehouse: it.warehouse || "MKS",
          ref_inv_no: it.ref_inv_no || row.ref_doc_no || "",
          original_qty: Number(it.return_qty || 1),
          return_qty: Number(it.return_qty || 1),
          original_price: Number(it.unit_price || 0),
          unit_price: Number(it.unit_price || 0),
          adjust_amount: Number(it.adjust_amount || 0),
          note: it.note || "",
        }))
      )

      const allocs: any[] = data.allocations || []
      setWAllocations(
        allocs.map((a) => ({
          invoice_no: a.invoice_no,
          invoice_code: a.invoice_code || "175",
          invoice_date: Number(a.invoice_date || 0),
          invoice_date_formatted: a.invoice_date_formatted || "-",
          before_balance: Number(a.before_balance || 0),
          adjust_amount: Number(a.adjust_amount || 0),
          after_balance: Number(a.after_balance || 0),
        }))
      )

      if (openPrintImmediately) {
        setTimeout(() => setPrintModalOpen(true), 150)
      }
    } catch (err) {
      console.error(err)
      setWDocNo(row.doc_no)
      setWDocCode(row.doc_code)
      setWDocStatus(row.status === "I" ? "I" : "A")
      setWCanCancel(row.status === "A")
      setWCustomerCode(row.customer_code)
      setWCustomerName(row.customer_name)
      setWProcessDate(row.doc_date_formatted || "31/10/26")
      setWRefDocNo(row.ref_doc_no || "")
      setWNote1(row.notes || "")
      const preVat = row.before_vat || Math.round((Math.abs(row.total_amount) / 1.07) * 100) / 100
      setWLineItems([
        {
          id: "fallback-1",
          product_code: "CN-ADJ",
          product_name: row.doc_name,
          warehouse: "MKS",
          ref_inv_no: row.ref_doc_no || "",
          original_qty: 1,
          return_qty: 1,
          original_price: preVat,
          unit_price: preVat,
          adjust_amount: preVat,
        },
      ])
      setWAllocations(
        row.ref_doc_no
          ? [
              {
                invoice_no: row.ref_doc_no,
                invoice_code: row.ref_doc_code || "175",
                invoice_date: row.doc_date,
                invoice_date_formatted: row.doc_date_formatted,
                before_balance: Math.abs(row.total_amount),
                adjust_amount: Math.abs(row.total_amount),
                after_balance: 0,
              },
            ]
          : []
      )
    } finally {
      setFormLoading(false)
    }
  }

  // 3. Open Create Form in Full-Width Mode (F6)
  const handleOpenCreateForm = () => {
    setFormMode("create")
    setViewMode("form")
    setWDocType("15")
    setWAction("3")
    setWDocCode("153")
    setWDocStatus("A")
    setWCanCancel(false)
    setWRefDocNo("")
    setWRefDocBalance(0)
    setWCustomerCode("")
    setWCustomerName("")
    setWCustomerAddress("")
    setWProcessDate("31/10/26")
    setWPeriodGL("10/26")
    setWDepartment("62")
    setWWarehouse("MKS")
    setWVatStatus("Y")
    setWVatPct(7.0)
    setWVatType("E")
    setWNote1("สินค้าชำรุดเสียหายระหว่างขนส่ง")
    setWNote2("")
    setWNote3("")
    setWLineItems([
      {
        id: `line-${Date.now()}-1`,
        product_code: "",
        product_name: "",
        warehouse: "MKS",
        ref_inv_no: "",
        original_qty: 1,
        return_qty: 1,
        original_price: 0,
        unit_price: 0,
        adjust_amount: 0,
      },
    ])
    setWAllocations([])
    fetchNextDocNo("15", "3", "31/10/26")
    fetchCustomers()
    fetchProducts()
  }

  // Handle DocType / Action change in Create Mode
  const handleChangeDocTypeOrAction = (newType: "15" | "13", newAct: "3" | "1" | "4") => {
    setWDocType(newType)
    setWAction(newAct)
    if (formMode === "create") {
      fetchNextDocNo(newType, newAct, wProcessDate)
    }
  }

  // Line Items Handlers (SCRDA1)
  const handleLineItemChange = (
    index: number,
    field: keyof CreditNoteLineItem,
    value: any
  ) => {
    setWLineItems((prev) => {
      const next = [...prev]
      const row = { ...next[index], [field]: value }

      if (field === "return_qty" || field === "unit_price") {
        const rq = field === "return_qty" ? Number(value) || 0 : row.return_qty
        const up = field === "unit_price" ? Number(value) || 0 : row.unit_price
        row.adjust_amount = Math.round(Math.max(0, rq * up) * 100) / 100
      }

      next[index] = row
      return next
    })
  }

  const handleAddLineItem = () => {
    setWLineItems((prev) => [
      ...prev,
      {
        id: `wline-${Date.now()}-${prev.length + 1}`,
        product_code: "",
        product_name: "",
        warehouse: wWarehouse,
        ref_inv_no: wRefDocNo,
        original_qty: 1,
        return_qty: 1,
        original_price: 0,
        unit_price: 0,
        adjust_amount: 0,
      },
    ])
  }

  const handleRemoveLineItem = (index: number) => {
    if (wLineItems.length <= 1) return
    setWLineItems((prev) => prev.filter((_, i) => i !== index))
  }

  // Allocation Change Handler (SCRDA2)
  const handleAllocationChange = (index: number, adjustVal: number) => {
    setWAllocations((prev) => {
      const next = [...prev]
      const row = { ...next[index] }
      const cleanAdj = Math.max(0, Number(adjustVal) || 0)
      row.adjust_amount = cleanAdj
      row.after_balance =
        wDocType === "15"
          ? Math.max(0, Math.round((row.before_balance - cleanAdj) * 100) / 100)
          : Math.round((row.before_balance + cleanAdj) * 100) / 100
      next[index] = row
      return next
    })
  }

  // Calculations for Subtotal, VAT, Total Net
  const formSubtotal = useMemo(() => {
    return Math.round(
      wLineItems.reduce((acc, it) => acc + (Number(it.adjust_amount) || 0), 0) * 100
    ) / 100
  }, [wLineItems])

  const formVat = useMemo(() => {
    if (wVatStatus !== "Y") return 0
    if (wVatType === "I") {
      return Math.round(formSubtotal * (wVatPct / (100.0 + wVatPct)) * 100) / 100
    }
    return Math.round(formSubtotal * (wVatPct / 100.0) * 100) / 100
  }, [formSubtotal, wVatStatus, wVatType, wVatPct])

  const formTotalAmount = useMemo(() => {
    if (wVatStatus !== "Y" || wVatType === "I") return formSubtotal
    return Math.round((formSubtotal + formVat) * 100) / 100
  }, [formSubtotal, formVat, wVatStatus, wVatType])

  const totalAllocatedAmount = useMemo(() => {
    return Math.round(
      wAllocations.reduce((acc, a) => acc + (Number(a.adjust_amount) || 0), 0) * 100
    ) / 100
  }, [wAllocations])

  // Auto-allocate net total across customer's open invoices (SCRDA2 helper)
  const handleAutoAllocateToOpenInvoices = () => {
    let remaining = formTotalAmount
    setWAllocations((prev) =>
      prev.map((row) => {
        if (remaining <= 0) {
          return {
            ...row,
            adjust_amount: 0,
            after_balance: row.before_balance,
          }
        }
        const alloc =
          wDocType === "15"
            ? Math.min(row.before_balance, remaining)
            : remaining
        remaining = Math.max(0, Math.round((remaining - alloc) * 100) / 100)
        return {
          ...row,
          adjust_amount: alloc,
          after_balance:
            wDocType === "15"
              ? Math.max(0, Math.round((row.before_balance - alloc) * 100) / 100)
              : Math.round((row.before_balance + alloc) * 100) / 100,
        }
      })
    )
  }

  // 2-Way Lookups: Driver Key Auto-lookup & Auto-fill
  const handleLookupRefInvoice = async (docNo: string) => {
    if (!docNo.trim()) return
    try {
      const res = await fetch(`/api/v1/general-sales/invoices/${encodeURIComponent(docNo.trim())}`)
      if (res.ok) {
        const data = await res.json()
        const header = data.header
        let cno = wCustomerCode
        if (header) {
          const resolvedDocNo = header.DNOAM1 || header.doc_no || docNo.trim()
          setWRefDocNo(resolvedDocNo)
          setWRefDocBalance(Number(header.balance_amount ?? header.total_amount ?? 0))
          if (header.customer_code || header.CNOAM1) {
            cno = (header.customer_code || header.CNOAM1).trim()
            setWCustomerCode(cno)
          }
          if (header.customer_name) {
            setWCustomerName(header.customer_name)
          }
          if (header.department_code || header.DEPAM1) {
            setWDepartment(header.department_code || header.DEPAM1)
          }
          setWCustomerAddress(
            `${header.customer_address1 || ""} ${header.customer_address2 || ""}`.trim()
          )
        }
        const items: any[] = data.items || []
        let calcNet = Number(header?.total_amount || 0)
        if (items.length > 0) {
          setWLineItems(
            items.map((it, idx) => ({
              id: `wline-ref-${idx + 1}`,
              product_code: it.product_code,
              product_name: it.product_name,
              warehouse: it.warehouse || "MKS",
              ref_inv_no: docNo.trim(),
              original_qty: Number(it.shipped_qty || 1),
              return_qty: Number(it.shipped_qty || 1),
              original_price: Number(it.unit_price || 0),
              unit_price: Number(it.unit_price || 0),
              adjust_amount: Number(it.total_amount || 0),
            }))
          )
          const sub = items.reduce((s, i) => s + Number(i.total_amount || 0), 0)
          calcNet = Math.round(sub * 1.07 * 100) / 100
        }
        if (cno) {
          await fetchCustomerOpenInvoices(cno, docNo.trim(), calcNet)
        }
      }
    } catch (e) {
      console.error("Could not fetch referenced invoice items", e)
    }
  }

  const handleLookupCustomerCode = async (code: string) => {
    if (!code.trim()) return
    try {
      const res = await fetch(`/api/v1/customers?search=${encodeURIComponent(code.trim())}&limit=5`)
      if (res.ok) {
        const data = await res.json()
        const found =
          (data.items || []).find((c: CustomerLookup) => c.customer_code.trim() === code.trim()) ||
          data.items?.[0]
        if (found) {
          setWCustomerName(found.customer_name)
          setWCustomerAddress(`${found.address1 || ""} ${found.address2 || ""}`.trim())
          await fetchCustomerOpenInvoices(found.customer_code, wRefDocNo, formTotalAmount)
        }
      }
    } catch (e) {
      console.error("Lookup customer failed", e)
    }
  }

  // Select Reference Invoice from Modal
  const handleSelectInvoice = async (inv: ReferenceInvoiceRow) => {
    setWRefDocNo(inv.doc_no)
    setWRefDocBalance(inv.balance_amount || inv.total_amount)
    setWCustomerCode(inv.customer_code)
    setWCustomerName(inv.customer_name)
    setWDepartment(inv.department_code || "62")
    setInvoiceLookupOpen(false)
    await handleLookupRefInvoice(inv.doc_no)
  }

  // Select Customer from Modal
  const handleSelectCustomer = async (c: CustomerLookup) => {
    setWCustomerCode(c.customer_code)
    setWCustomerName(c.customer_name)
    setWCustomerAddress(`${c.address1 || ""} ${c.address2 || ""}`.trim())
    setCustomerModalOpen(false)
    await fetchCustomerOpenInvoices(c.customer_code, wRefDocNo, formTotalAmount)
  }

  // Select Product from Modal
  const handleSelectProduct = (p: ProductLookup) => {
    if (activeLineIndexForProduct === null) return
    const idx = activeLineIndexForProduct

    setWLineItems((prev) => {
      const next = [...prev]
      next[idx] = {
        ...next[idx],
        product_code: p.item_code,
        product_name: p.item_name,
        unit_price: p.unit_price || 0,
        original_price: p.unit_price || 0,
        adjust_amount: Math.max(0, next[idx].return_qty * (p.unit_price || 0)),
      }
      return next
    })

    setProductModalOpen(false)
    setActiveLineIndexForProduct(null)
  }

  // Save New Debit / Credit Note (F10)
  const handleSaveNewCreditNote = async () => {
    if (!wCustomerCode.trim()) {
      alert("กรุณาระบุรหัสลูกค้าก่อนบันทึก")
      return
    }

    const validItems = wLineItems.filter((i) => i.product_code.trim() && i.return_qty > 0)
    if (validItems.length === 0) {
      alert("กรุณาระบุรหัสสินค้าและจำนวนอย่างน้อย 1 รายการในตารางสินค้า (SCRDA1)")
      return
    }

    setSavingNew(true)
    try {
      const activeAllocations = wAllocations
        .filter((a) => a.invoice_no.trim() && Number(a.adjust_amount) > 0)
        .map((a) => ({
          invoice_no: a.invoice_no.trim(),
          invoice_code: a.invoice_code || "175",
          invoice_date: a.invoice_date,
          before_balance: Number(a.before_balance),
          adjust_amount: Number(a.adjust_amount),
        }))

      const payload = {
        doc_type: wDocType,
        action: wAction,
        doc_no: wDocNo.trim() || undefined,
        ref_doc_no: wRefDocNo.trim() || (activeAllocations[0]?.invoice_no ?? undefined),
        company_code: companyFilter,
        branch_code: branchFilter,
        customer_code: wCustomerCode.trim(),
        process_date: wProcessDate,
        period_gl: wPeriodGL,
        department_code: wDepartment,
        warehouse: wWarehouse,
        vat_status: wVatStatus,
        vat_pct: wVatPct,
        vat_type: wVatType,
        note1: wNote1.trim() || undefined,
        note2: wNote2.trim() || undefined,
        note3: wNote3.trim() || undefined,
        items: validItems.map((it, idx) => ({
          seq_no: idx + 1,
          product_code: it.product_code.trim(),
          warehouse: it.warehouse || wWarehouse,
          ref_inv_no: it.ref_inv_no || wRefDocNo.trim() || undefined,
          original_qty: Number(it.original_qty),
          return_qty: Number(it.return_qty),
          original_price: Number(it.original_price),
          unit_price: Number(it.unit_price),
          adjust_amount: Number(it.adjust_amount),
        })),
        allocations: activeAllocations,
      }

      const res = await fetch("/api/v1/general-sales/credit-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const errJson = await res.json()
        throw new Error(errJson.detail || "บันทึกเอกสารไม่สำเร็จ")
      }

      const resData = await res.json()
      await fetchInvoices()

      // Switch to view mode for the newly created Credit/Debit Note
      await handleOpenDetail({
        status: "A",
        doc_code: resData.doc_code || wDocCode,
        doc_no: resData.doc_no,
        doc_date: 261031,
        due_date: 261031,
        customer_code: wCustomerCode,
        customer_name: wCustomerName,
        total_amount: Math.abs(resData.total_amount || formTotalAmount),
        balance_amount: 0,
        department_code: wDepartment,
        currency_code: "THB",
        doc_date_formatted: wProcessDate,
        due_date_formatted: wProcessDate,
        doc_name:
          wDocType === "15"
            ? "ใบลดหนี้รับคืนสินค้า/บริการ (Credit Note)"
            : "ใบเพิ่มหนี้ (Debit Note)",
        ref_doc_no: wRefDocNo,
      })
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSavingNew(false)
    }
  }

  // Cancel Credit / Debit Note (F4)
  const handleCancelCreditNote = async () => {
    if (!wDocNo) return
    setCancellingDoc(true)
    try {
      const res = await fetch(
        `/api/v1/general-sales/credit-notes/${encodeURIComponent(wDocNo)}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cancel_reason: cancelReason || "ยกเลิกใบลดหนี้/เพิ่มหนี้ตามคำขอ",
            user_id: "ADMIN",
          }),
        }
      )
      if (!res.ok) {
        const errData = await res.json()
        throw new Error(errData.detail || "ไม่สามารถยกเลิกเอกสารได้")
      }
      setCancelConfirmOpen(false)
      await fetchInvoices()
      setWDocStatus("I")
      setWCanCancel(false)
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการยกเลิกเอกสาร")
    } finally {
      setCancellingDoc(false)
    }
  }

  // Print Voucher handler (ARM150P)
  const handlePrintVoucher = () => {
    const docNo = wDocNo || "ARM150"
    const docTitle = wDocType === "15" ? "ใบลดหนี้_ใบกำกับภาษี" : "ใบเพิ่มหนี้_ใบกำกับภาษี"
    printElement("printable-area-arm150", `${docTitle}_เลขที่_${docNo}`)
  }

  // Sorted & Filtered Master Rows
  const filteredInvoices = useMemo(() => {
    let result = [...invoices]

    if (actionMode === "CANCEL") {
      result = result.filter((r) => r.status === "A")
    }

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim()
      result = result.filter(
        (row) =>
          row.doc_no.toLowerCase().includes(q) ||
          row.customer_code.toLowerCase().includes(q) ||
          (row.customer_name && row.customer_name.toLowerCase().includes(q)) ||
          (row.ref_doc_no && row.ref_doc_no.toLowerCase().includes(q))
      )
    }

    return result.sort((a, b) => {
      if (b.doc_date !== a.doc_date) return b.doc_date - a.doc_date
      return as400SortCompare(b.doc_no, a.doc_no)
    })
  }, [invoices, searchTerm, actionMode])

  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / PAGE_SIZE))
  const paginatedInvoices = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return filteredInvoices.slice(start, start + PAGE_SIZE)
  }, [filteredInvoices, currentPage])

  // Summary Totals
  const totalAmountSum = useMemo(() => {
    return filteredInvoices.reduce((acc, row) => acc + Math.abs(Number(row.total_amount) || 0), 0)
  }, [filteredInvoices])

  const summaryCounts = useMemo(() => {
    let creditCount = 0
    let debitCount = 0
    filteredInvoices.forEach((inv) => {
      const isDebit = inv.action_type === "D" || inv.doc_code.startsWith("13")
      if (isDebit) debitCount++
      else creditCount++
    })
    return { creditCount, debitCount }
  }, [filteredInvoices])

  // Export to Excel
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "ARM150C",
      reportTitle: "ผังงาน-ใบลดหนี้/เพิ่มหนี้ตามใบกำกับภาษี (ARM150C)",
      params: {
        "บริษัท": "99 — บ.ระยองอีซูซุเซลส์ จก.",
        "สาขา": "00 — สำนักงานใหญ่",
        "ประเภทเอกสาร": docTypeFilter,
        "ค้นหา": searchTerm || "-",
      },
      headers: [
        "ลำดับ",
        "สถานะ",
        "ประเภทเอกสาร",
        "เลขที่เอกสาร",
        "วันที่",
        "ใบกำกับอ้างอิง",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "ก่อนภาษี",
        "หลังภาษี (สุทธิ)",
      ],
      rows: filteredInvoices.map((i, idx) => {
        const tot = Math.abs(Number(i.total_amount) || 0)
        const pre = i.before_vat ?? Math.round((tot / 1.07) * 100) / 100
        return [
          idx + 1,
          i.status === "A" ? "ปกติ" : "ยกเลิก",
          i.doc_name,
          i.doc_no,
          i.doc_date_formatted || "-",
          i.ref_doc_no || "-",
          i.customer_code,
          i.customer_name || "-",
          pre,
          tot,
        ]
      }),
      summary: {
        "จำนวนเอกสารทั้งหมด": `${filteredInvoices.length} รายการ`,
        "ใบลดหนี้": `${summaryCounts.creditCount} รายการ`,
        "ใบเพิ่มหนี้": `${summaryCounts.debitCount} รายการ`,
        "ยอดเงินสุทธิรวม": totalAmountSum,
      },
    })
  }

  // Keyboard Shortcuts (F1, F2, F3, F4, F5, F6, F10)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        if (viewMode === "list") {
          if (selectedRowIndex !== null && paginatedInvoices[selectedRowIndex]) {
            handleOpenDetail(paginatedInvoices[selectedRowIndex])
          } else if (paginatedInvoices.length > 0) {
            handleOpenDetail(paginatedInvoices[0])
          }
        }
      } else if (e.key === "F2") {
        e.preventDefault()
        if (viewMode === "form") {
          setPrintModalOpen(true)
        } else if (selectedRowIndex !== null && paginatedInvoices[selectedRowIndex]) {
          handleOpenDetail(paginatedInvoices[selectedRowIndex], true)
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        if (printModalOpen) setPrintModalOpen(false)
        else if (cancelConfirmOpen) setCancelConfirmOpen(false)
        else if (customerModalOpen) setCustomerModalOpen(false)
        else if (invoiceLookupOpen) setInvoiceLookupOpen(false)
        else if (productModalOpen) setProductModalOpen(false)
        else if (viewMode === "form") setViewMode("list")
        else router.push("/general-sales")
      } else if (e.key === "F4") {
        if (viewMode === "form" && formMode === "view" && wCanCancel) {
          e.preventDefault()
          setCancelConfirmOpen(true)
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "list") fetchInvoices()
      } else if (e.key === "F6") {
        e.preventDefault()
        if (viewMode === "list") handleOpenCreateForm()
      } else if (e.key === "F10") {
        e.preventDefault()
        if (viewMode === "form" && formMode === "create") {
          handleSaveNewCreditNote()
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    viewMode,
    formMode,
    selectedRowIndex,
    paginatedInvoices,
    printModalOpen,
    cancelConfirmOpen,
    customerModalOpen,
    invoiceLookupOpen,
    productModalOpen,
    wCanCancel,
    fetchInvoices,
    router,
  ])

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-slate-50/60 dark:bg-slate-950/60 p-3 md:p-4 gap-3">
      {/* ═══════════════════════════════════════════════════════════════════════════
          SCREEN 1: SUBFILE LIST VIEW (viewMode === "list")
         ═══════════════════════════════════════════════════════════════════════════ */}
      {viewMode === "list" && (
        <>
          {/* Top Title Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-center justify-center text-rose-600 dark:text-rose-400">
                <Receipt className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    ผังงาน-ใบลดหนี้/เพิ่มหนี้ตามใบกำกับภาษี (ARM150C — Credit / Debit Note Workflow)
                  </h1>
                  <Badge
                    variant="outline"
                    className="bg-rose-50 text-rose-700 border-rose-200 font-mono text-[11px] px-2 py-0"
                  >
                    ARM150C
                  </Badge>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  ทั้งหมด <span className="font-bold text-slate-800 dark:text-slate-200">{filteredInvoices.length}</span> รายการ
                  {" · "}ใบลดหนี้ <span className="font-semibold text-rose-600">{summaryCounts.creditCount}</span> ใบ
                  {" · "}ใบเพิ่มหนี้ <span className="font-semibold text-indigo-600">{summaryCounts.debitCount}</span> ใบ
                  {" · "}ยอดรวมสุทธิ{" "}
                  <span className="font-bold text-slate-900 dark:text-white font-mono">
                    {formatCurrency(totalAmountSum)}
                  </span>{" "}
                  บาท
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 mr-1">
                {[
                  { key: "ALL", label: `ทั้งหมด (${filteredInvoices.length})` },
                  { key: "CREDIT_ONLY", label: `ใบลดหนี้ (${summaryCounts.creditCount})` },
                  { key: "DEBIT_ONLY", label: `ใบเพิ่มหนี้ (${summaryCounts.debitCount})` },
                ].map((pill) => (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setDocTypeFilter(pill.key)}
                    className={cn(
                      "px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer",
                      docTypeFilter === pill.key
                        ? "bg-rose-600 text-white border-rose-600 shadow-xs"
                        : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-rose-50 hover:text-rose-700"
                    )}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportExcel}
                className="h-8 text-xs gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                ส่งออก Excel
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchInvoices}
                className="h-8 text-xs gap-1.5"
              >
                <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
                รีเฟรช (F5)
              </Button>
            </div>
          </div>

          {/* 2-Row Filter Bar (Gold Standard Rule 57) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-xs space-y-2.5">
            {/* Row 1: Company, Branch, Department, Document Type */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap w-14">
                  บริษัท
                </span>
                <select
                  value={companyFilter}
                  onChange={(e) => setCompanyFilter(e.target.value)}
                  className="h-8 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap w-14">
                  สาขา
                </span>
                <select
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  className="h-8 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  <option value="00">00 — สำนักงานใหญ่</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap w-14">
                  แผนก
                </span>
                <select
                  value={depFilter}
                  onChange={(e) => setDepFilter(e.target.value)}
                  className="h-8 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  <option value="ALL">ทุกแผนก (ALL)</option>
                  <option value="62">62 — อะไหล่และบริการ</option>
                  <option value="01">01 — รถยนต์</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  ประเภทเอกสาร
                </span>
                <select
                  value={docTypeFilter}
                  onChange={(e) => setDocTypeFilter(e.target.value)}
                  className="h-8 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  <option value="ALL">ทั้งหมด (151, 153, 154, 131, 133)</option>
                  <option value="CREDIT_ONLY">ใบลดหนี้ (Credit Note — 151/153/154)</option>
                  <option value="DEBIT_ONLY">ใบเพิ่มหนี้ (Debit Note — 131/133)</option>
                </select>
              </div>
            </div>

            {/* Row 2: Date Range, Document Status, Action Mode, Search */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
              <div className="lg:col-span-4 flex items-center gap-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  ช่วงระหว่างวันที่
                </span>
                <div className="w-32">
                  <AS400DatePicker value={dateFrom} onChange={setDateFrom} />
                </div>
                <span className="text-xs text-slate-500">ถึง</span>
                <div className="w-32">
                  <AS400DatePicker value={dateTo} onChange={setDateTo} />
                </div>
              </div>

              <div className="lg:col-span-2 flex items-center gap-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  สถานะ
                </span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-8 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="A">ปกติ</option>
                  <option value="I">ยกเลิก</option>
                </select>
              </div>

              <div className="lg:col-span-2 flex items-center gap-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  การจัดการ
                </span>
                <select
                  value={actionMode}
                  onChange={(e) => setActionMode(e.target.value as "ALL" | "REPRINT" | "CANCEL")}
                  className="h-8 w-full rounded-md border border-blue-300 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/30 px-2 text-xs font-semibold text-blue-800 dark:text-blue-300"
                >
                  <option value="ALL">ดูรายละเอียด / ทั้งหมด</option>
                  <option value="REPRINT">พิมพ์ซ้ำ (F2)</option>
                  <option value="CANCEL">ยกเลิกเอกสาร (F4)</option>
                </select>
              </div>

              <div className="lg:col-span-4 flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <Input
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="h-8 pl-8 text-xs"
                  />
                </div>
                <Button
                  size="sm"
                  onClick={fetchInvoices}
                  className="h-8 px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
                >
                  ค้นหา...
                </Button>
              </div>
            </div>
          </div>

          {/* Subfile Table (10 rows per page, Status at Column #2) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden flex-1 flex flex-col justify-between">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700">
                    <TableHead className="w-12 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                      #
                    </TableHead>
                    <TableHead className="w-24 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                      สถานะ
                    </TableHead>
                    <TableHead className="w-44 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                      ประเภทเอกสาร
                    </TableHead>
                    <TableHead className="w-28 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                      เลขที่เอกสาร
                    </TableHead>
                    <TableHead className="w-24 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                      วันที่
                    </TableHead>
                    <TableHead className="w-36 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                      ใบกำกับอ้างอิง
                    </TableHead>
                    <TableHead className="text-left text-xs font-bold text-slate-700 dark:text-slate-300">
                      รหัสลูกค้า / ชื่อลูกหนี้
                    </TableHead>
                    <TableHead className="w-32 text-right text-xs font-bold text-slate-700 dark:text-slate-300">
                      ก่อนภาษี
                    </TableHead>
                    <TableHead className="w-32 text-right text-xs font-bold text-slate-700 dark:text-slate-300">
                      หลังภาษี (สุทธิ)
                    </TableHead>
                    <TableHead className="w-32 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                      การจัดการ
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={10} className="h-56 text-center text-xs text-slate-500">
                        กำลังโหลดข้อมูลใบลดหนี้/ใบเพิ่มหนี้...
                      </TableCell>
                    </TableRow>
                  ) : error ? (
                    <TableRow>
                      <TableCell colSpan={10} className="h-56 text-center text-xs text-rose-600">
                        {error}
                      </TableCell>
                    </TableRow>
                  ) : paginatedInvoices.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10} className="h-56 text-center text-xs text-slate-500">
                        ไม่พบรายการใบลดหนี้/ใบเพิ่มหนี้ตามเงื่อนไขที่ระบุ
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedInvoices.map((row, idx) => {
                      const rowNum = (currentPage - 1) * PAGE_SIZE + idx + 1
                      const isSelected = selectedRowIndex === idx
                      const isCredit =
                        row.action_type !== "D" && !String(row.doc_code).startsWith("13")
                      const netAmt = Math.abs(Number(row.total_amount) || 0)
                      const preVat =
                        row.before_vat ?? Math.round((netAmt / 1.07) * 100) / 100

                      return (
                        <TableRow
                          key={`${row.doc_code}-${row.doc_no}-${idx}`}
                          onClick={() => setSelectedRowIndex(idx)}
                          onDoubleClick={() =>
                            handleOpenDetail(row, actionMode === "REPRINT")
                          }
                          title="ดับเบิลคลิกเพื่อเปิดรายละเอียดใบลดหนี้/เพิ่มหนี้"
                          className={cn(
                            "cursor-pointer transition-colors text-xs border-b border-slate-100 dark:border-slate-800/70",
                            isSelected
                              ? "bg-blue-50/90 dark:bg-blue-950/40"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                          )}
                        >
                          {/* #1: Row number */}
                          <TableCell className="text-center font-mono text-slate-500 py-2">
                            {rowNum}
                          </TableCell>

                          {/* #2: Status Badge (Rule 5 & Rule 39: Strictly at Column #2) */}
                          <TableCell className="text-center py-2">
                            {row.status === "A" ? (
                              <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                                ปกติ
                              </span>
                            ) : (
                              <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                                ยกเลิก
                              </span>
                            )}
                          </TableCell>

                          {/* #3: Document Type Badge */}
                          <TableCell className="text-center py-2">
                            <span
                              className={cn(
                                "px-2.5 py-0.5 rounded-md border text-[11px] font-medium inline-block",
                                isCredit
                                  ? "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300"
                                  : "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300"
                              )}
                            >
                              {isCredit
                                ? `ใบลดหนี้ (${row.doc_code})`
                                : `ใบเพิ่มหนี้ (${row.doc_code})`}
                            </span>
                          </TableCell>

                          {/* #4: Document Number */}
                          <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-2">
                            {formatDocNo(row.doc_no)}
                          </TableCell>

                          {/* #5: Document Date */}
                          <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 py-2">
                            {row.doc_date_formatted || "-"}
                          </TableCell>

                          {/* #6: Referenced Tax Invoice(s) */}
                          <TableCell className="text-center font-mono text-slate-800 dark:text-slate-200 py-2">
                            {row.ref_doc_no ? (
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {formatDocNo(row.ref_doc_no)}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </TableCell>

                          {/* #7: Customer Code & Name */}
                          <TableCell className="py-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-slate-500 text-[11px]">
                                {row.customer_code}
                              </span>
                              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[260px]">
                                {row.customer_name}
                              </span>
                            </div>
                          </TableCell>

                          {/* #8: Before VAT */}
                          <TableCell className="text-right font-mono text-slate-700 dark:text-slate-300 py-2">
                            {formatCurrency(preVat)}
                          </TableCell>

                          {/* #9: Net Amount */}
                          <TableCell
                            className={cn(
                              "text-right font-mono font-bold py-2",
                              isCredit
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-indigo-600 dark:text-indigo-400"
                            )}
                          >
                            {isCredit ? "-" : "+"}
                            {formatCurrency(netAmt)}
                          </TableCell>

                          {/* #10: Context-aware Action Button */}
                          <TableCell className="text-center py-2">
                            {actionMode === "REPRINT" ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleOpenDetail(row, true)
                                }}
                                className="h-7 px-2.5 text-[11px] gap-1 text-blue-600 border-blue-200 hover:bg-blue-50"
                              >
                                <Printer className="w-3 h-3" />
                                พิมพ์ซ้ำ
                              </Button>
                            ) : actionMode === "CANCEL" ? (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={row.status !== "A"}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleOpenDetail(row, false)
                                }}
                                className="h-7 px-2.5 text-[11px] gap-1 text-rose-600 border-rose-200 hover:bg-rose-50"
                              >
                                <Ban className="w-3 h-3" />
                                ยกเลิก
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleOpenDetail(row, false)
                                }}
                                className="h-7 px-2.5 text-[11px] gap-1 text-slate-700 border-slate-200 hover:bg-slate-100"
                              >
                                <Eye className="w-3 h-3 text-blue-600" />
                                รายละเอียด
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

            {/* Table Footer & Pagination */}
            <div className="border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <div>
                ทั้งหมด <span className="font-bold text-slate-900 dark:text-white">{filteredInvoices.length}</span> รายการ (แสดงหน้าละ 10 แถว)
                {" · "}ยอดรวมสะสม{" "}
                <span className="font-bold text-slate-900 dark:text-white font-mono">
                  {formatCurrency(totalAmountSum)}
                </span>{" "}
                บาท
              </div>

              <div className="flex items-center gap-2">
                <span>
                  หน้า <span className="font-bold text-slate-900 dark:text-white">{currentPage}</span> / {totalPages}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Function Key Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500">
              (ดับเบิลคลิกแถวในตารางเพื่อดูรายละเอียด ใบกำกับที่ถูกตัดยอด หรือพิมพ์ใบลดหนี้/เพิ่มหนี้)
            </span>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={handleOpenCreateForm}
                className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                ออกใบลดหนี้/เพิ่มหนี้ (F6)
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push("/general-sales")}
                className="h-8 text-xs gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                ออก (F3)
              </Button>
            </div>
          </div>
        </>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════════
          SCREEN 2: FULL-WIDTH IN-PAGE FORM / DETAIL VIEW (viewMode === "form")
         ═══════════════════════════════════════════════════════════════════════════ */}
      {viewMode === "form" && (
        <div className="flex flex-col gap-3">
          {/* Top Navigation & Action Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-8 text-xs gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                กลับหน้าเดิม
              </Button>
              <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {formMode === "create"
                  ? "บันทึกออกใบลดหนี้ / ใบเพิ่มหนี้ตามใบกำกับภาษีใหม่"
                  : `รายละเอียด${wDocType === "15" ? "ใบลดหนี้" : "ใบเพิ่มหนี้"} #${formatDocNo(wDocNo)}`}
              </h2>
              <Badge variant="outline" className="font-mono text-[11px]">
                [ARM150C]
              </Badge>
              {wDocStatus === "A" ? (
                <span className="bg-emerald-50 text-emerald-700 border-emerald-300 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                  ปกติ
                </span>
              ) : (
                <span className="bg-rose-50 text-rose-700 border-rose-300 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                  ยกเลิก
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {formMode === "view" && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPrintModalOpen(true)}
                    className="h-8 text-xs gap-1.5 border-blue-200 text-blue-700 hover:bg-blue-50"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    พิมพ์เอกสาร (F2)
                  </Button>
                  {wCanCancel && wDocStatus === "A" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCancelConfirmOpen(true)}
                      className="h-8 text-xs gap-1.5 border-rose-200 text-rose-600 hover:bg-rose-50"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      ขอยกเลิก (F4)
                    </Button>
                  )}
                </>
              )}

              {formMode === "create" && (
                <Button
                  size="sm"
                  disabled={savingNew}
                  onClick={handleSaveNewCreditNote}
                  className="h-8 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  {savingNew ? "กำลังบันทึก..." : "บันทึกเอกสาร (F10)"}
                </Button>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-8 text-xs gap-1.5"
              >
                ออก (F3)
              </Button>
            </div>
          </div>

          {/* CARD 1: Header & Condition Fields (SCRN02 / SCRN04) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-600" />
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  1. ข้อมูลหัวข้อเอกสารและเงื่อนไขใบลดหนี้/เพิ่มหนี้
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className={cn(
                    "text-[11px] font-semibold",
                    wDocType === "15"
                      ? "bg-rose-50 text-rose-700 border-rose-200"
                      : "bg-indigo-50 text-indigo-700 border-indigo-200"
                  )}
                >
                  {wDocCode} —{" "}
                  {wDocType === "15"
                    ? wAction === "3"
                      ? "ใบลดหนี้รับคืนสินค้า (Credit Note)"
                      : wAction === "1"
                      ? "ใบลดหนี้ปรับปรุงราคา (Credit Note)"
                      : "ใบลดหนี้ยกเลิกใบกำกับ"
                    : "ใบเพิ่มหนี้ (Debit Note)"}
                </Badge>
                <Badge variant="outline" className="text-[11px] font-mono">
                  งวดบัญชี {wPeriodGL}
                </Badge>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  ประเภทเอกสาร
                </label>
                <select
                  disabled={formMode === "view"}
                  value={wDocType}
                  onChange={(e) =>
                    handleChangeDocTypeOrAction(e.target.value as "15" | "13", wAction)
                  }
                  className="h-8 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold text-slate-800 dark:text-slate-200 disabled:bg-slate-100"
                >
                  <option value="15">15 — ใบลดหนี้ (Credit Note)</option>
                  <option value="13">13 — ใบเพิ่มหนี้ (Debit Note)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  ลักษณะรายการ
                </label>
                <select
                  disabled={formMode === "view"}
                  value={wAction}
                  onChange={(e) =>
                    handleChangeDocTypeOrAction(wDocType, e.target.value as "3" | "1" | "4")
                  }
                  className="h-8 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold text-slate-800 dark:text-slate-200 disabled:bg-slate-100"
                >
                  <option value="3">3 — รับคืนสินค้า (Goods Return)</option>
                  <option value="1">1 — ปรับปรุงราคา (Price Adj)</option>
                  <option value="4">4 — ยกเลิกใบกำกับ (Cancel Inv)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  รหัสบริษัท
                </label>
                <Input
                  disabled
                  value="99 — บ.ระยองอีซูซุเซลส์ จก."
                  className="h-8 text-xs font-bold text-red-700 dark:text-red-400 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor] bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  รหัสสาขา
                </label>
                <Input
                  disabled
                  value="00 — สำนักงานใหญ่"
                  className="h-8 text-xs font-bold text-red-700 dark:text-red-400 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor] bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  เลขที่เอกสาร
                </label>
                <Input
                  disabled
                  value={wDocNo ? formatDocNo(wDocNo) : ""}
                  className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor] bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  วันที่เอกสาร (DD/MM/YY)
                </label>
                <AS400DatePicker
                  value={wProcessDate}
                  onChange={setWProcessDate}
                  disabled={formMode === "view"}
                />
              </div>
            </div>

            {/* Row 2 of Header: Customer, Referenced Invoice, Department, Warehouse, VAT */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    รหัสลูกค้า / ชื่อลูกหนี้ *
                  </label>
                  {formMode === "create" && (
                    <button
                      type="button"
                      onClick={() => {
                        fetchCustomers()
                        setCustomerModalOpen(true)
                      }}
                      className="text-[11px] font-semibold text-blue-600 hover:underline"
                    >
                      ค้นหาลูกค้า (F4)
                    </button>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <Input
                    disabled={formMode === "view"}
                    maxLength={10}
                    value={wCustomerCode}
                    onChange={(e) => setWCustomerCode(e.target.value)}
                    onBlur={(e) => handleLookupCustomerCode(e.target.value)}
                    className={cn(
                      "h-8 w-28 font-mono text-xs font-bold",
                      formMode === "view" &&
                        "text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor] bg-slate-50"
                    )}
                  />
                  <Input
                    disabled
                    value={wCustomerName}
                    className="h-8 flex-1 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-slate-50"
                  />
                </div>
              </div>

              <div className="md:col-span-3">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    อ้างอิงใบกำกับภาษีหลัก
                  </label>
                  {formMode === "create" && (
                    <button
                      type="button"
                      onClick={() => {
                        fetchLookupInvoices()
                        setInvoiceLookupOpen(true)
                      }}
                      className="text-[11px] font-semibold text-blue-600 hover:underline"
                    >
                      เลือกใบกำกับ (F4)
                    </button>
                  )}
                </div>
                <Input
                  disabled={formMode === "view"}
                  maxLength={15}
                  value={wRefDocNo}
                  onChange={(e) => setWRefDocNo(e.target.value)}
                  onBlur={(e) => handleLookupRefInvoice(e.target.value)}
                  className={cn(
                    "h-8 text-xs font-mono font-bold",
                    formMode === "view" &&
                      "text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor] bg-slate-50"
                  )}
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  คลังรับคืนสินค้า
                </label>
                <select
                  disabled={formMode === "view"}
                  value={wWarehouse}
                  onChange={(e) => setWWarehouse(e.target.value)}
                  className="h-8 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium text-slate-800 dark:text-slate-200 disabled:bg-slate-100"
                >
                  <option value="MKS">MKS — คลังอะไหล่และบริการ</option>
                  <option value="W00">W00 — คลังกลางสำนักงานใหญ่</option>
                  <option value="GD1">GD1 — คลังสินค้าทั่วไป</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  การคิดภาษี (VAT 7%)
                </label>
                <select
                  disabled={formMode === "view"}
                  value={wVatType}
                  onChange={(e) => setWVatType(e.target.value as "E" | "I")}
                  className="h-8 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium text-slate-800 dark:text-slate-200 disabled:bg-slate-100"
                >
                  <option value="E">แยกภาษี 7% (Exclude VAT)</option>
                  <option value="I">รวมภาษี 7% (Include VAT)</option>
                </select>
              </div>
            </div>

            {/* Row 3 of Header: Reason & Remarks (RSN#4 / RE1#4 - RE3#4) */}
            <div className="space-y-1.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  สาเหตุและหมายเหตุการออกใบลดหนี้/เพิ่มหนี้
                </label>
                {formMode === "create" && (
                  <div className="flex flex-wrap items-center gap-1">
                    {COMMON_REASONS.map((rsn) => (
                      <button
                        key={rsn}
                        type="button"
                        onClick={() => setWNote1(rsn)}
                        className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 transition-colors"
                      >
                        {rsn}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <Input
                  disabled={formMode === "view"}
                  maxLength={50}
                  value={wNote1}
                  onChange={(e) => setWNote1(e.target.value)}
                  className="h-8 text-xs"
                />
                <Input
                  disabled={formMode === "view"}
                  maxLength={50}
                  value={wNote2}
                  onChange={(e) => setWNote2(e.target.value)}
                  className="h-8 text-xs"
                />
                <Input
                  disabled={formMode === "view"}
                  maxLength={50}
                  value={wNote3}
                  onChange={(e) => setWNote3(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>
          </div>

          {/* CARD 2: Product Return / Price Adjustment Subfile (SCRDA1 / BIKOM2) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-emerald-600" />
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  2. รายการสินค้าที่รับคืน / ปรับปรุงราคา
                </span>
                <Badge variant="outline" className="text-[11px]">
                  {wLineItems.length} รายการ
                </Badge>
              </div>
              {formMode === "create" && (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleAddLineItem}
                  className="h-7 bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  เพิ่มรายการสินค้า
                </Button>
              )}
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-100/80 dark:bg-slate-800/80 text-xs">
                    <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                    <TableHead className="w-40 font-bold">รหัสสินค้า</TableHead>
                    <TableHead className="font-bold">ชื่อสินค้า / รายการปรับปรุง</TableHead>
                    <TableHead className="w-24 text-center font-bold">คลัง</TableHead>
                    <TableHead className="w-28 text-right font-bold">จำนวนเดิม</TableHead>
                    <TableHead className="w-28 text-right font-bold">จำนวนรับคืน</TableHead>
                    <TableHead className="w-36 text-right font-bold">ราคา/หน่วย</TableHead>
                    <TableHead className="w-36 text-right font-bold">จำนวนเงิน (บาท)</TableHead>
                    {formMode === "create" && (
                      <TableHead className="w-14 text-center font-bold">ลบ</TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {wLineItems.map((line, idx) => (
                    <TableRow key={line.id} className="text-xs">
                      <TableCell className="text-center font-mono text-slate-500">
                        {idx + 1}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Input
                            disabled={formMode === "view"}
                            maxLength={20}
                            value={line.product_code}
                            onChange={(e) =>
                              handleLineItemChange(idx, "product_code", e.target.value)
                            }
                            className="h-7 text-xs font-mono font-bold"
                          />
                          {formMode === "create" && (
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-7 w-7 shrink-0"
                              onClick={() => {
                                setActiveLineIndexForProduct(idx)
                                fetchProducts()
                                setProductModalOpen(true)
                              }}
                            >
                              <Search className="w-3 h-3" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Input
                          disabled={formMode === "view"}
                          maxLength={50}
                          value={line.product_name}
                          onChange={(e) =>
                            handleLineItemChange(idx, "product_name", e.target.value)
                          }
                          className="h-7 text-xs font-semibold text-red-700 dark:text-red-400"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          disabled={formMode === "view"}
                          maxLength={5}
                          value={line.warehouse}
                          onChange={(e) =>
                            handleLineItemChange(idx, "warehouse", e.target.value)
                          }
                          className="h-7 text-center font-mono text-xs"
                        />
                      </TableCell>
                      <TableCell className="text-right font-mono text-slate-500">
                        {line.original_qty}
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          disabled={formMode === "view"}
                          value={line.return_qty}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            handleLineItemChange(idx, "return_qty", Number(e.target.value))
                          }
                          className="h-7 text-right font-mono text-xs font-bold"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          step="0.01"
                          disabled={formMode === "view"}
                          value={line.unit_price}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            handleLineItemChange(idx, "unit_price", Number(e.target.value))
                          }
                          className="h-7 text-right font-mono text-xs font-bold"
                        />
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-white">
                        {formatCurrency(line.adjust_amount)}
                      </TableCell>
                      {formMode === "create" && (
                        <TableCell className="text-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={wLineItems.length <= 1}
                            onClick={() => handleRemoveLineItem(idx)}
                            className="h-7 w-7 text-rose-500 hover:text-rose-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* CARD 3: Invoice Balance Allocation Subfile (SCRDA2 / BIKAM2) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-indigo-600" />
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  3. ตารางตัดยอดใบกำกับภาษีคงค้างของลูกค้า
                </span>
                <Badge variant="outline" className="text-[11px]">
                  {wAllocations.length} ใบกำกับ
                </Badge>
              </div>

              {formMode === "create" && (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fetchCustomerOpenInvoices(wCustomerCode, wRefDocNo, formTotalAmount)}
                    className="h-7 text-xs gap-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    ดึงใบกำกับคงค้างของลูกค้า
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleAutoAllocateToOpenInvoices}
                    className="h-7 bg-indigo-600 hover:bg-indigo-700 text-white text-xs gap-1"
                  >
                    <Calculator className="w-3 h-3" />
                    กระจายยอดตัดใบกำกับอัตโนมัติ ({formatCurrency(formTotalAmount)} บาท)
                  </Button>
                </div>
              )}
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <Table>
                <TableHeader>
                  <TableRow className="bg-indigo-50/60 dark:bg-indigo-950/30 text-xs">
                    <TableHead className="w-14 text-center font-bold">ลำดับ</TableHead>
                    <TableHead className="w-24 text-center font-bold">รหัสเอกสาร</TableHead>
                    <TableHead className="w-40 text-center font-bold">เลขที่ใบกำกับภาษี</TableHead>
                    <TableHead className="w-32 text-center font-bold">วันที่ใบกำกับ</TableHead>
                    <TableHead className="w-44 text-right font-bold">
                      ยอดคงค้างก่อนปรับปรุง (Before)
                    </TableHead>
                    <TableHead className="w-44 text-right font-bold">
                      ยอดลดหนี้/เพิ่มหนี้ครั้งนี้ (Adjust)
                    </TableHead>
                    <TableHead className="w-44 text-right font-bold">
                      ยอดคงเหลือหลังปรับปรุง (After)
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {wAllocations.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-20 text-center text-xs text-slate-500">
                        {wCustomerCode
                          ? "ไม่พบใบกำกับภาษีคงค้าง หรือยังไม่ได้เลือกใบกำกับภาษีอ้างอิง"
                          : "กรุณาเลือกลูกค้าหรือใบกำกับภาษีอ้างอิงเพื่อแสดงตารางตัดยอดหนี้"}
                      </TableCell>
                    </TableRow>
                  ) : (
                    wAllocations.map((alloc, idx) => (
                      <TableRow key={`${alloc.invoice_no}-${idx}`} className="text-xs">
                        <TableCell className="text-center font-mono text-slate-500">
                          {idx + 1}
                        </TableCell>
                        <TableCell className="text-center font-mono">
                          <Badge variant="outline" className="text-[11px] font-mono">
                            {alloc.invoice_code || "175"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                          {formatDocNo(alloc.invoice_no)}
                        </TableCell>
                        <TableCell className="text-center font-mono">
                          {alloc.invoice_date_formatted}
                        </TableCell>
                        <TableCell className="text-right font-mono text-slate-700 dark:text-slate-300">
                          {formatCurrency(alloc.before_balance)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formMode === "create" ? (
                            <Input
                              type="number"
                              step="0.01"
                              value={alloc.adjust_amount}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                handleAllocationChange(idx, Number(e.target.value))
                              }
                              className="h-7 text-right font-mono text-xs font-bold text-rose-600 border-indigo-200"
                            />
                          ) : (
                            <span className="font-mono font-bold text-rose-600">
                              {formatCurrency(alloc.adjust_amount)}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(alloc.after_balance)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Totals & Thai Baht Text Summary Box */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs text-slate-600 dark:text-slate-400">
                จำนวนเงินตัวอักษร:{" "}
                <span className="font-bold text-blue-700 dark:text-blue-400">
                  ( {thaiBahtText(formTotalAmount)} )
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 text-right min-w-[130px]">
                  <div className="text-[10px] text-slate-500">มูลค่าสินค้าก่อนภาษี</div>
                  <div className="font-mono font-bold text-sm text-slate-800 dark:text-slate-100">
                    {formatCurrency(formSubtotal)}
                  </div>
                </div>
                <div className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 text-right min-w-[130px]">
                  <div className="text-[10px] text-slate-500">ภาษีมูลค่าเพิ่ม (7%)</div>
                  <div className="font-mono font-bold text-sm text-slate-800 dark:text-slate-100">
                    {formatCurrency(formVat)}
                  </div>
                </div>
                <div className="px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 text-right min-w-[140px]">
                  <div className="text-[10px] text-indigo-600 font-medium">
                    รวมยอดตัดใบกำกับ
                  </div>
                  <div className="font-mono font-bold text-sm text-indigo-700 dark:text-indigo-300">
                    {formatCurrency(totalAllocatedAmount)}
                  </div>
                </div>
                <div className="px-3.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50/70 text-right min-w-[155px]">
                  <div className="text-[10px] text-rose-700 font-semibold">
                    รวมเงิน{wDocType === "15" ? "ใบลดหนี้" : "ใบเพิ่มหนี้"}สุทธิ
                  </div>
                  <div className="font-mono font-bold text-base text-rose-700 dark:text-rose-400">
                    {formatCurrency(formTotalAmount)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════════
          MODAL 1: PRINT PREVIEW VOUCHER (ARM150P)
         ═══════════════════════════════════════════════════════════════════════════ */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between text-base">
              <span>
                ตัวอย่างก่อนพิมพ์ {wDocType === "15" ? "ใบลดหนี้ / ใบกำกับภาษี" : "ใบเพิ่มหนี้ / ใบกำกับภาษี"} #{wDocNo} (ARM150P)
              </span>
              <Button
                size="sm"
                onClick={handlePrintVoucher}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs gap-1.5 mr-6"
              >
                <Printer className="w-3.5 h-3.5" />
                สั่งพิมพ์เอกสาร
              </Button>
            </DialogTitle>
            <DialogDescription className="text-xs">
              แบบฟอร์มมาตรฐาน บริษัท ระยองอีซูซุเซลส์ จำกัด (ARM150P)
            </DialogDescription>
          </DialogHeader>

          <div
            id="printable-area-arm150"
            className="border border-slate-300 rounded-lg p-6 bg-white text-slate-900 space-y-4 text-xs"
          >
            <div className="flex justify-between items-start border-b border-slate-300 pb-3">
              <div>
                <h3 className="text-base font-bold">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</h3>
                <p className="text-[11px] text-slate-600">
                  99 ถนนสุขุมวิท ตำบลเนินพระ อำเภอเมืองระยอง จังหวัดระยอง 21000
                </p>
              </div>
              <div className="text-right">
                <div className="inline-block border-2 border-slate-900 px-3 py-1 font-bold text-sm">
                  {wDocType === "15"
                    ? "ใบลดหนี้ / ใบกำกับภาษี (CREDIT NOTE)"
                    : "ใบเพิ่มหนี้ / ใบกำกับภาษี (DEBIT NOTE)"}
                </div>
                <div className="mt-1 font-mono text-xs">
                  เลขที่เอกสาร: <span className="font-bold">{wDocNo}</span> | วันที่: {wProcessDate}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs border border-slate-200 rounded p-3">
              <div>
                <div>
                  <span className="font-semibold">รหัสลูกค้า:</span> {wCustomerCode}
                </div>
                <div>
                  <span className="font-semibold">ชื่อลูกค้า:</span> {wCustomerName}
                </div>
                <div>
                  <span className="font-semibold">สาเหตุ:</span> {wNote1 || "-"}
                </div>
              </div>
              <div className="text-right">
                <div>
                  <span className="font-semibold">อ้างอิงใบกำกับภาษี:</span>{" "}
                  {wRefDocNo || wAllocations.map((a) => a.invoice_no).join(", ") || "-"}
                </div>
                <div>
                  <span className="font-semibold">แผนก:</span> {wDepartment} |{" "}
                  <span className="font-semibold">คลัง:</span> {wWarehouse}
                </div>
              </div>
            </div>

            <table className="w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-300 p-1.5 text-center w-12">ลำดับ</th>
                  <th className="border border-slate-300 p-1.5 text-left">รหัสสินค้า / รายละเอียด</th>
                  <th className="border border-slate-300 p-1.5 text-right w-20">จำนวน</th>
                  <th className="border border-slate-300 p-1.5 text-right w-28">ราคา/หน่วย</th>
                  <th className="border border-slate-300 p-1.5 text-right w-28">จำนวนเงิน</th>
                </tr>
              </thead>
              <tbody>
                {wLineItems.map((it, i) => (
                  <tr key={it.id}>
                    <td className="border border-slate-300 p-1.5 text-center">{i + 1}</td>
                    <td className="border border-slate-300 p-1.5">
                      <span className="font-mono font-semibold">{it.product_code}</span> —{" "}
                      {it.product_name}
                    </td>
                    <td className="border border-slate-300 p-1.5 text-right font-mono">
                      {it.return_qty}
                    </td>
                    <td className="border border-slate-300 p-1.5 text-right font-mono">
                      {formatCurrency(it.unit_price)}
                    </td>
                    <td className="border border-slate-300 p-1.5 text-right font-mono font-bold">
                      {formatCurrency(it.adjust_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {wAllocations.length > 0 && (
              <div className="border border-slate-300 rounded p-2.5 space-y-1">
                <div className="font-bold text-[11px]">
                  รายการใบกำกับภาษีที่นำมาตัดยอด:
                </div>
                {wAllocations.map((a, idx) => (
                  <div key={idx} className="flex justify-between font-mono text-[11px]">
                    <span>
                      ใบกำกับเลขที่ #{formatDocNo(a.invoice_no)} (วันที่ {a.invoice_date_formatted})
                    </span>
                    <span>
                      ยอดเดิม {formatCurrency(a.before_balance)} | ปรับปรุง{" "}
                      {formatCurrency(a.adjust_amount)} | คงเหลือ{" "}
                      {formatCurrency(a.after_balance)} บาท
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-between items-end pt-2">
              <div className="font-semibold">({thaiBahtText(formTotalAmount)})</div>
              <div className="w-64 space-y-1 text-right font-mono">
                <div className="flex justify-between">
                  <span>มูลค่าก่อนภาษี:</span>
                  <span>{formatCurrency(formSubtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>ภาษีมูลค่าเพิ่ม 7%:</span>
                  <span>{formatCurrency(formVat)}</span>
                </div>
                <div className="flex justify-between font-bold text-sm border-t border-slate-400 pt-1">
                  <span>ยอดสุทธิทั้งสิ้น:</span>
                  <span>{formatCurrency(formTotalAmount)}</span>
                </div>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════════════
          MODAL 2: CANCEL CONFIRMATION (F4)
         ═══════════════════════════════════════════════════════════════════════════ */}
      <Dialog open={cancelConfirmOpen} onOpenChange={setCancelConfirmOpen}>
        <DialogContent className="max-w-md bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-base text-rose-600 flex items-center gap-2">
              <AlertCircle className="w-5 h-5" />
              ยืนยันการยกเลิกใบลดหนี้/เพิ่มหนี้ #{formatDocNo(wDocNo)}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              ระบบจะทำการปรับสถานะเอกสารเป็น ยกเลิก และคืนยอดคงเหลือกลับเข้าใบกำกับภาษีอ้างอิงทันที
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <label className="text-xs font-medium">ระบุเหตุผลการยกเลิก</label>
            <Input
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              maxLength={60}
              className="h-8 text-xs"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCancelConfirmOpen(false)}
              className="text-xs"
            >
              ปิดหน้าต่าง
            </Button>
            <Button
              size="sm"
              disabled={cancellingDoc}
              onClick={handleCancelCreditNote}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs"
            >
              {cancellingDoc ? "กำลังยกเลิก..." : "ยืนยันยกเลิกเอกสาร"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════════════
          MODAL 3: CUSTOMER LOOKUP (F4)
         ═══════════════════════════════════════════════════════════════════════════ */}
      <Dialog open={customerModalOpen} onOpenChange={setCustomerModalOpen}>
        <DialogContent className="max-w-2xl bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">
              ค้นหารหัสลูกค้า / ลูกหนี้ (F4)
            </DialogTitle>
          </DialogHeader>
          <div className="flex gap-2">
            <Input
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              className="h-8 text-xs"
            />
            <Button size="sm" onClick={fetchCustomers} className="h-8 text-xs">
              ค้นหา
            </Button>
          </div>
          <div className="max-h-72 overflow-y-auto border rounded">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-100 text-xs">
                  <TableHead className="w-28">รหัสลูกค้า</TableHead>
                  <TableHead>ชื่อลูกค้า</TableHead>
                  <TableHead className="w-20 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customersLoading ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-xs py-8">
                      กำลังค้นหา...
                    </TableCell>
                  </TableRow>
                ) : (
                  customers.map((c) => (
                    <TableRow
                      key={c.customer_code}
                      className="text-xs cursor-pointer hover:bg-blue-50"
                      onClick={() => handleSelectCustomer(c)}
                    >
                      <TableCell className="font-mono font-bold">{c.customer_code}</TableCell>
                      <TableCell>{c.customer_name}</TableCell>
                      <TableCell className="text-center">
                        <Button size="sm" variant="ghost" className="h-6 text-xs text-blue-600">
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════════════
          MODAL 4: REFERENCE TAX INVOICE LOOKUP (F4)
         ═══════════════════════════════════════════════════════════════════════════ */}
      <Dialog open={invoiceLookupOpen} onOpenChange={setInvoiceLookupOpen}>
        <DialogContent className="max-w-3xl bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">
              เลือกใบกำกับภาษีอ้างอิง (F4)
            </DialogTitle>
          </DialogHeader>
          <div className="flex gap-2">
            <Input
              value={invoiceLookupSearch}
              onChange={(e) => setInvoiceLookupSearch(e.target.value)}
              className="h-8 text-xs"
            />
            <Button size="sm" onClick={fetchLookupInvoices} className="h-8 text-xs">
              ค้นหา
            </Button>
          </div>
          <div className="max-h-80 overflow-y-auto border rounded">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-100 text-xs">
                  <TableHead className="w-28">เลขที่ใบกำกับ</TableHead>
                  <TableHead className="w-24 text-center">วันที่</TableHead>
                  <TableHead>ลูกค้า</TableHead>
                  <TableHead className="w-28 text-right">ยอดสุทธิ</TableHead>
                  <TableHead className="w-28 text-right">คงค้าง</TableHead>
                  <TableHead className="w-20 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lookupInvoicesLoading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-xs py-8">
                      กำลังโหลดใบกำกับภาษี...
                    </TableCell>
                  </TableRow>
                ) : (
                  lookupInvoices.map((inv, idx) => (
                    <TableRow
                      key={`${inv.doc_no}-${idx}`}
                      className="text-xs cursor-pointer hover:bg-blue-50"
                      onClick={() => handleSelectInvoice(inv)}
                    >
                      <TableCell className="font-mono font-bold text-blue-700">
                        {inv.doc_no}
                      </TableCell>
                      <TableCell className="text-center font-mono">
                        {inv.doc_date_formatted}
                      </TableCell>
                      <TableCell>
                        <span className="font-mono text-slate-500 mr-1.5">
                          {inv.customer_code}
                        </span>
                        {inv.customer_name}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {formatCurrency(inv.total_amount)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-emerald-700">
                        {formatCurrency(inv.balance_amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button size="sm" variant="ghost" className="h-6 text-xs text-blue-600">
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════════════
          MODAL 5: PRODUCT LOOKUP (F4)
         ═══════════════════════════════════════════════════════════════════════════ */}
      <Dialog open={productModalOpen} onOpenChange={setProductModalOpen}>
        <DialogContent className="max-w-2xl bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">
              เลือกรหัสสินค้า / อะไหล่ (F4)
            </DialogTitle>
          </DialogHeader>
          <Input
            value={productSearch}
            onChange={(e) => setProductSearch(e.target.value)}
            className="h-8 text-xs"
          />
          <div className="max-h-72 overflow-y-auto border rounded">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-100 text-xs">
                  <TableHead className="w-36">รหัสสินค้า</TableHead>
                  <TableHead>ชื่อสินค้า</TableHead>
                  <TableHead className="w-28 text-right">ราคา/หน่วย</TableHead>
                  <TableHead className="w-20 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {productsLoading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-xs py-8">
                      กำลังโหลดรายการสินค้า...
                    </TableCell>
                  </TableRow>
                ) : (
                  products
                    .filter(
                      (p) =>
                        !productSearch.trim() ||
                        p.item_code.toLowerCase().includes(productSearch.toLowerCase()) ||
                        p.item_name.toLowerCase().includes(productSearch.toLowerCase())
                    )
                    .map((p) => (
                      <TableRow
                        key={p.item_code}
                        className="text-xs cursor-pointer hover:bg-blue-50"
                        onClick={() => handleSelectProduct(p)}
                      >
                        <TableCell className="font-mono font-bold">{p.item_code}</TableCell>
                        <TableCell>{p.item_name}</TableCell>
                        <TableCell className="text-right font-mono">
                          {formatCurrency(p.unit_price)}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button size="sm" variant="ghost" className="h-6 text-xs text-blue-600">
                            เลือก
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                )}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
