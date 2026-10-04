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
  Trash2,
  FileText,
  Building2,
  Check,
  ArrowRight,
  ShoppingBag,
  Eye,
  X,
  Calendar,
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

interface InvoiceItem {
  seq_no: number
  product_code: string
  product_name: string
  shipped_qty: number
  unit_price: number
  total_amount: number
  warehouse: string
  ref_order_no?: number | null
}

interface InvoiceHeader {
  CMPAM1: string
  BRNAM1: string
  YARAM1: number
  CNOAM1: string
  DCDAM1: string
  DNOAM1: string
  SEQAM1?: number
  AMTAM1: number
  BALAM1: number
  IDTAM1: number
  DDTAM1: number
  CYTAM1: string
  STSAM1: string
  DEPAM1?: string | null
  CRTAM1?: number | null
  ORDAM1?: number | null
  doc_no: string
  doc_code: string
  doc_name: string
  doc_date_formatted: string
  due_date_formatted: string
  customer_code: string
  customer_name: string
  customer_address1?: string | null
  customer_address2?: string | null
  total_amount: number
  balance_amount: number
  credit_days: number
  department_code: string
  currency_code: string
  status: string
}

interface MasterInvoiceRow {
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
  currency_code: string
  doc_date_formatted: string
  due_date_formatted: string
  doc_name: string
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

interface DirectLineItem {
  id: string
  product_code: string
  product_name: string
  warehouse: string
  qty: number
  unit_price: number
  discount: number
  amount: number
}

const COMMON_REMARKS = [
  "สินค้าส่งมอบครบถ้วนเรียบร้อยแล้ว",
  "ชำระเงินเมื่อได้รับสินค้า",
  "สินค้าไม่มีการรับเปลี่ยนหรือคืน",
  "หักภาษี ณ ที่จ่ายตามระเบียบ",
  "อะไหล่และอุปกรณ์เสริมศูนย์บริการ",
]

export default function ARM140CPage() {
  const router = useRouter()
  const searchInputRef = useRef<HTMLInputElement>(null)

  // Master List & Filters State
  const [invoices, setInvoices] = useState<MasterInvoiceRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [docTypeFilter, setDocTypeFilter] = useState("ALL")
  const [departmentFilter, setDepartmentFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number>(0)

  // Department Master List
  const [departments, setDepartments] = useState<{ code: string; name: string }[]>([
    { code: "62", name: "ฝ่ายขายทั่วไป" },
    { code: "12", name: "แผนกรถใหม่" },
    { code: "19", name: "แผนกอะไหล่" },
    { code: "01", name: "รถยนต์" },
    { code: "02", name: "อะไหล่" },
    { code: "03", name: "บริการรถเล็ก" },
    { code: "04", name: "รถใหญ่" },
    { code: "00", name: "ส่วนกลาง" },
  ])

  // Load department lookups on mount
  useEffect(() => {
    fetch("/api/v1/general-sales/lookups/departments")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (data && data.length > 0) setDepartments(data)
      })
      .catch(() => {})
  }, [])

  // Auto-focus initial cursor on search bar (AGENTS.md Rule 21)
  useEffect(() => {
    searchInputRef.current?.focus()
  }, [])

  // Detail & Print Preview Modal (F1 / F2 / Double-click)
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceHeader | null>(null)
  const [selectedInvoiceItems, setSelectedInvoiceItems] = useState<DirectLineItem[]>([])
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailTab, setDetailTab] = useState("voucher")

  // Create Direct Invoice Wizard State (F6)
  const [wizardOpen, setWizardOpen] = useState(false)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1)
  const [savingNew, setSavingNew] = useState(false)

  // Wizard Header Form Fields
  const [wDocType, setWDocType] = useState<"175" | "115">("175")
  const [wDocNo, setWDocNo] = useState("")
  const [wCustomerCode, setWCustomerCode] = useState("")
  const [wCustomerName, setWCustomerName] = useState("")
  const [wCustomerAddress, setWCustomerAddress] = useState("")
  const [wInvoiceDate, setWInvoiceDate] = useState(getTodayAS400Date())
  const [wPaymentType, setWPaymentType] = useState<"R" | "C">("R")
  const [wCreditDays, setWCreditDays] = useState(30)
  const [wDepartment, setWDepartment] = useState("62")
  const [wDeliveryMethod, setWDeliveryMethod] = useState("L")
  const [wRemarks1, setWRemarks1] = useState("")
  const [wRemarks2, setWRemarks2] = useState("")
  const [wLineItems, setWLineItems] = useState<DirectLineItem[]>([])

  // Lookups State
  const [customerModalOpen, setCustomerModalOpen] = useState(false)
  const [customerSearch, setCustomerSearch] = useState("")
  const [customers, setCustomers] = useState<CustomerLookup[]>([])
  const [customersLoading, setCustomersLoading] = useState(false)

  const [productModalOpen, setProductModalOpen] = useState(false)
  const [productSearch, setProductSearch] = useState("")
  const [products, setProducts] = useState<ProductLookup[]>([])
  const [productsLoading, setProductsLoading] = useState(false)
  const [activeLineIndexForProduct, setActiveLineIndexForProduct] = useState<number | null>(null)

  // 1. Fetch Invoices from Backend API
  const fetchInvoices = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const url = new URL("/api/v1/general-sales/invoices", window.location.origin)
      url.searchParams.set("limit", "500")
      url.searchParams.set("company_code", "99")
      url.searchParams.set("branch_code", "00")
      url.searchParams.set("exclude_credit_notes", "true")
      url.searchParams.set("exclude_service_parts", "true")

      if (searchQuery.trim()) {
        url.searchParams.set("search", searchQuery.trim())
      }
      if (docTypeFilter !== "ALL") {
        url.searchParams.set("doc_type", docTypeFilter)
      }
      if (departmentFilter !== "ALL") {
        url.searchParams.set("department_code", departmentFilter)
      }
      if (dateFrom.trim()) {
        url.searchParams.set("date_from", dateFrom.trim())
      }
      if (dateTo.trim()) {
        url.searchParams.set("date_to", dateTo.trim())
      }

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลใบส่งสินค้า/ใบกำกับภาษีได้")
      const data = await res.json()
      setInvoices(data.items || [])
      setSelectedRowIndex(0)
      setCurrentPage(1)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
      setInvoices([])
    } finally {
      setLoading(false)
    }
  }, [searchQuery, docTypeFilter, departmentFilter, dateFrom, dateTo])

  useEffect(() => {
    fetchInvoices()
  }, [fetchInvoices])

  // 2. Fetch Customer Lookup
  const fetchCustomers = useCallback(async () => {
    setCustomersLoading(true)
    try {
      const res = await fetch("/api/v1/general-sales/lookups/customers?limit=150")
      if (res.ok) {
        const data = await res.json()
        setCustomers(data)
      }
    } catch (e) {
      console.error("Failed to load customers lookup", e)
    } finally {
      setCustomersLoading(false)
    }
  }, [])

  // 3. Fetch Products Lookup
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

  // 4. Open Invoice Detail / Print Preview (F1 / F2 / Double-Click)
  const handleOpenPrintPreview = async (row: MasterInvoiceRow) => {
    setDetailLoading(true)
    setDetailModalOpen(true)
    setDetailTab("voucher")

    try {
      const res = await fetch(`/api/v1/general-sales/invoices/${encodeURIComponent(row.doc_no)}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลเอกสารได้")
      const data = await res.json()
      const header: InvoiceHeader = data.header
      const items: InvoiceItem[] = data.items || []

      setSelectedInvoice(header)

      const formattedItems: DirectLineItem[] = items.map((it, idx) => ({
        id: `detail-line-${idx + 1}`,
        product_code: it.product_code,
        product_name: it.product_name,
        warehouse: it.warehouse || "MKS",
        qty: Number(it.shipped_qty) || 1,
        unit_price: Number(it.unit_price) || 0,
        discount: 0,
        amount: Number(it.total_amount) || 0,
      }))

      setSelectedInvoiceItems(
        formattedItems.length > 0
          ? formattedItems
          : [
              {
                id: "detail-line-1",
                product_code: "GEN-ITEM",
                product_name: row.doc_name,
                warehouse: "MKS",
                qty: 1,
                unit_price: row.total_amount,
                discount: 0,
                amount: row.total_amount,
              },
            ]
      )
    } catch (e) {
      console.error(e)
      setSelectedInvoice({
        CMPAM1: "99",
        BRNAM1: "00",
        YARAM1: 26,
        CNOAM1: row.customer_code,
        DCDAM1: row.doc_code,
        DNOAM1: row.doc_no,
        AMTAM1: row.total_amount,
        BALAM1: row.balance_amount,
        IDTAM1: row.doc_date,
        DDTAM1: row.due_date,
        CYTAM1: row.currency_code,
        STSAM1: row.status,
        DEPAM1: row.department_code,
        doc_no: row.doc_no,
        doc_code: row.doc_code,
        doc_name: row.doc_name,
        doc_date_formatted: row.doc_date_formatted,
        due_date_formatted: row.due_date_formatted,
        customer_code: row.customer_code,
        customer_name: row.customer_name,
        total_amount: row.total_amount,
        balance_amount: row.balance_amount,
        credit_days: 30,
        department_code: row.department_code || "62",
        currency_code: row.currency_code || "THB",
        status: row.status,
      })
      setSelectedInvoiceItems([
        {
          id: "detail-line-1",
          product_code: "GEN-ITEM",
          product_name: row.doc_name,
          warehouse: "MKS",
          qty: 1,
          unit_price: row.total_amount,
          discount: 0,
          amount: row.total_amount,
        },
      ])
    } finally {
      setDetailLoading(false)
    }
  }

  // 5. Open Create Wizard (F6)
  const handleOpenWizard = () => {
    setWDocType("175")
    setWDocNo("")
    setWCustomerCode("")
    setWCustomerName("")
    setWCustomerAddress("")
    setWInvoiceDate(getTodayAS400Date())
    setWPaymentType("R")
    setWCreditDays(30)
    setWDepartment("62")
    setWDeliveryMethod("L")
    setWRemarks1("")
    setWRemarks2("")
    setWLineItems([
      {
        id: `line-${Date.now()}-1`,
        product_code: "",
        product_name: "",
        warehouse: "MKS",
        qty: 1,
        unit_price: 0,
        discount: 0,
        amount: 0,
      },
    ])
    setWizardStep(1)
    setWizardOpen(true)
    fetchCustomers()
    fetchProducts()
  }

  // Wizard Line Item Handler
  const handleWizardLineItemChange = (index: number, field: keyof DirectLineItem, value: any) => {
    setWLineItems((prev) => {
      const next = [...prev]
      const row = { ...next[index], [field]: value }

      if (field === "qty" || field === "unit_price" || field === "discount") {
        const qty = field === "qty" ? Number(value) || 0 : row.qty
        const upr = field === "unit_price" ? Number(value) || 0 : row.unit_price
        const dis = field === "discount" ? Number(value) || 0 : row.discount
        row.amount = Math.max(0, qty * upr - dis)
      }

      next[index] = row
      return next
    })
  }

  const handleAddWizardLineItem = () => {
    setWLineItems((prev) => [
      ...prev,
      {
        id: `wline-${Date.now()}-${prev.length + 1}`,
        product_code: "",
        product_name: "",
        warehouse: "MKS",
        qty: 1,
        unit_price: 0,
        discount: 0,
        amount: 0,
      },
    ])
  }

  const handleRemoveWizardLineItem = (index: number) => {
    if (wLineItems.length <= 1) return
    setWLineItems((prev) => prev.filter((_, i) => i !== index))
  }

  // Customer Selection & 2-Way Auto-lookup (AGENTS.md Rule 5)
  const handleSelectCustomer = (c: CustomerLookup) => {
    setWCustomerCode(c.customer_code)
    setWCustomerName(c.customer_name)
    setWCustomerAddress(`${c.address1 || ""} ${c.address2 || ""}`.trim())
    if (c.credit_days && wPaymentType === "R") {
      setWCreditDays(c.credit_days)
    }
    setCustomerModalOpen(false)
  }

  const handleCustomerCodeBlur = async () => {
    const code = wCustomerCode.trim()
    if (!code) return
    const match = customers.find(
      (c) => c.customer_code.trim().toUpperCase() === code.toUpperCase()
    )
    if (match) {
      handleSelectCustomer(match)
      return
    }
    try {
      const res = await fetch(
        `/api/v1/general-sales/lookups/customers?search=${encodeURIComponent(code)}&limit=10`
      )
      if (res.ok) {
        const data: CustomerLookup[] = await res.json()
        const found =
          data.find((c) => c.customer_code.trim().toUpperCase() === code.toUpperCase()) || data[0]
        if (found) {
          handleSelectCustomer(found)
        }
      }
    } catch (err) {
      console.error("Failed to lookup customer", err)
    }
  }

  // Product Selection & 2-Way Auto-lookup (AGENTS.md Rule 5)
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
        amount: Math.max(0, next[idx].qty * (p.unit_price || 0) - next[idx].discount),
      }
      return next
    })

    setProductModalOpen(false)
    setActiveLineIndexForProduct(null)
  }

  const handleProductCodeBlur = async (idx: number, code: string) => {
    if (!code.trim()) return
    const match = products.find(
      (p) => p.item_code.trim().toUpperCase() === code.trim().toUpperCase()
    )
    if (match) {
      handleWizardLineItemChange(idx, "product_name", match.item_name)
      if (wLineItems[idx].unit_price === 0) {
        handleWizardLineItemChange(idx, "unit_price", match.unit_price)
      }
      return
    }
    try {
      const res = await fetch(
        `/api/v1/general-sales/lookups/products?search=${encodeURIComponent(code)}&limit=10`
      )
      if (res.ok) {
        const data: ProductLookup[] = await res.json()
        const found =
          data.find((p) => p.item_code.trim().toUpperCase() === code.trim().toUpperCase()) ||
          data[0]
        if (found) {
          handleWizardLineItemChange(idx, "product_name", found.item_name)
          if (wLineItems[idx].unit_price === 0) {
            handleWizardLineItemChange(idx, "unit_price", found.unit_price)
          }
        }
      }
    } catch (err) {
      console.error("Failed to lookup product", err)
    }
  }

  // Calculation for Wizard
  const wizardSubtotal = useMemo(() => {
    return wLineItems.reduce((acc, it) => acc + (Number(it.amount) || 0), 0)
  }, [wLineItems])
  const wHasVat = wDocType === "175"
  const wizardVat = useMemo(() => {
    return wHasVat ? Math.round(wizardSubtotal * 0.07 * 100) / 100 : 0
  }, [wizardSubtotal, wHasVat])
  const wizardTotalAmount = useMemo(() => wizardSubtotal + wizardVat, [wizardSubtotal, wizardVat])

  // Calculation for Detail Voucher
  const voucherSubtotal = useMemo(() => {
    return selectedInvoiceItems.reduce((acc, it) => acc + (Number(it.amount) || 0), 0)
  }, [selectedInvoiceItems])
  const voucherHasVat = selectedInvoice?.DCDAM1 === "175" || selectedInvoice?.doc_code === "175"
  const voucherVat = useMemo(() => {
    return voucherHasVat ? Math.round(voucherSubtotal * 0.07 * 100) / 100 : 0
  }, [voucherSubtotal, voucherHasVat])
  const voucherTotalAmount = useMemo(() => voucherSubtotal + voucherVat, [voucherSubtotal, voucherVat])

  // Save New Direct Invoice
  const handleSaveNewInvoice = async () => {
    if (!wCustomerCode.trim()) {
      alert("กรุณาเลือกรหัสลูกค้าก่อนทำการบันทึก")
      setWizardStep(1)
      return
    }

    const validItems = wLineItems.filter((i) => i.product_code.trim() && i.qty > 0)
    if (validItems.length === 0) {
      alert("กรุณาระบุรหัสสินค้าและจำนวนสินค้าอย่างน้อย 1 รายการ")
      setWizardStep(2)
      return
    }

    setSavingNew(true)
    try {
      const payload = {
        doc_type: wDocType,
        doc_no: wDocNo.trim() || undefined,
        customer_code: wCustomerCode.trim(),
        invoice_date: wInvoiceDate,
        credit_days: wPaymentType === "C" ? 0 : wCreditDays,
        department_code: wDepartment,
        delivery_method: wDeliveryMethod,
        vat_pct: wHasVat ? 7.0 : 0.0,
        remarks: `${wRemarks1} ${wRemarks2}`.trim() || undefined,
        items: validItems.map((it, idx) => ({
          seq_no: idx + 1,
          product_code: it.product_code.trim(),
          shipped_qty: Number(it.qty),
          unit_price: Number(it.unit_price),
          warehouse: it.warehouse || "MKS",
        })),
      }

      const res = await fetch("/api/v1/general-sales/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const errJson = await res.json()
        throw new Error(errJson.detail || "บันทึกเอกสารไม่สำเร็จ")
      }

      const resData = await res.json()
      alert(`บันทึกเอกสารเลขที่ ${resData.doc_no} เรียบร้อยแล้ว`)
      setWizardOpen(false)
      fetchInvoices()

      // Open in Voucher mode immediately
      handleOpenPrintPreview({
        status: "A",
        doc_code: wDocType,
        doc_no: resData.doc_no,
        doc_date: Number(wInvoiceDate.split("/").reverse().join("")),
        due_date: Number(wInvoiceDate.split("/").reverse().join("")),
        customer_code: wCustomerCode,
        customer_name: wCustomerName,
        total_amount: resData.total_amount,
        balance_amount: resData.total_amount,
        department_code: wDepartment,
        currency_code: "THB",
        doc_date_formatted: wInvoiceDate,
        due_date_formatted: wInvoiceDate,
        doc_name: wDocType === "115" ? "ใบส่งสินค้า" : "ใบกำกับภาษี/ส่งของ",
      })
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSavingNew(false)
    }
  }

  // Filtered & Sorted Invoices (Newest first per AS/400)
  const sortedInvoices = useMemo(() => {
    return [...invoices].sort((a, b) => {
      const dateA = a.doc_date || 0
      const dateB = b.doc_date || 0
      if (dateA !== dateB) return dateB - dateA
      return as400SortCompare(b.doc_no, a.doc_no)
    })
  }, [invoices])

  // Pagination Calculations
  const totalPages = Math.max(1, Math.ceil(sortedInvoices.length / PAGE_SIZE))
  const paginatedInvoices = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return sortedInvoices.slice(start, start + PAGE_SIZE)
  }, [sortedInvoices, currentPage])

  // Summary Totals
  const totalAmountSum = useMemo(() => {
    return sortedInvoices.reduce((acc, row) => acc + (Number(row.total_amount) || 0), 0)
  }, [sortedInvoices])

  const totalBalanceSum = useMemo(() => {
    return sortedInvoices.reduce((acc, row) => acc + (Number(row.balance_amount) || 0), 0)
  }, [sortedInvoices])

  // Print Voucher Handler using isolated iframe (Rule 15)
  const handlePrintVoucher = () => {
    printElement("printable-area", `ใบสำคัญ_${selectedInvoice?.doc_no || "ARM140"}`)
  }

  // Action Handlers
  const handleF1Details = () => {
    if (paginatedInvoices[selectedRowIndex]) {
      handleOpenPrintPreview(paginatedInvoices[selectedRowIndex])
    } else if (paginatedInvoices.length > 0) {
      handleOpenPrintPreview(paginatedInvoices[0])
    }
  }

  const handleF2Reprint = () => {
    if (detailModalOpen) {
      handlePrintVoucher()
    } else if (paginatedInvoices[selectedRowIndex]) {
      handleOpenPrintPreview(paginatedInvoices[selectedRowIndex])
    }
  }

  const handleF3Exit = () => {
    if (detailModalOpen) setDetailModalOpen(false)
    else if (wizardOpen) setWizardOpen(false)
    else router.push("/general-sales")
  }

  const handleF10Save = () => {
    if (wizardOpen && wizardStep === 3) {
      handleSaveNewInvoice()
    }
  }

  // Keyboard Shortcuts Listener (AS/400 Standard: F1, F2, F3, F5, F6, F10, Arrow Up/Down, Enter, Esc)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleF1Details()
      } else if (e.key === "F2") {
        e.preventDefault()
        handleF2Reprint()
      } else if (e.key === "F3") {
        e.preventDefault()
        handleF3Exit()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchInvoices()
      } else if (e.key === "F6") {
        e.preventDefault()
        if (!wizardOpen && !detailModalOpen) {
          handleOpenWizard()
        }
      } else if (e.key === "F10") {
        e.preventDefault()
        handleF10Save()
      } else if (e.key === "ArrowDown") {
        if (!detailModalOpen && !wizardOpen && !customerModalOpen && !productModalOpen) {
          e.preventDefault()
          setSelectedRowIndex((prev) => Math.min(prev + 1, paginatedInvoices.length - 1))
        }
      } else if (e.key === "ArrowUp") {
        if (!detailModalOpen && !wizardOpen && !customerModalOpen && !productModalOpen) {
          e.preventDefault()
          setSelectedRowIndex((prev) => Math.max(prev - 1, 0))
        }
      } else if (e.key === "Enter") {
        if (!detailModalOpen && !wizardOpen && !customerModalOpen && !productModalOpen) {
          if (paginatedInvoices[selectedRowIndex]) {
            e.preventDefault()
            handleOpenPrintPreview(paginatedInvoices[selectedRowIndex])
          }
        }
      } else if (e.key === "Escape") {
        if (customerModalOpen) setCustomerModalOpen(false)
        else if (productModalOpen) setProductModalOpen(false)
        else if (wizardOpen) setWizardOpen(false)
        else if (detailModalOpen) setDetailModalOpen(false)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    detailModalOpen,
    wizardOpen,
    wizardStep,
    customerModalOpen,
    productModalOpen,
    paginatedInvoices,
    selectedRowIndex,
    handleSaveNewInvoice,
    handlePrintVoucher,
    fetchInvoices,
  ])

  // Filtered Customer Lookups
  const filteredCustomers = useMemo(() => {
    if (!customerSearch.trim()) return customers
    const q = customerSearch.toLowerCase().trim()
    return customers.filter(
      (c) =>
        c.customer_code.toLowerCase().includes(q) ||
        (c.customer_name && c.customer_name.toLowerCase().includes(q))
    )
  }, [customers, customerSearch])

  // Filtered Product Lookups
  const filteredProducts = useMemo(() => {
    if (!productSearch.trim()) return products
    const q = productSearch.toLowerCase().trim()
    return products.filter(
      (p) =>
        p.item_code.toLowerCase().includes(q) ||
        (p.item_name && p.item_name.toLowerCase().includes(q))
    )
  }, [products, productSearch])

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-background text-foreground">
      {/* ─── 1. Header Banner (AS/400 Standard - ARM120C Blueprint) ─────────── */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/60 bg-muted/20 shrink-0">
        <div className="flex items-center gap-2">
          <Badge className="font-mono text-xs bg-slate-900 text-white hover:bg-slate-800 shadow-sm">
            ARM140C
          </Badge>
          <span className="font-bold text-sm text-slate-800 dark:text-slate-200">
            เปิดใบส่งสินค้า / ใบกำกับภาษี (ไม่อ้างถึงใบคำสั่งซื้อจากลูกค้า / Direct Sales Invoices)
          </span>
          <span className="text-xs text-muted-foreground hidden md:inline">
            [AS/400: BIKAM1 / BIKST3 / BIKOM2]
          </span>
        </div>

        {/* Company & Branch Standard Display (Rule 5) */}
        <div className="flex items-center gap-3 text-xs">
          <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 text-slate-700 dark:text-slate-300">
            <Building2 className="h-3 w-3 text-slate-500" />
            <span>99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</span>
            <span className="font-mono text-[10px] text-slate-400">งวด 01/26 (ปี 2569)</span>
          </div>

          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 text-slate-600 gap-1 border-slate-300 cursor-pointer"
            onClick={fetchInvoices}
            title="รีเฟรชข้อมูล (F5)"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            <span className="hidden sm:inline">รีเฟรช (F5)</span>
          </Button>
        </div>
      </div>

      {/* ─── 2. Balanced 2-Row Filter Bar (AGENTS.md Rule 18 & 20) ──────────── */}
      <div className="flex flex-col gap-1.5 px-3 py-2 border-b border-border/60 bg-muted/15 shrink-0 text-xs">
        {/* Row 1: Search & Date Range */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              autoFocus
              placeholder="ค้นหาเลขที่เอกสาร, รหัสลูกค้า, ชื่อลูกค้า..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") fetchInvoices()
              }}
              className="h-7 pl-8 text-xs bg-background"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-600 dark:text-slate-300 font-medium">วันที่:</span>
            <div className="w-28">
              <AS400DatePicker
                value={dateFrom}
                onChange={setDateFrom}
                placeholder="วว/ดด/ปป"
                className="h-7 text-xs"
              />
            </div>
            <span className="text-slate-400">-</span>
            <div className="w-28">
              <AS400DatePicker
                value={dateTo}
                onChange={setDateTo}
                placeholder="วว/ดด/ปป"
                className="h-7 text-xs"
              />
            </div>
            {(dateFrom || dateTo) && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 w-7 p-0 text-slate-400 hover:text-slate-600 cursor-pointer"
                onClick={() => {
                  setDateFrom("")
                  setDateTo("")
                }}
                title="ล้างช่วงวันที่"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>

          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-3 border-slate-300 cursor-pointer"
            onClick={fetchInvoices}
          >
            ค้นหา (Enter)
          </Button>
        </div>

        {/* Row 2: Classification Filters & Keyboard Shortcuts */}
        <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 text-[11px]">ประเภท:</span>
              <select
                value={docTypeFilter}
                onChange={(e) => setDocTypeFilter(e.target.value)}
                className="h-7 px-2 border border-border rounded text-xs bg-background outline-none font-medium cursor-pointer"
              >
                <option value="ALL">ประเภทเอกสาร: ทั้งหมด ({sortedInvoices.length})</option>
                <option value="175">175 — ใบกำกับภาษี/ส่งของ (Sales Tax Invoice)</option>
                <option value="115">115 — ใบส่งสินค้า (Delivery Slip)</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 text-[11px]">แผนก:</span>
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="h-7 px-2 border border-border rounded text-xs bg-background outline-none font-medium cursor-pointer"
              >
                <option value="ALL">-- ทุกแผนกงาน (All Depts) --</option>
                {departments.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>

            {(searchQuery || docTypeFilter !== "ALL" || departmentFilter !== "ALL" || dateFrom || dateTo) && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs px-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                onClick={() => {
                  setSearchQuery("")
                  setDocTypeFilter("ALL")
                  setDepartmentFilter("ALL")
                  setDateFrom("")
                  setDateTo("")
                }}
              >
                <X className="h-3 w-3 mr-1" />
                ล้างตัวกรองทั้งหมด
              </Button>
            )}
          </div>

          <div className="text-[11px] text-muted-foreground flex items-center gap-2">
            <span>💡 ดับเบิลคลิกแถวเพื่อดูรายละเอียดและสั่งพิมพ์</span>
            <span>•</span>
            <span>F1: รายละเอียด</span>
            <span>•</span>
            <span>F2: พิมพ์ซ้ำ</span>
            <span>•</span>
            <span>F6: เปิดเอกสาร</span>
            <span>•</span>
            <span>↑/↓: นำทางแถว</span>
          </div>
        </div>
      </div>

      {/* ─── 3. Main Master Table ────────────────────────────────────────── */}
      <div className="flex-1 overflow-auto p-2">
        <div className="border border-border rounded overflow-hidden bg-card shadow-sm">
          <Table>
            <TableHeader className="bg-muted/70">
              <TableRow className="h-7 border-b border-border/80">
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-12 text-center">
                  #
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 font-mono">
                  เลขที่เอกสาร
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center font-mono">
                  วันที่เอกสาร
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center font-mono">
                  กำหนดชำระ
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 font-mono">
                  รหัสลูกค้า
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 min-w-[200px]">
                  ชื่อลูกค้า
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-36">
                  ประเภทเอกสาร
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 text-right font-mono">
                  ยอดเงินรวม
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 text-right font-mono">
                  ยอดคงค้าง
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-20 text-center">
                  สถานะ
                </TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 text-center">
                  การดำเนินการ
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={11} className="text-center py-12 text-xs text-muted-foreground">
                    <RefreshCw className="h-4 w-4 animate-spin inline-block mr-2" />
                    กำลังโหลดข้อมูลใบส่งสินค้า/ใบกำกับภาษี...
                  </TableCell>
                </TableRow>
              ) : paginatedInvoices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="text-center py-12 text-xs text-muted-foreground">
                    ไม่พบข้อมูลเอกสารตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                paginatedInvoices.map((row, idx) => (
                  <TableRow
                    key={`${row.doc_code}-${row.doc_no}-${idx}`}
                    onClick={() => setSelectedRowIndex(idx)}
                    onDoubleClick={() => handleOpenPrintPreview(row)}
                    title="ดับเบิลคลิกเพื่อดูรายละเอียดและแบบพิมพ์เอกสาร (F1)"
                    className={cn(
                      "cursor-pointer transition-colors border-b border-border/60",
                      selectedRowIndex === idx
                        ? "bg-blue-50 dark:bg-blue-950/40 ring-1 ring-blue-500 font-medium"
                        : "hover:bg-muted/40"
                    )}
                  >
                    <TableCell className="text-center font-mono text-[11px] text-muted-foreground w-12 py-1 px-2.5">
                      {(currentPage - 1) * PAGE_SIZE + idx + 1}
                    </TableCell>
                    <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400 text-xs py-1 px-2.5">
                      {row.doc_no}
                    </TableCell>
                    <TableCell className="text-center font-mono text-xs py-1 px-2.5 text-slate-600 dark:text-slate-300">
                      {row.doc_date_formatted || "-"}
                    </TableCell>
                    <TableCell className="text-center font-mono text-xs py-1 px-2.5 text-slate-600 dark:text-slate-300">
                      {row.due_date_formatted || "-"}
                    </TableCell>
                    <TableCell className="font-mono text-xs py-1 px-2.5 text-slate-700 dark:text-slate-300">
                      {row.customer_code}
                    </TableCell>
                    <TableCell className="text-xs py-1 px-2.5 truncate max-w-[240px]">
                      {row.customer_name && row.customer_name.trim() !== row.customer_code.trim()
                        ? row.customer_name
                        : "-"}
                    </TableCell>
                    <TableCell className="text-xs py-1 px-2.5">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded text-[11px] font-medium inline-block",
                          row.doc_code === "115"
                            ? "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                            : row.doc_code === "175"
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        )}
                      >
                        {row.doc_code}: {row.doc_name}
                      </span>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold py-1 px-2.5 text-slate-900 dark:text-white">
                      {formatCurrency(row.total_amount)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right font-mono text-xs py-1 px-2.5",
                        row.balance_amount > 0 ? "text-amber-700 dark:text-amber-400 font-semibold" : "text-muted-foreground"
                      )}
                    >
                      {formatCurrency(row.balance_amount)}
                    </TableCell>
                    <TableCell className="text-center py-1 px-2.5">
                      <Badge
                        variant="secondary"
                        className={cn(
                          "font-mono text-[10px] px-1.5 py-0",
                          row.status === "A"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                            : "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300"
                        )}
                      >
                        {row.status === "A" ? "สมบูรณ์" : row.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center py-1 px-2.5">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenPrintPreview(row)
                          }}
                          className="h-6 w-6 p-0 text-slate-600 hover:text-blue-600 cursor-pointer"
                          title="ดูรายละเอียด (F1)"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenPrintPreview(row)
                          }}
                          className="h-6 text-[10px] px-1.5 text-slate-600 hover:text-slate-900 gap-0.5 cursor-pointer"
                          title="พิมพ์ซ้ำ (F2)"
                        >
                          <Printer className="w-3 h-3 text-slate-500" />
                          พิมพ์
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* ─── 4. Paper Card Voucher / Detail Modal ───────────────────────── */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-background text-foreground shadow-2xl">
          <DialogHeader className="px-5 py-3 border-b bg-muted/20">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-600" />
                <DialogTitle className="text-base font-bold flex items-center gap-2">
                  <span>เอกสาร {selectedInvoice?.doc_no}</span>
                  <Badge variant="outline" className="border-blue-400 text-blue-700 font-mono">
                    {selectedInvoice?.DCDAM1 || selectedInvoice?.doc_code}
                  </Badge>
                </DialogTitle>
                <span className="text-xs text-muted-foreground hidden sm:inline">
                  — 99 บ.ระยองอีซูซุเซลส์ จก. (00 สำนักงานใหญ่)
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handlePrintVoucher}
                  className="h-7 text-xs border-slate-300 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 mr-1 text-slate-600" />
                  พิมพ์เอกสาร (F2)
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setDetailModalOpen(false)}
                  className="h-7 w-7 p-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </DialogHeader>

          {/* Modal Tabs */}
          <div className="flex-1 overflow-y-auto p-5">
            {detailLoading ? (
              <div className="h-64 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                <RefreshCw className="w-8 h-8 animate-spin text-blue-600" />
                <span className="text-sm">กำลังโหลดรายละเอียดเอกสาร...</span>
              </div>
            ) : selectedInvoice ? (
              <Tabs value={detailTab} onValueChange={setDetailTab} className="w-full">
                <TabsList className="grid grid-cols-3 mb-4 bg-muted/50 p-1">
                  <TabsTrigger value="voucher" className="text-xs">
                    แบบพิมพ์ใบสำคัญ (Voucher)
                  </TabsTrigger>
                  <TabsTrigger value="header" className="text-xs">
                    ข้อมูลหัวเอกสาร (SCRN04)
                  </TabsTrigger>
                  <TabsTrigger value="items" className="text-xs">
                    รายการสินค้า ({selectedInvoiceItems.length})
                  </TabsTrigger>
                </TabsList>

                {/* ─── TAB 1: Paper Card Voucher Print Preview ───────────────── */}
                <TabsContent value="voucher" className="pt-1">
                  <div
                    id="printable-area"
                    className="bg-white text-slate-900 border border-slate-300 p-8 rounded shadow-2xl max-w-3xl mx-auto font-sans text-xs leading-relaxed"
                  >
                    {/* Header */}
                    <div className="flex justify-between items-start border-b-2 border-slate-800 pb-4">
                      <div>
                        <h2 className="text-base font-bold text-slate-900">
                          บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)
                        </h2>
                        <p className="text-[11px] text-slate-600">
                          456 ถนนสุขุมวิท ตำบลเนินพระ อำเภอเมืองระยอง จังหวัดระยอง 21000
                        </p>
                        <p className="text-[11px] text-slate-600">
                          เลขประจำตัวผู้เสียภาษีอากร: 0215536000123 • โทร. 038-611234
                        </p>
                      </div>
                      <div className="text-right">
                        <h3 className="text-sm font-bold tracking-tight text-blue-900 uppercase">
                          {selectedInvoice.DCDAM1 === "115" || selectedInvoice.doc_code === "115"
                            ? "ใบส่งสินค้า (DELIVERY SLIP)"
                            : "ใบส่งสินค้า / ใบกำกับภาษี (DELIVERY ORDER / TAX INVOICE)"}
                        </h3>
                        <p className="text-xs font-mono font-bold text-slate-800 mt-1">
                          เลขที่: {selectedInvoice.doc_no}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          วันที่: {selectedInvoice.doc_date_formatted || "-"}
                        </p>
                      </div>
                    </div>

                    {/* Customer & Terms */}
                    <div className="grid grid-cols-2 gap-4 my-4 py-2 border-b border-slate-200 text-[11px]">
                      <div>
                        <span className="font-bold text-slate-700">ชื่อลูกค้า: </span>
                        <span className="font-semibold text-slate-900">
                          {selectedInvoice.customer_name}
                        </span>
                        <br />
                        <span className="font-bold text-slate-700">รหัสลูกค้า: </span>
                        <span className="font-mono text-slate-800">
                          {selectedInvoice.customer_code}
                        </span>
                        <br />
                        <span className="font-bold text-slate-700">ที่อยู่: </span>
                        <span className="text-slate-600">
                          {selectedInvoice.customer_address1 || "จังหวัดระยอง"}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-slate-700">เงื่อนไขการชำระ: </span>
                        <span>
                          {selectedInvoice.credit_days && selectedInvoice.credit_days > 0
                            ? `เครดิต ${selectedInvoice.credit_days} วัน`
                            : "เงินสด (Cash)"}
                        </span>
                        <br />
                        <span className="font-bold text-slate-700">กำหนดชำระ: </span>
                        <span className="font-mono font-semibold text-amber-800">
                          {selectedInvoice.due_date_formatted || "-"}
                        </span>
                        <br />
                        <span className="font-bold text-slate-700">แผนก: </span>
                        <span>
                          {departments.find((d) => d.code === selectedInvoice.department_code)?.name
                            ? `${selectedInvoice.department_code} — ${
                                departments.find((d) => d.code === selectedInvoice.department_code)?.name
                              }`
                            : selectedInvoice.department_code || "62 — ฝ่ายขายทั่วไป"}
                        </span>
                      </div>
                    </div>

                    {/* Table of Items */}
                    <table className="w-full text-left border-collapse my-3 text-[11px]">
                      <thead>
                        <tr className="border-y-2 border-slate-800 bg-slate-50 font-bold">
                          <th className="py-1.5 px-2 text-center w-8">ลำดับ</th>
                          <th className="py-1.5 px-2 w-28 font-mono">รหัสสินค้า</th>
                          <th className="py-1.5 px-2">รายการสินค้า / รายละเอียด</th>
                          <th className="py-1.5 px-2 text-center w-16 font-mono">คลัง</th>
                          <th className="py-1.5 px-2 text-right w-16">จำนวน</th>
                          <th className="py-1.5 px-2 text-right w-24">ราคา/หน่วย</th>
                          <th className="py-1.5 px-2 text-right w-28">จำนวนเงิน</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedInvoiceItems.map((it, idx) => (
                          <tr key={idx}>
                            <td className="py-1.5 px-2 text-center font-mono">{idx + 1}</td>
                            <td className="py-1.5 px-2 font-mono font-medium text-slate-800">
                              {it.product_code}
                            </td>
                            <td className="py-1.5 px-2 font-medium text-slate-900">
                              {it.product_name}
                            </td>
                            <td className="py-1.5 px-2 text-center font-mono text-slate-500">
                              {it.warehouse || "MKS"}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono">{it.qty}</td>
                            <td className="py-1.5 px-2 text-right font-mono">
                              {formatCurrency(it.unit_price)}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono font-semibold">
                              {formatCurrency(it.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {/* Summary Block */}
                    <div className="border-t-2 border-slate-800 pt-3 mt-4">
                      <div className="flex justify-between items-start gap-4">
                        <div className="flex-1 bg-slate-50 p-2.5 rounded border border-slate-200">
                          <span className="font-bold text-slate-700 text-[10px] block">
                            จำนวนเงินตัวอักษร:
                          </span>
                          <span className="text-xs font-semibold text-blue-900">
                            ( {thaiBahtText(voucherTotalAmount || selectedInvoice.total_amount)} )
                          </span>
                        </div>

                        <div className="w-64 space-y-1.5 text-right text-[11px]">
                          <div className="flex justify-between">
                            <span className="text-slate-600">มูลค่าสินค้าก่อนภาษี:</span>
                            <span className="font-mono font-semibold">
                              {formatCurrency(voucherSubtotal)}
                            </span>
                          </div>
                          {voucherHasVat && (
                            <div className="flex justify-between text-slate-600">
                              <span>ภาษีมูลค่าเพิ่ม (7%):</span>
                              <span className="font-mono font-semibold">
                                {formatCurrency(voucherVat)}
                              </span>
                            </div>
                          )}
                          <div className="flex justify-between border-t border-slate-400 pt-1 text-xs font-bold text-slate-900">
                            <span>จำนวนเงินรวมสุทธิ:</span>
                            <span className="font-mono text-sm text-blue-900 font-bold">
                              {formatCurrency(voucherTotalAmount || selectedInvoice.total_amount)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 4-Signature Blocks (Rule 15) */}
                    <div className="grid grid-cols-4 gap-4 mt-10 pt-4 border-t border-slate-300 text-center text-[10px]">
                      <div>
                        <div className="border-b border-slate-400 pb-7 mb-1"></div>
                        <span className="font-bold text-slate-700">ผู้จัดทำเอกสาร</span>
                        <p className="text-slate-500 text-[9px] mt-0.5">วันที่ ..../..../....</p>
                      </div>
                      <div>
                        <div className="border-b border-slate-400 pb-7 mb-1"></div>
                        <span className="font-bold text-slate-700">ผู้ตรวจสอบ</span>
                        <p className="text-slate-500 text-[9px] mt-0.5">วันที่ ..../..../....</p>
                      </div>
                      <div>
                        <div className="border-b border-slate-400 pb-7 mb-1"></div>
                        <span className="font-bold text-slate-700">ผู้ส่งมอบสินค้า</span>
                        <p className="text-slate-500 text-[9px] mt-0.5">วันที่ ..../..../....</p>
                      </div>
                      <div>
                        <div className="border-b border-slate-400 pb-7 mb-1"></div>
                        <span className="font-bold text-slate-700">ผู้รับสินค้า / บริการ</span>
                        <p className="text-slate-500 text-[9px] mt-0.5">วันที่ ..../..../....</p>
                      </div>
                    </div>
                  </div>
                </TabsContent>

                {/* ─── TAB 2: Header Info (SCRN04) ─────────────────────────── */}
                <TabsContent value="header" className="pt-1 space-y-3">
                  <div className="grid grid-cols-2 gap-3 border p-3 rounded bg-muted/20 text-xs">
                    <div>
                      <label className="text-muted-foreground block mb-0.5">บริษัท</label>
                      <div className="font-medium text-slate-800">99 — บ.ระยองอีซูซุเซลส์ จก.</div>
                    </div>
                    <div>
                      <label className="text-muted-foreground block mb-0.5">สาขา</label>
                      <div className="font-medium text-slate-800">00 — สำนักงานใหญ่</div>
                    </div>
                    <div>
                      <label className="text-muted-foreground block mb-0.5">เลขที่เอกสาร</label>
                      <div className="font-mono font-bold text-red-700 dark:text-red-400 text-sm">
                        {selectedInvoice.doc_no}
                      </div>
                    </div>
                    <div>
                      <label className="text-muted-foreground block mb-0.5">ประเภทเอกสาร</label>
                      <div className="font-medium">{selectedInvoice.doc_name || selectedInvoice.doc_code}</div>
                    </div>
                    <div>
                      <label className="text-muted-foreground block mb-0.5">วันที่เอกสาร</label>
                      <div className="font-mono">{selectedInvoice.doc_date_formatted || "-"}</div>
                    </div>
                    <div>
                      <label className="text-muted-foreground block mb-0.5">กำหนดชำระ</label>
                      <div className="font-mono text-amber-800 font-semibold">
                        {selectedInvoice.due_date_formatted || "-"}
                      </div>
                    </div>
                    <div>
                      <label className="text-muted-foreground block mb-0.5">รหัสลูกค้า</label>
                      <div className="font-mono font-bold text-red-700 dark:text-red-400">
                        {selectedInvoice.customer_code}
                      </div>
                    </div>
                    <div>
                      <label className="text-muted-foreground block mb-0.5">ชื่อลูกค้า</label>
                      <div className="font-semibold text-slate-900">{selectedInvoice.customer_name}</div>
                    </div>
                    <div>
                      <label className="text-muted-foreground block mb-0.5">เงื่อนไขเครดิต</label>
                      <div>{selectedInvoice.credit_days || 30} วัน</div>
                    </div>
                    <div>
                      <label className="text-muted-foreground block mb-0.5">แผนกงาน</label>
                      <div>
                        {departments.find((d) => d.code === selectedInvoice.department_code)?.name
                          ? `${selectedInvoice.department_code} — ${
                              departments.find((d) => d.code === selectedInvoice.department_code)?.name
                            }`
                          : selectedInvoice.department_code || "62 — ฝ่ายขายทั่วไป"}
                      </div>
                    </div>
                  </div>
                </TabsContent>

                {/* ─── TAB 3: Line Items ───────────────────────────────────── */}
                <TabsContent value="items" className="pt-1">
                  <div className="border rounded overflow-hidden">
                    <Table>
                      <TableHeader className="bg-muted/70">
                        <TableRow className="h-7 text-[11px]">
                          <TableHead className="w-10 text-center">ลำดับ</TableHead>
                          <TableHead className="w-28 font-mono">รหัสสินค้า</TableHead>
                          <TableHead>รายการสินค้า</TableHead>
                          <TableHead className="w-16 text-center font-mono">คลัง</TableHead>
                          <TableHead className="w-20 text-right">จำนวน</TableHead>
                          <TableHead className="w-24 text-right">ราคา/หน่วย</TableHead>
                          <TableHead className="w-28 text-right font-mono">จำนวนเงิน</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selectedInvoiceItems.map((it, i) => (
                          <TableRow key={i} className="h-7 text-xs">
                            <TableCell className="text-center font-mono text-[11px]">{i + 1}</TableCell>
                            <TableCell className="font-mono font-medium text-slate-800">
                              {it.product_code}
                            </TableCell>
                            <TableCell>{it.product_name}</TableCell>
                            <TableCell className="text-center font-mono">{it.warehouse || "MKS"}</TableCell>
                            <TableCell className="text-right font-mono font-medium">{it.qty}</TableCell>
                            <TableCell className="text-right font-mono">{formatCurrency(it.unit_price)}</TableCell>
                            <TableCell className="text-right font-mono font-semibold">
                              {formatCurrency(it.amount)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </TabsContent>
              </Tabs>
            ) : null}
          </div>

          <DialogFooter className="px-5 py-2.5 border-t bg-muted/20 flex items-center justify-between">
            <span className="text-xs text-muted-foreground">กดปุ่ม Esc หรือ F3 เพื่อปิดหน้าต่าง</span>
            <Button
              variant="outline"
              size="sm"
              className="text-xs cursor-pointer"
              onClick={() => setDetailModalOpen(false)}
            >
              ปิด (F3 / Esc)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── 5. Direct Sales Invoice Wizard (F6) ────────────────────────── */}
      <Dialog open={wizardOpen} onOpenChange={setWizardOpen}>
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto p-4 bg-background text-foreground shadow-2xl">
          <DialogHeader className="border-b pb-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4 text-emerald-600" />
                <DialogTitle className="text-sm font-bold">
                  เปิดใบส่งสินค้า / ใบกำกับภาษี ไม่อ้างถึงคำสั่งซื้อ (ARM140C)
                </DialogTitle>
              </div>
              <div className="flex items-center gap-1 text-xs">
                <span
                  className={cn(
                    "px-2 py-0.5 rounded font-medium",
                    wizardStep === 1 ? "bg-emerald-600 text-white" : "bg-muted text-muted-foreground"
                  )}
                >
                  1. หัวเอกสาร (SCRN04)
                </span>
                <ArrowRight className="h-3 w-3 text-muted-foreground" />
                <span
                  className={cn(
                    "px-2 py-0.5 rounded font-medium",
                    wizardStep === 2 ? "bg-emerald-600 text-white" : "bg-muted text-muted-foreground"
                  )}
                >
                  2. รายการสินค้า (UPDSFL)
                </span>
                <ArrowRight className="h-3 w-3 text-muted-foreground" />
                <span
                  className={cn(
                    "px-2 py-0.5 rounded font-medium",
                    wizardStep === 3 ? "bg-emerald-600 text-white" : "bg-muted text-muted-foreground"
                  )}
                >
                  3. สรุปและบันทึก
                </span>
              </div>
            </div>
          </DialogHeader>

          {/* STEP 1: Document Header (SCRN04) */}
          {wizardStep === 1 && (
            <div className="space-y-4 py-2 text-xs">
              {/* Company & Branch Standard (Rule 5) */}
              <div className="grid grid-cols-2 gap-3 border p-3 rounded bg-muted/10">
                <div>
                  <span className="text-muted-foreground block mb-0.5">บริษัท</span>
                  <span className="font-bold text-red-700 dark:text-red-400">
                    99 — บ.ระยองอีซูซุเซลส์ จก.
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block mb-0.5">สาขา</span>
                  <span className="font-bold text-red-700 dark:text-red-400">
                    00 — สำนักงานใหญ่
                  </span>
                </div>
              </div>

              {/* Doc Type Selector */}
              <div>
                <label className="font-semibold block mb-1">ประเภทเอกสาร:</label>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant={wDocType === "175" ? "default" : "outline"}
                    className={cn(
                      "text-xs h-9 justify-start font-medium cursor-pointer",
                      wDocType === "175" ? "bg-emerald-700 text-white" : ""
                    )}
                    onClick={() => setWDocType("175")}
                  >
                    175 — ใบส่งสินค้า / ใบกำกับภาษี (ขายตรง)
                  </Button>
                  <Button
                    type="button"
                    variant={wDocType === "115" ? "default" : "outline"}
                    className={cn(
                      "text-xs h-9 justify-start font-medium cursor-pointer",
                      wDocType === "115" ? "bg-emerald-700 text-white" : ""
                    )}
                    onClick={() => setWDocType("115")}
                  >
                    115 — ใบส่งสินค้าชั่วคราว (ไม่ออกใบกำกับ)
                  </Button>
                </div>
              </div>

              {/* Customer Lookup & Date */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="text-xs font-bold block mb-1">
                    รหัสลูกค้า (Customer Code) *
                  </label>
                  <div className="flex gap-2">
                    <Input
                      value={wCustomerCode}
                      onChange={(e) => setWCustomerCode(e.target.value)}
                      onBlur={handleCustomerCodeBlur}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault()
                          handleCustomerCodeBlur()
                        }
                      }}
                      maxLength={10}
                      className="font-mono text-sm bg-background"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        fetchCustomers()
                        setCustomerModalOpen(true)
                      }}
                      className="border-slate-300 whitespace-nowrap text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>ค้นหา (F4)</span>
                    </Button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1">
                    วันที่เอกสาร (DD/MM/YY) *
                  </label>
                  <AS400DatePicker value={wInvoiceDate} onChange={setWInvoiceDate} />
                </div>
              </div>

              {/* Customer Name & Address */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold block mb-1">ชื่อลูกค้า</label>
                  <Input
                    value={wCustomerName}
                    onChange={(e) => setWCustomerName(e.target.value)}
                    className="text-sm bg-background"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold block mb-1">ที่อยู่ลูกค้า</label>
                  <Input
                    value={wCustomerAddress}
                    onChange={(e) => setWCustomerAddress(e.target.value)}
                    className="text-sm bg-background"
                  />
                </div>
              </div>

              {/* Terms & Classification */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2 border-t">
                <div>
                  <label className="text-xs font-bold block mb-1">ประเภทการชำระ</label>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant={wPaymentType === "C" ? "default" : "outline"}
                      size="sm"
                      onClick={() => {
                        setWPaymentType("C")
                        setWCreditDays(0)
                      }}
                      className={cn(
                        "flex-1 text-xs h-9 cursor-pointer",
                        wPaymentType === "C" ? "bg-blue-700 text-white" : ""
                      )}
                    >
                      เงินสด (C)
                    </Button>
                    <Button
                      type="button"
                      variant={wPaymentType === "R" ? "default" : "outline"}
                      size="sm"
                      onClick={() => {
                        setWPaymentType("R")
                        if (wCreditDays === 0) setWCreditDays(30)
                      }}
                      className={cn(
                        "flex-1 text-xs h-9 cursor-pointer",
                        wPaymentType === "R" ? "bg-blue-700 text-white" : ""
                      )}
                    >
                      เงินเชื่อ (R)
                    </Button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1">เครดิต (วัน)</label>
                  <Input
                    type="number"
                    value={wCreditDays}
                    disabled={wPaymentType === "C"}
                    onChange={(e) => setWCreditDays(Number(e.target.value) || 0)}
                    onFocus={(e) => e.target.select()}
                    className="font-mono text-sm bg-background"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1">แผนกงาน</label>
                  <select
                    value={wDepartment}
                    onChange={(e) => setWDepartment(e.target.value)}
                    className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs outline-none cursor-pointer"
                  >
                    {departments.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1">วิธีจัดส่ง</label>
                  <select
                    value={wDeliveryMethod}
                    onChange={(e) => setWDeliveryMethod(e.target.value)}
                    className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs outline-none cursor-pointer"
                  >
                    <option value="L">L — บริษัทจัดส่ง (Delivery)</option>
                    <option value="R">R — ลูกค้ารับเอง (Pick up)</option>
                  </select>
                </div>
              </div>

              {/* Remarks with Quick Chips */}
              <div className="space-y-2 pt-2 border-t">
                <label className="text-xs font-bold block">บันทึกเพิ่มเติม / หมายเหตุ</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {COMMON_REMARKS.map((chip, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        if (!wRemarks1) setWRemarks1(chip)
                        else if (!wRemarks2) setWRemarks2(chip)
                      }}
                      className="px-2 py-0.5 text-[11px] rounded bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground border border-border/60 transition-colors cursor-pointer"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>
                <Input
                  value={wRemarks1}
                  onChange={(e) => setWRemarks1(e.target.value)}
                  maxLength={50}
                  className="text-xs h-8 bg-background"
                />
                <Input
                  value={wRemarks2}
                  onChange={(e) => setWRemarks2(e.target.value)}
                  maxLength={50}
                  className="text-xs h-8 bg-background"
                />
              </div>
            </div>
          )}

          {/* STEP 2: Line Items (SCRN06 / UPDSFL) */}
          {wizardStep === 2 && (
            <div className="space-y-4 py-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  รายการสินค้าสำหรับออกใบกำกับภาษี/ส่งของ
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleAddWizardLineItem}
                  className="text-xs h-7 border-emerald-600 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  เพิ่มรายการสินค้า
                </Button>
              </div>

              <div className="border rounded overflow-hidden">
                <Table>
                  <TableHeader className="bg-muted/70">
                    <TableRow className="h-7 text-[11px]">
                      <TableHead className="w-8 text-center">#</TableHead>
                      <TableHead className="w-36">รหัสสินค้า *</TableHead>
                      <TableHead>รายละเอียดสินค้า</TableHead>
                      <TableHead className="w-20 text-center font-mono">คลัง</TableHead>
                      <TableHead className="w-20 text-right">จำนวน</TableHead>
                      <TableHead className="w-24 text-right">ราคา/หน่วย</TableHead>
                      <TableHead className="w-20 text-right">ส่วนลด</TableHead>
                      <TableHead className="w-28 text-right">จำนวนเงิน</TableHead>
                      <TableHead className="w-8 text-center"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {wLineItems.map((item, idx) => (
                      <TableRow key={item.id} className="h-8">
                        <TableCell className="text-center font-mono text-[11px]">{idx + 1}</TableCell>
                        <TableCell>
                          <div className="flex gap-1 items-center">
                            <Input
                              value={item.product_code}
                              onChange={(e) =>
                                handleWizardLineItemChange(idx, "product_code", e.target.value.toUpperCase())
                              }
                              onBlur={() => handleProductCodeBlur(idx, item.product_code)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault()
                                  handleProductCodeBlur(idx, item.product_code)
                                }
                              }}
                              maxLength={20}
                              className="font-mono text-xs h-8 bg-background uppercase"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setActiveLineIndexForProduct(idx)
                                fetchProducts()
                                setProductModalOpen(true)
                              }}
                              className="h-8 w-8 p-0 text-slate-500 cursor-pointer"
                              title="ค้นหาสินค้า"
                            >
                              <Search className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Input
                            value={item.product_name}
                            onChange={(e) =>
                              handleWizardLineItemChange(idx, "product_name", e.target.value)
                            }
                            className="text-xs h-8 bg-background"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            value={item.warehouse}
                            onChange={(e) =>
                              handleWizardLineItemChange(idx, "warehouse", e.target.value.toUpperCase())
                            }
                            maxLength={5}
                            className="font-mono text-xs h-8 text-center bg-background uppercase"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            min="1"
                            value={item.qty}
                            onChange={(e) => handleWizardLineItemChange(idx, "qty", e.target.value)}
                            onFocus={(e) => e.target.select()}
                            className="font-mono text-xs h-8 text-right bg-background"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            step="0.01"
                            value={item.unit_price}
                            onChange={(e) =>
                              handleWizardLineItemChange(idx, "unit_price", e.target.value)
                            }
                            onFocus={(e) => e.target.select()}
                            className="font-mono text-xs h-8 text-right bg-background"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            step="0.01"
                            value={item.discount}
                            onChange={(e) =>
                              handleWizardLineItemChange(idx, "discount", e.target.value)
                            }
                            onFocus={(e) => e.target.select()}
                            className="font-mono text-xs h-8 text-right bg-background"
                          />
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold text-xs">
                          {formatCurrency(item.amount)}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={wLineItems.length <= 1}
                            onClick={() => handleRemoveWizardLineItem(idx)}
                            className="h-7 w-7 p-0 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Total preview */}
              <div className="flex justify-end p-2 bg-muted/10 rounded">
                <div className="space-y-1 text-right text-xs">
                  <div className="flex justify-between w-64">
                    <span className="text-muted-foreground">ยอดรวมสินค้า:</span>
                    <span className="font-mono font-semibold">{formatCurrency(wizardSubtotal)} บาท</span>
                  </div>
                  {wHasVat && (
                    <div className="flex justify-between w-64">
                      <span className="text-muted-foreground">ภาษีมูลค่าเพิ่ม 7%:</span>
                      <span className="font-mono font-semibold">{formatCurrency(wizardVat)} บาท</span>
                    </div>
                  )}
                  <div className="flex justify-between w-64 font-bold border-t pt-1">
                    <span>ยอดรวมสุทธิ:</span>
                    <span className="font-mono text-emerald-800 text-sm">
                      {formatCurrency(wizardTotalAmount)} บาท
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Summary and Confirmation (SCRN08) */}
          {wizardStep === 3 && (
            <div className="space-y-4 py-2 text-xs">
              <div className="border p-3 rounded bg-muted/10 space-y-2">
                <div className="font-semibold text-slate-800 dark:text-slate-200 border-b pb-1">
                  ตรวจสอบข้อมูลการออกเอกสาร
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-muted-foreground">ประเภทเอกสาร: </span>
                    <span className="font-medium">
                      {wDocType === "175" ? "175 — ใบส่งสินค้า/ใบกำกับภาษี" : "115 — ใบส่งสินค้า"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">วันที่ออกเอกสาร: </span>
                    <span className="font-mono">{wInvoiceDate}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">ลูกค้า: </span>
                    <span className="font-medium">
                      {wCustomerCode} — {wCustomerName}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">เงื่อนไขการชำระ: </span>
                    <span>
                      {wPaymentType === "C" ? "เงินสด (Cash)" : `เครดิต ${wCreditDays} วัน`}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">แผนกงาน: </span>
                    <span>
                      {departments.find((d) => d.code === wDepartment)?.name
                        ? `${wDepartment} — ${departments.find((d) => d.code === wDepartment)?.name}`
                        : wDepartment}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">จำนวนรายการสินค้า: </span>
                    <span className="font-mono font-bold">
                      {wLineItems.filter((i) => i.product_code.trim()).length} รายการ
                    </span>
                  </div>
                </div>
              </div>

              {/* Total Calculation Card */}
              <div className="grid grid-cols-2 gap-4 border border-slate-300 p-3 rounded bg-slate-50/50">
                <div className="flex flex-col justify-center">
                  <span className="text-slate-500 text-[11px] mb-1">จำนวนเงินตัวอักษร:</span>
                  <strong className="text-slate-800 text-xs">
                    ( {thaiBahtText(wizardTotalAmount)} )
                  </strong>
                </div>
                <div className="space-y-1 text-right text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>ราคาสินค้ารวม (Subtotal):</span>
                    <span className="font-mono">{formatCurrency(wizardSubtotal)} บาท</span>
                  </div>
                  {wHasVat && (
                    <div className="flex justify-between text-slate-600">
                      <span>ภาษีมูลค่าเพิ่ม 7% (V.A.T.):</span>
                      <span className="font-mono">{formatCurrency(wizardVat)} บาท</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1 border-t border-slate-300">
                    <strong className="text-slate-800">ยอดเงินรวมทั้งสิ้น:</strong>
                    <strong className="font-mono text-base text-emerald-800">
                      {formatCurrency(wizardTotalAmount)} บาท
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Wizard Footer Controls */}
          <DialogFooter className="border-t pt-2 flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (wizardStep === 1) setWizardOpen(false)
                else setWizardStep((prev) => (prev - 1) as any)
              }}
              className="text-xs cursor-pointer"
            >
              {wizardStep === 1 ? "ยกเลิก (F3 / Esc)" : "ย้อนกลับ"}
            </Button>

            <div className="flex items-center gap-2">
              {wizardStep < 3 ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (wizardStep === 1) {
                      if (!wCustomerCode.trim()) {
                        alert("กรุณาระบุรหัสลูกค้า")
                        return
                      }
                      setWizardStep(2)
                    } else if (wizardStep === 2) {
                      const valid = wLineItems.filter((i) => i.product_code.trim() && i.qty > 0)
                      if (valid.length === 0) {
                        alert("กรุณาระบุรหัสสินค้าและจำนวนสินค้าอย่างน้อย 1 รายการ")
                        return
                      }
                      setWizardStep(3)
                    }
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs cursor-pointer"
                >
                  ถัดไป (Next)
                  <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  disabled={savingNew}
                  onClick={handleSaveNewInvoice}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs cursor-pointer"
                >
                  {savingNew ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 mr-1 animate-spin" />
                      กำลังบันทึก...
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5 mr-1" />
                      บันทึกเอกสาร (F10)
                    </>
                  )}
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── 6. Customer Search Dialog (F4) ─────────────────────────────── */}
      <Dialog open={customerModalOpen} onOpenChange={setCustomerModalOpen}>
        <DialogContent className="max-w-xl max-h-[80vh] flex flex-col p-4 bg-background text-foreground shadow-2xl">
          <DialogHeader className="border-b pb-2">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Search className="w-4 h-4 text-blue-600" />
              ค้นหารหัสลูกค้า (Customer Lookup)
            </DialogTitle>
          </DialogHeader>

          <div className="py-2">
            <Input
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="ค้นหาด้วยรหัสหรือชื่อลูกค้า..."
              className="text-xs h-8 bg-background"
            />
          </div>

          <div className="flex-1 overflow-y-auto border rounded max-h-60">
            <Table>
              <TableHeader className="bg-muted/70">
                <TableRow className="h-7 text-[11px]">
                  <TableHead className="w-24 font-mono">รหัสลูกค้า</TableHead>
                  <TableHead>ชื่อลูกค้า</TableHead>
                  <TableHead className="w-16 text-right">เครดิต</TableHead>
                  <TableHead className="w-16 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customersLoading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-6 text-xs text-muted-foreground">
                      กำลังโหลดข้อมูลลูกค้า...
                    </TableCell>
                  </TableRow>
                ) : filteredCustomers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-6 text-xs text-muted-foreground">
                      ไม่พบข้อมูลลูกค้า
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredCustomers.map((c) => (
                    <TableRow
                      key={c.customer_code}
                      onClick={() => handleSelectCustomer(c)}
                      className="cursor-pointer hover:bg-muted/40 h-7 text-xs"
                    >
                      <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                        {c.customer_code}
                      </TableCell>
                      <TableCell className="truncate max-w-[200px]">{c.customer_name}</TableCell>
                      <TableCell className="text-right font-mono">{c.credit_days || 0} วัน</TableCell>
                      <TableCell className="text-center">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 text-[10px] text-blue-600 hover:bg-blue-50 cursor-pointer"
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

          <DialogFooter className="border-t pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCustomerModalOpen(false)}
              className="text-xs cursor-pointer"
            >
              ปิด (Esc)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── 7. Product Search Dialog (F4) ──────────────────────────────── */}
      <Dialog open={productModalOpen} onOpenChange={setProductModalOpen}>
        <DialogContent className="max-w-xl max-h-[80vh] flex flex-col p-4 bg-background text-foreground shadow-2xl">
          <DialogHeader className="border-b pb-2">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-emerald-600" />
              ค้นหารหัสสินค้า (Product Lookup)
            </DialogTitle>
          </DialogHeader>

          <div className="py-2">
            <Input
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="ค้นหาด้วยรหัสสินค้าหรือชื่อรุ่น..."
              className="text-xs h-8 bg-background"
            />
          </div>

          <div className="flex-1 overflow-y-auto border rounded max-h-60">
            <Table>
              <TableHeader className="bg-muted/70">
                <TableRow className="h-7 text-[11px]">
                  <TableHead className="w-32 font-mono">รหัสสินค้า</TableHead>
                  <TableHead>ชื่อสินค้า</TableHead>
                  <TableHead className="w-24 text-right">ราคา/หน่วย</TableHead>
                  <TableHead className="w-16 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {productsLoading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-6 text-xs text-muted-foreground">
                      กำลังโหลดข้อมูลสินค้า...
                    </TableCell>
                  </TableRow>
                ) : filteredProducts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-6 text-xs text-muted-foreground">
                      ไม่พบข้อมูลสินค้า
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredProducts.map((p) => (
                    <TableRow
                      key={p.item_code}
                      onClick={() => handleSelectProduct(p)}
                      className="cursor-pointer hover:bg-muted/40 h-7 text-xs"
                    >
                      <TableCell className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {p.item_code}
                      </TableCell>
                      <TableCell className="truncate max-w-[200px]">{p.item_name}</TableCell>
                      <TableCell className="text-right font-mono">{formatCurrency(p.unit_price)}</TableCell>
                      <TableCell className="text-center">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 text-[10px] text-emerald-600 hover:bg-emerald-50 cursor-pointer"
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

          <DialogFooter className="border-t pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setProductModalOpen(false)}
              className="text-xs cursor-pointer"
            >
              ปิด (Esc)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── 8. Bottom Sticky Footer (AS/400 Standard - Rule 13) ──────────── */}
      <footer className="flex items-center justify-between px-3 py-1.5 border-t border-border/80 bg-background/95 shrink-0 text-xs shadow-xs mt-auto">
        {/* Counters & Amount Summary */}
        <div className="flex items-center gap-3 text-slate-600 dark:text-slate-400 flex-wrap">
          <span>
            รวมทั้งหมด: <strong className="text-foreground font-mono">{sortedInvoices.length}</strong> ฉบับ
          </span>
          <span>•</span>
          <span>
            ยอดเงินรวม:{" "}
            <strong className="text-emerald-800 dark:text-emerald-400 font-mono font-semibold">
              {formatCurrency(totalAmountSum)}
            </strong>{" "}
            บาท
          </span>
          <span>•</span>
          <span>
            ยอดคงค้าง:{" "}
            <strong className="text-amber-800 dark:text-amber-400 font-mono font-semibold">
              {formatCurrency(totalBalanceSum)}
            </strong>{" "}
            บาท
          </span>
        </div>

        {/* Pagination Controls */}
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-muted-foreground cursor-pointer"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="text-[11px] font-mono text-muted-foreground px-1">
            {currentPage} / {totalPages}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-muted-foreground cursor-pointer"
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage >= totalPages}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* Bottom AS/400 Action Keys */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            className="h-7 text-xs px-2.5 gap-1 bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
            onClick={handleOpenWizard}
          >
            <Plus className="h-3.5 w-3.5" />
            เปิดเอกสาร (F6)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-blue-400 text-blue-800 hover:bg-blue-50 cursor-pointer"
            onClick={handleF1Details}
          >
            <Eye className="h-3.5 w-3.5 text-blue-600" />
            รายละเอียด (F1)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-slate-300 cursor-pointer"
            onClick={handleF2Reprint}
          >
            <Printer className="h-3.5 w-3.5 text-slate-600" />
            พิมพ์ซ้ำ (F2)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50 cursor-pointer"
            onClick={() => {
              exportReportToExcel({
                reportCode: "ARM140C",
                reportTitle: "เปิดใบส่งสินค้า/ใบกำกับภาษี (ไม่อ้างถึงใบคำสั่งซื้อ)",
                params: {
                  "ประเภทเอกสาร": docTypeFilter,
                  "แผนก": departmentFilter,
                  "ค้นหา": searchQuery || "-",
                },
                headers: [
                  "เลขที่เอกสาร",
                  "วันที่",
                  "ครบกำหนด",
                  "รหัสลูกค้า",
                  "ชื่อลูกค้า",
                  "ประเภทเอกสาร",
                  "ยอดรวม",
                  "ยอดคงค้าง",
                  "สถานะ",
                ],
                rows: sortedInvoices.map((inv) => [
                  inv.doc_no,
                  inv.doc_date_formatted,
                  inv.due_date_formatted,
                  inv.customer_code,
                  inv.customer_name,
                  inv.doc_name,
                  inv.total_amount,
                  inv.balance_amount,
                  inv.status,
                ]),
              })
            }}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            ส่งออก Excel (.xlsx)
          </Button>
          <Button
            size="sm"
            variant="default"
            className="h-7 text-xs px-3 gap-1 bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
            onClick={handleF3Exit}
          >
            <LogOut className="h-3.5 w-3.5" />
            ออก (F3)
          </Button>
        </div>
      </footer>
    </div>
  )
}
