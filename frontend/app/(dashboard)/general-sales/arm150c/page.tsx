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
  ArrowRight,
  Eye,
  AlertCircle,
  FileCheck2,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { printElement } from "@/lib/print-utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

// AGENTS.md Rule: PAGE_SIZE = 10 according to AS/400 screen standard
const PAGE_SIZE = 10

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
  CMPAM1?: string
  BRNAM1?: string
  YARAM1?: number
  CNOAM1?: string
  DCDAM1?: string
  DNOAM1?: string
  SEQAM1?: number
  AMTAM1?: number
  BALAM1?: number
  IDTAM1?: number
  DDTAM1?: number
  CYTAM1?: string
  STSAM1?: string
  DEPAM1?: string | null
  CRTAM1?: number | null
  ORDAM1?: string | null
  SERAM1?: string | null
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
  ref_doc_no?: string
  ref_doc_code?: string
  action_type?: string
  notes?: string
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
  original_qty: number
  return_qty: number
  original_price: number
  unit_price: number
  adjust_amount: number
  note?: string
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

  // State: Master List & Filters
  const [invoices, setInvoices] = useState<MasterInvoiceRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [docTypeFilter, setDocTypeFilter] = useState("ALL")
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // State: Detail / Voucher Preview Modal (F1 / F2)
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceHeader | null>(null)
  const [detailItems, setDetailItems] = useState<InvoiceItem[]>([])
  const [detailLoading, setDetailLoading] = useState(false)

  // State: Create Step Wizard Modal (F6)
  const [wizardOpen, setWizardOpen] = useState(false)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1)
  const [savingNew, setSavingNew] = useState(false)

  // Wizard Form Fields (SCRN00 - SCRN02)
  const [wDocType, setWDocType] = useState<"15" | "13">("15") // 15=Credit Note, 13=Debit Note
  const [wAction, setWAction] = useState<"3" | "1" | "4">("3") // 3=Goods Return, 1=Price Adj, 4=Cancel Inv
  const [wDocNo, setWDocNo] = useState("")
  const [wRefDocNo, setWRefDocNo] = useState("")
  const [wRefDocBalance, setWRefDocBalance] = useState(0)
  const [wCustomerCode, setWCustomerCode] = useState("")
  const [wCustomerName, setWCustomerName] = useState("")
  const [wCustomerAddress, setWCustomerAddress] = useState("")
  const [wProcessDate, setWProcessDate] = useState("03/10/26")
  const [wPeriodGL, setWPeriodGL] = useState("01/26")
  const [wDepartment, setWDepartment] = useState("62")
  const [wWarehouse, setWWarehouse] = useState("MKS")
  const [wVatStatus, setWVatStatus] = useState<"Y" | "N">("Y")
  const [wVatPct, setWVatPct] = useState(7.0)
  const [wVatType, setWVatType] = useState<"E" | "I">("E") // E=Excluded, I=Included
  const [wNote1, setWNote1] = useState("")
  const [wNote2, setWNote2] = useState("")
  const [wNote3, setWNote3] = useState("")
  const [wLineItems, setWLineItems] = useState<CreditNoteLineItem[]>([])

  // Lookups State
  const [customerModalOpen, setCustomerModalOpen] = useState(false)
  const [customerSearch, setCustomerSearch] = useState("")
  const [customers, setCustomers] = useState<CustomerLookup[]>([])
  const [customersLoading, setCustomersLoading] = useState(false)

  const [invoiceLookupOpen, setInvoiceLookupOpen] = useState(false)
  const [invoiceLookupSearch, setInvoiceLookupSearch] = useState("")
  const [lookupInvoices, setLookupInvoices] = useState<MasterInvoiceRow[]>([])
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
      url.searchParams.set("company_code", "99")
      url.searchParams.set("branch_code", "00")
      url.searchParams.set("doc_type", docTypeFilter)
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
  }, [docTypeFilter, searchTerm])

  useEffect(() => {
    fetchInvoices()
  }, [fetchInvoices])

  useEffect(() => {
    setCurrentPage(1)
    setSelectedRowIndex(null)
  }, [searchTerm, docTypeFilter])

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
      url.searchParams.set("doc_type", "175") // Lookup only posted sales tax invoices
      if (invoiceLookupSearch.trim()) {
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
  }, [invoiceLookupSearch])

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

  // 2. Open Detail & Voucher Preview (F1 / F2 / Double-Click)
  const handleOpenDetail = async (row: MasterInvoiceRow) => {
    setDetailLoading(true)
    setDetailModalOpen(true)

    try {
      const res = await fetch(`/api/v1/general-sales/invoices/${encodeURIComponent(row.doc_no)}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลเอกสารได้")
      const data = await res.json()
      const header: InvoiceHeader = data.header || row
      const items: InvoiceItem[] = data.items || []

      setSelectedInvoice({
        ...header,
        doc_no: header.DNOAM1 || row.doc_no,
        doc_code: header.DCDAM1 || row.doc_code,
        doc_name: header.doc_name || row.doc_name,
        doc_date_formatted: header.doc_date_formatted || row.doc_date_formatted,
        due_date_formatted: header.due_date_formatted || row.due_date_formatted,
        customer_code: header.CNOAM1 || row.customer_code,
        customer_name: header.customer_name || row.customer_name,
        total_amount: Number(header.total_amount ?? row.total_amount),
        balance_amount: Number(header.balance_amount ?? row.balance_amount),
        department_code: header.DEPAM1 || row.department_code || "62",
        currency_code: header.CYTAM1 || row.currency_code || "THB",
        status: header.STSAM1 || row.status || "A",
      })
      setDetailItems(items)
    } catch (err) {
      console.error(err)
      setSelectedInvoice({
        ...row,
        credit_days: 30,
        department_code: row.department_code || "62",
      })
      setDetailItems([
        {
          seq_no: 1,
          product_code: "RETURN-ITEM",
          product_name: row.doc_name,
          shipped_qty: 1,
          unit_price: Math.abs(row.total_amount),
          total_amount: Math.abs(row.total_amount),
          warehouse: "MKS",
        },
      ])
    } finally {
      setDetailLoading(false)
    }
  }

  // 3. Print Voucher handler (ARM150P)
  const handlePrintVoucher = () => {
    const docNo = selectedInvoice?.doc_no || "ARM150"
    const docName = selectedInvoice?.doc_name || "ใบลดหนี้_ใบกำกับภาษี"
    printElement("printable-area", `${docName}_เลขที่_${docNo}`)
  }

  // 4. Open Create Wizard (F6)
  const handleOpenWizard = () => {
    setWDocType("15")
    setWAction("3")
    setWDocNo("")
    setWRefDocNo("")
    setWRefDocBalance(0)
    setWCustomerCode("")
    setWCustomerName("")
    setWCustomerAddress("")
    setWProcessDate("03/10/26")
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
        original_qty: 1,
        return_qty: 1,
        original_price: 0,
        unit_price: 0,
        adjust_amount: 0,
      },
    ])
    setWizardStep(1)
    setWizardOpen(true)
    fetchCustomers()
    fetchProducts()
  }

  // Wizard Line Items Handlers
  const handleWizardLineItemChange = (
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
        row.adjust_amount = Math.max(0, rq * up)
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
        warehouse: wWarehouse,
        original_qty: 1,
        return_qty: 1,
        original_price: 0,
        unit_price: 0,
        adjust_amount: 0,
      },
    ])
  }

  const handleRemoveWizardLineItem = (index: number) => {
    if (wLineItems.length <= 1) return
    setWLineItems((prev) => prev.filter((_, i) => i !== index))
  }

  // 2-Way Lookups: Driver Key Auto-lookup & Auto-fill
  const handleLookupRefInvoice = async (docNo: string) => {
    if (!docNo.trim()) return
    try {
      const res = await fetch(`/api/v1/general-sales/invoices/${encodeURIComponent(docNo.trim())}`)
      if (res.ok) {
        const data = await res.json()
        const header = data.header
        if (header) {
          setWRefDocNo(header.doc_no || docNo)
          setWRefDocBalance(header.balance_amount || header.total_amount || 0)
          if (header.customer_code || header.CNOAM1) {
            setWCustomerCode(header.customer_code || header.CNOAM1)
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
        const items: InvoiceItem[] = data.items || []
        if (items.length > 0) {
          setWLineItems(
            items.map((it, idx) => ({
              id: `wline-ref-${idx + 1}`,
              product_code: it.product_code,
              product_name: it.product_name,
              warehouse: it.warehouse || "MKS",
              original_qty: it.shipped_qty,
              return_qty: it.shipped_qty,
              original_price: it.unit_price,
              unit_price: it.unit_price,
              adjust_amount: it.total_amount,
            }))
          )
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
        const found = (data.items || []).find((c: CustomerLookup) => c.customer_code.trim() === code.trim()) || data.items?.[0]
        if (found) {
          setWCustomerName(found.customer_name)
          setWCustomerAddress(`${found.address1 || ""} ${found.address2 || ""}`.trim())
        }
      }
    } catch (e) {
      console.error("Lookup customer failed", e)
    }
  }

  // Select Reference Invoice
  const handleSelectInvoice = async (inv: MasterInvoiceRow) => {
    setWRefDocNo(inv.doc_no)
    setWRefDocBalance(inv.balance_amount || inv.total_amount)
    setWCustomerCode(inv.customer_code)
    setWCustomerName(inv.customer_name)
    setWDepartment(inv.department_code || "62")
    setInvoiceLookupOpen(false)
    await handleLookupRefInvoice(inv.doc_no)
  }

  // Select Customer
  const handleSelectCustomer = (c: CustomerLookup) => {
    setWCustomerCode(c.customer_code)
    setWCustomerName(c.customer_name)
    setWCustomerAddress(`${c.address1 || ""} ${c.address2 || ""}`.trim())
    setCustomerModalOpen(false)
  }

  // Select Product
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

  // Calculations for Step 3
  const wizardSubtotal = useMemo(() => {
    return wLineItems.reduce((acc, it) => acc + (Number(it.adjust_amount) || 0), 0)
  }, [wLineItems])

  const wizardVat = useMemo(() => {
    if (wVatStatus !== "Y") return 0
    if (wVatType === "I") {
      return Math.round(wizardSubtotal * (wVatPct / (100.0 + wVatPct)) * 100) / 100
    }
    return Math.round(wizardSubtotal * (wVatPct / 100.0) * 100) / 100
  }, [wizardSubtotal, wVatStatus, wVatType, wVatPct])

  const wizardTotalAmount = useMemo(() => {
    if (wVatStatus !== "Y" || wVatType === "I") return wizardSubtotal
    return wizardSubtotal + wizardVat
  }, [wizardSubtotal, wizardVat, wVatStatus, wVatType])

  const remainingRefBalance = useMemo(() => {
    return Math.max(0, wRefDocBalance - wizardTotalAmount)
  }, [wRefDocBalance, wizardTotalAmount])

  // Save New Debit / Credit Note
  const handleSaveNewCreditNote = async () => {
    if (!wCustomerCode.trim()) {
      alert("กรุณาระบุรหัสลูกค้าก่อนบันทึก")
      setWizardStep(1)
      return
    }

    const validItems = wLineItems.filter((i) => i.product_code.trim() && i.return_qty > 0)
    if (validItems.length === 0) {
      alert("กรุณาระบุรหัสสินค้าและจำนวนอย่างน้อย 1 รายการ")
      setWizardStep(2)
      return
    }

    setSavingNew(true)
    try {
      const payload = {
        doc_type: wDocType,
        action: wAction,
        doc_no: wDocNo.trim() || undefined,
        ref_doc_no: wRefDocNo.trim() || undefined,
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
          original_qty: Number(it.original_qty),
          return_qty: Number(it.return_qty),
          original_price: Number(it.original_price),
          unit_price: Number(it.unit_price),
          adjust_amount: Number(it.adjust_amount),
        })),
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
      alert(
        `บันทึก${wDocType === "15" ? "ใบลดหนี้" : "ใบเพิ่มหนี้"}เลขที่ ${resData.doc_no} เรียบร้อยแล้ว`
      )
      setWizardOpen(false)
      fetchInvoices()

      // Automatically open detail and printable voucher view
      handleOpenDetail({
        status: "A",
        doc_code: resData.doc_code || (wDocType === "15" ? "153" : "131"),
        doc_no: resData.doc_no,
        doc_date: 260101,
        due_date: 260101,
        customer_code: wCustomerCode,
        customer_name: wCustomerName,
        total_amount: resData.signed_amount ?? resData.total_amount,
        balance_amount: resData.signed_amount ?? resData.total_amount,
        department_code: wDepartment,
        currency_code: "THB",
        doc_date_formatted: wProcessDate,
        due_date_formatted: wProcessDate,
        doc_name:
          wDocType === "15"
            ? "ใบลดหนี้รับคืนสินค้า/บริการ (Credit Note)"
            : "ใบเพิ่มหนี้ (Debit Note)",
      })
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSavingNew(false)
    }
  }

  // Sorted & Filtered Invoices
  const filteredInvoices = useMemo(() => {
    let result = [...invoices]

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim()
      result = result.filter(
        (row) =>
          row.doc_no.toLowerCase().includes(q) ||
          row.customer_code.toLowerCase().includes(q) ||
          (row.customer_name && row.customer_name.toLowerCase().includes(q))
      )
    }

    return result.sort((a, b) => as400SortCompare(a.doc_no, b.doc_no))
  }, [invoices, searchTerm])

  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / PAGE_SIZE))
  const paginatedInvoices = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return filteredInvoices.slice(start, start + PAGE_SIZE)
  }, [filteredInvoices, currentPage])

  // Summary Totals
  const totalAmountSum = useMemo(() => {
    return filteredInvoices.reduce((acc, row) => acc + Math.abs(Number(row.total_amount) || 0), 0)
  }, [filteredInvoices])

  const totalBalanceSum = useMemo(() => {
    return filteredInvoices.reduce((acc, row) => acc + Math.abs(Number(row.balance_amount) || 0), 0)
  }, [filteredInvoices])

  // Keyboard Shortcuts (F1, F2, F3, F5, F6, F10, Enter, Arrows)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        if (selectedRowIndex !== null && paginatedInvoices[selectedRowIndex]) {
          handleOpenDetail(paginatedInvoices[selectedRowIndex])
        } else if (paginatedInvoices.length > 0) {
          handleOpenDetail(paginatedInvoices[0])
        }
      } else if (e.key === "F2") {
        e.preventDefault()
        if (detailModalOpen) {
          handlePrintVoucher()
        } else if (selectedRowIndex !== null && paginatedInvoices[selectedRowIndex]) {
          handleOpenDetail(paginatedInvoices[selectedRowIndex])
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        if (detailModalOpen) setDetailModalOpen(false)
        else if (wizardOpen) setWizardOpen(false)
        else if (customerModalOpen) setCustomerModalOpen(false)
        else if (invoiceLookupOpen) setInvoiceLookupOpen(false)
        else if (productModalOpen) setProductModalOpen(false)
        else router.push("/general-sales")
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
        if (wizardOpen && wizardStep === 3) {
          handleSaveNewCreditNote()
        }
      } else if (e.key === "ArrowDown") {
        if (!wizardOpen && !detailModalOpen && !customerModalOpen && !invoiceLookupOpen && !productModalOpen) {
          e.preventDefault()
          setSelectedRowIndex((prev) => {
            if (prev === null) return 0
            return Math.min(prev + 1, paginatedInvoices.length - 1)
          })
        }
      } else if (e.key === "ArrowUp") {
        if (!wizardOpen && !detailModalOpen && !customerModalOpen && !invoiceLookupOpen && !productModalOpen) {
          e.preventDefault()
          setSelectedRowIndex((prev) => {
            if (prev === null) return 0
            return Math.max(prev - 1, 0)
          })
        }
      } else if (e.key === "Enter") {
        if (!wizardOpen && !detailModalOpen && selectedRowIndex !== null && paginatedInvoices[selectedRowIndex]) {
          e.preventDefault()
          handleOpenDetail(paginatedInvoices[selectedRowIndex])
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    detailModalOpen,
    wizardOpen,
    wizardStep,
    selectedRowIndex,
    paginatedInvoices,
    customerModalOpen,
    invoiceLookupOpen,
    productModalOpen,
    fetchInvoices,
  ])

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans overflow-hidden">
      {/* ─── 1. Header Banner (AS/400 Standard) ─────────────────────────── */}
      <header className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-3 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Badge
                variant="outline"
                className="font-mono text-[11px] bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-300"
              >
                ARM150C
              </Badge>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                บันทึกใบลดหนี้และใบเพิ่มหนี้ จากใบกำกับภาษีขาย (Process Debit/Credit Note)
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              ระบบขายสินค้าทั่วไป — บันทึกใบลดหนี้และใบเพิ่มหนี้อ้างอิงใบกำกับภาษีขาย (AS/400 ARM150)
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden lg:flex items-center gap-2 text-xs font-mono bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
              <Building2 className="w-3.5 h-3.5 text-blue-600" />
              <span>99 บ.ระยองอีซูซุเซลส์ จก. (00 สนง.ใหญ่)</span>
              <span className="text-slate-400">|</span>
              <span>งวด G/L: 01/26 (ปี 2569)</span>
            </div>

            <Button
              type="button"
              onClick={handleOpenWizard}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs h-9 px-4 flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>เปิดใบลดหนี้/เพิ่มหนี้ (F6)</span>
            </Button>
          </div>
        </div>
      </header>

      {/* ─── 2. Filter Bar & Master Table View ─────────────────────────────── */}
      <main className="flex-1 min-h-0 flex flex-col max-w-7xl w-full mx-auto p-4 space-y-3 overflow-hidden">
        {/* Filter Bar */}
        <div className="shrink-0 bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-1 items-center gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ค้นหาเลขที่ใบลดหนี้, เลขที่อ้างอิง, หรือรหัสลูกค้า..."
                className="pl-9 text-xs bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 h-9"
              />
            </div>

            <select
              value={docTypeFilter}
              onChange={(e) => setDocTypeFilter(e.target.value)}
              className="h-9 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1 font-sans text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="ALL">แสดงเอกสารทั้งหมด (ใบลดหนี้/ใบเพิ่มหนี้/ใบตัดจ่าย)</option>
              <option value="CREDIT_ONLY">แสดงเฉพาะ: ใบลดหนี้ (Credit Notes)</option>
              <option value="DEBIT_ONLY">แสดงเฉพาะ: ใบเพิ่มหนี้ (Debit Notes)</option>
            </select>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700">
              <span className="text-slate-500">รวม:</span>
              <span className="font-bold text-slate-900 dark:text-white">{filteredInvoices.length} ฉบับ</span>
              <span className="text-slate-300">|</span>
              <span className="text-slate-500">ยอดรวม:</span>
              <span className="font-bold text-rose-600 dark:text-rose-400">{formatCurrency(totalAmountSum)} ฿</span>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={fetchInvoices}
              className="text-xs h-9 border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <RefreshCw className={cn("w-3.5 h-3.5 mr-1.5", loading && "animate-spin")} />
              รีเฟรช (F5)
            </Button>
          </div>
        </div>

        {/* Master Table View (AS/400 Subfile standard) */}
        <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="flex-1 overflow-auto">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 shadow-sm">
                <TableRow className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                  <TableHead className="w-12 text-center">#</TableHead>
                  <TableHead className="w-32 font-bold">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-24 text-center">วันที่</TableHead>
                  <TableHead className="w-24 text-center">กำหนดชำระ</TableHead>
                  <TableHead className="w-48">ประเภทเอกสาร</TableHead>
                  <TableHead className="w-24">รหัสลูกค้า</TableHead>
                  <TableHead className="min-w-[180px]">ชื่อลูกค้า</TableHead>
                  <TableHead className="w-32">เอกสารอ้างอิง</TableHead>
                  <TableHead className="w-16 text-center">แผนก</TableHead>
                  <TableHead className="w-28 text-right">ยอดเงินสุทธิ</TableHead>
                  <TableHead className="w-28 text-right">ยอดคงค้าง</TableHead>
                  <TableHead className="w-20 text-center">สถานะ</TableHead>
                  <TableHead className="w-24 text-center">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-48 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
                        <span className="text-xs">กำลังโหลดข้อมูลใบลดหนี้/ใบเพิ่มหนี้จาก AS/400...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedInvoices.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-48 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <FileText className="w-8 h-8 text-slate-300 dark:text-slate-700" />
                        <span className="text-sm font-medium">ไม่พบรายการใบลดหนี้/เพิ่มหนี้ตามเงื่อนไข</span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleOpenWizard}
                          className="text-xs mt-2 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 mr-1" />
                          เปิดใบลดหนี้/เพิ่มหนี้ใหม่ (F6)
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedInvoices.map((inv, idx) => {
                    const isSelected = selectedRowIndex === idx
                    const isCredit = inv.action_type === "C" || inv.doc_code.startsWith("15") || inv.total_amount < 0 || inv.doc_no.includes("CN")

                    return (
                      <TableRow
                        key={`${inv.doc_no}-${idx}`}
                        onClick={() => setSelectedRowIndex(idx)}
                        onDoubleClick={() => handleOpenDetail(inv)}
                        className={cn(
                          "cursor-pointer transition-colors text-xs border-b border-slate-100 dark:border-slate-800/60",
                          isSelected
                            ? "bg-blue-50/80 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100 ring-1 ring-blue-500 inset-0"
                            : "hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        )}
                        title="ดับเบิลคลิกเพื่อดูรายละเอียดเอกสารและพิมพ์ซ้ำ (F1/F2)"
                      >
                        <TableCell className="text-center font-mono text-slate-400">
                          {(currentPage - 1) * PAGE_SIZE + idx + 1}
                        </TableCell>
                        <TableCell className="font-mono font-bold text-red-700 dark:text-red-400">
                          {inv.doc_no}
                        </TableCell>
                        <TableCell className="text-center font-mono">
                          {inv.doc_date_formatted || "-"}
                        </TableCell>
                        <TableCell className="text-center font-mono">
                          {inv.due_date_formatted || "-"}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] font-semibold border",
                              isCredit
                                ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300"
                                : "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300"
                            )}
                          >
                            {inv.doc_name}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                          {inv.customer_code}
                        </TableCell>
                        <TableCell className="font-medium truncate max-w-[200px]" title={inv.customer_name}>
                          {inv.customer_name || "-"}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-blue-600 dark:text-blue-400">
                          {inv.ref_doc_no || "-"}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-500">
                          {inv.department_code || "62"}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "text-right font-mono font-bold",
                            isCredit ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"
                          )}
                        >
                          {formatCurrency(Math.abs(inv.total_amount))}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold text-slate-700 dark:text-slate-300">
                          {formatCurrency(Math.abs(inv.balance_amount))}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant={inv.status === "A" ? "default" : "destructive"}
                            className={cn(
                              "text-[10px] px-1.5 py-0.5",
                              inv.status === "A"
                                ? "bg-emerald-600 text-white"
                                : "bg-slate-400 text-white"
                            )}
                          >
                            {inv.status === "A" ? "Active" : "Cancel"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenDetail(inv)
                              }}
                              className="h-7 w-7 p-0 text-blue-600 hover:text-blue-800 hover:bg-blue-50 cursor-pointer"
                              title="ดูรายละเอียดเอกสาร (F1)"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenDetail(inv)
                              }}
                              className="h-7 w-7 p-0 text-slate-600 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                              title="พิมพ์ซ้ำ (F2)"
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

          {/* Pagination */}
          <div className="px-6 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <span className="text-slate-500">
              แสดงหน้า {currentPage} จากทั้งหมด {totalPages} หน้า (ทั้งหมด {filteredInvoices.length} รายการ)
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="h-8 text-xs cursor-pointer disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                ก่อนหน้า
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="h-8 text-xs cursor-pointer disabled:opacity-40"
              >
                ถัดไป
                <ChevronRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </div>
          </div>
        </div>
      </main>

      {/* ─── 3. Action Bar (AS/400 Function Keys) ─────────────────────────── */}
      <footer className="shrink-0 bg-slate-900 text-white border-t border-slate-800 px-6 py-2 shadow-xl">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              type="button"
              onClick={handleOpenWizard}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold h-8 px-3.5 rounded shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>เปิดใบลดหนี้/เพิ่มหนี้ (F6)</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                if (selectedRowIndex !== null && paginatedInvoices[selectedRowIndex]) {
                  handleOpenDetail(paginatedInvoices[selectedRowIndex])
                } else if (paginatedInvoices.length > 0) {
                  handleOpenDetail(paginatedInvoices[0])
                }
              }}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs h-8 px-3 rounded flex items-center gap-1.5 cursor-pointer border border-slate-700"
            >
              <Eye className="w-3.5 h-3.5 text-blue-400" />
              <span>รายละเอียด (F1)</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                if (selectedRowIndex !== null && paginatedInvoices[selectedRowIndex]) {
                  handleOpenDetail(paginatedInvoices[selectedRowIndex])
                } else if (paginatedInvoices.length > 0) {
                  handleOpenDetail(paginatedInvoices[0])
                }
              }}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs h-8 px-3 rounded flex items-center gap-1.5 cursor-pointer border border-slate-700"
            >
              <Printer className="w-3.5 h-3.5 text-amber-400" />
              <span>พิมพ์ซ้ำ (F2)</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                exportReportToExcel({
                  reportCode: "ARM150C",
                  reportTitle: "ระบบบันทึกเพิ่มหนี้ / ลดหนี้ จากใบกำกับภาษี",
                  params: {
                    "ประเภทเอกสาร": docTypeFilter,
                    "ค้นหา": searchTerm || "-",
                  },
                  headers: [
                    "เลขที่เอกสาร",
                    "วันที่",
                    "กำหนดชำระ",
                    "ประเภทเอกสาร",
                    "รหัสลูกค้า",
                    "ชื่อลูกค้า",
                    "เอกสารอ้างอิง",
                    "แผนก",
                    "ยอดเงินสุทธิ",
                    "ยอดคงค้าง",
                    "สถานะ",
                  ],
                  rows: filteredInvoices.map((i) => [
                    i.doc_no,
                    i.doc_date_formatted,
                    i.due_date_formatted,
                    i.doc_name,
                    i.customer_code,
                    i.customer_name,
                    i.ref_doc_no || "-",
                    i.department_code || "62",
                    Math.abs(i.total_amount),
                    Math.abs(i.balance_amount),
                    i.status === "A" ? "Active" : "Cancel",
                  ]),
                })
              }
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs h-8 px-3 rounded flex items-center gap-1.5 cursor-pointer border border-slate-700"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>ส่งออก Excel (.xlsx)</span>
            </Button>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-2 text-xs font-mono text-slate-300">
              <span>รวม {filteredInvoices.length} ฉบับ</span>
              <span className="text-slate-600">|</span>
              <span className="text-rose-400 font-bold">{formatCurrency(totalAmountSum)} ฿</span>
            </div>

            <Button
              type="button"
              variant="ghost"
              onClick={() => router.push("/general-sales")}
              className="text-xs h-8 text-slate-300 hover:text-white hover:bg-slate-800 px-3 cursor-pointer flex items-center gap-1.5"
            >
              <span>ออก (F3)</span>
              <LogOut className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </footer>

      {/* ─── 5. Step Wizard Modal (F6 New Debit/Credit Note Entry) ──────── */}
      <Dialog open={wizardOpen} onOpenChange={setWizardOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
          <DialogHeader className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
            <div className="flex justify-between items-center">
              <div>
                <DialogTitle className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-emerald-600" />
                  <span>
                    เปิดเอกสารใบลดหนี้ / ใบเพิ่มหนี้ใหม่ (ARM150 Wizard)
                  </span>
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  ขั้นตอนที่ {wizardStep} จาก 3: {wizardStep === 1 ? "กำหนดหัวเอกสาร & อ้างอิงใบกำกับภาษี (SCRN00-02)" : wizardStep === 2 ? "รายการสินค้าและยอดเงินปรับปรุง (SCRN03-04)" : "สรุปยอดเงินและยืนยันการบันทึก (SCRN06-09)"}
                </DialogDescription>
              </div>

              {/* Step indicator badges */}
              <div className="flex items-center gap-1">
                {[1, 2, 3].map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setWizardStep(step as 1 | 2 | 3)}
                    className={cn(
                      "w-7 h-7 rounded-full text-xs font-mono font-bold flex items-center justify-center transition-all cursor-pointer",
                      wizardStep === step
                        ? "bg-emerald-600 text-white shadow"
                        : wizardStep > step
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                        : "bg-slate-200 text-slate-500 dark:bg-slate-800"
                    )}
                  >
                    {step}
                  </button>
                ))}
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6">
            {/* ─── STEP 1: HEADER & REFERENCE TAX INVOICE (SCRN00 - SCRN02) ─ */}
            {wizardStep === 1 && (
              <div className="space-y-5">
                {/* Company & Branch Locked info */}
                <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200 dark:border-slate-800 text-xs grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <span className="text-slate-500 block mb-0.5">บริษัท</span>
                    <span className="font-bold text-red-700 dark:text-red-400">
                      99 — บริษัท ระยองอีซูซุเซลส์ จำกัด
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block mb-0.5">สาขา</span>
                    <span className="font-bold text-red-700 dark:text-red-400">
                      00 — สำนักงานใหญ่
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block mb-0.5">งวดบัญชี G/L</span>
                    <Input
                      value={wPeriodGL}
                      onChange={(e) => setWPeriodGL(e.target.value)}
                      maxLength={5}
                      className="h-8 font-mono text-xs w-24 bg-white"
                    />
                  </div>
                </div>

                {/* Doc Type & Action Toggle */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1.5">
                      ประเภทเอกสาร *
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant={wDocType === "15" ? "default" : "outline"}
                        onClick={() => setWDocType("15")}
                        className={cn(
                          "text-xs h-10 cursor-pointer font-bold",
                          wDocType === "15" ? "bg-rose-600 hover:bg-rose-700 text-white" : ""
                        )}
                      >
                        15 — ใบลดหนี้ (Credit Note)
                      </Button>
                      <Button
                        type="button"
                        variant={wDocType === "13" ? "default" : "outline"}
                        onClick={() => setWDocType("13")}
                        className={cn(
                          "text-xs h-10 cursor-pointer font-bold",
                          wDocType === "13" ? "bg-blue-600 hover:bg-blue-700 text-white" : ""
                        )}
                      >
                        13 — ใบเพิ่มหนี้ (Debit Note)
                      </Button>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1.5">
                      ลักษณะการปรับปรุง *
                    </label>
                    <select
                      value={wAction}
                      onChange={(e) => setWAction(e.target.value as any)}
                      className="w-full h-10 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold"
                    >
                      <option value="3">3 — รับคืนสินค้า (Goods Return)</option>
                      <option value="1">1 — ปรับปรุงราคา/ต้นทุน (Adjust Cost/Price)</option>
                      <option value="4">4 — ยกเลิกใบกำกับภาษี (Cancel Invoice)</option>
                    </select>
                  </div>
                </div>

                {/* Reference Tax Invoice (F4 Search & Direct Type) */}
                <div className="p-4 bg-amber-50/60 dark:bg-amber-950/20 rounded-lg border border-amber-200 dark:border-amber-900/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-amber-600" />
                      อ้างอิงใบกำกับภาษีเดิม (Reference Sales Tax Invoice)
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        fetchLookupInvoices()
                        setInvoiceLookupOpen(true)
                      }}
                      className="h-8 text-xs bg-white border-amber-300 text-amber-900 hover:bg-amber-100 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5 mr-1" />
                      ค้นหาใบกำกับภาษี (F4)
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <span className="text-xs text-slate-600 block mb-1">เลขที่ใบกำกับภาษีเดิม</span>
                      <Input
                        value={wRefDocNo}
                        onChange={(e) => setWRefDocNo(e.target.value.toUpperCase())}
                        onBlur={() => handleLookupRefInvoice(wRefDocNo)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault()
                            handleLookupRefInvoice(wRefDocNo)
                          }
                        }}
                        className="font-mono text-xs bg-white uppercase"
                      />
                    </div>
                    <div>
                      <span className="text-xs text-slate-600 block mb-1">ยอดหนี้เดิมตามใบกำกับภาษี</span>
                      <Input
                        value={formatCurrency(wRefDocBalance)}
                        disabled
                        className="font-mono font-bold text-red-700 bg-slate-100 border-slate-200 text-xs [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      />
                    </div>
                    <div>
                      <span className="text-xs text-slate-600 block mb-1">วันที่เอกสารนี้ *</span>
                      <AS400DatePicker value={wProcessDate} onChange={setWProcessDate} />
                    </div>
                  </div>
                </div>

                {/* Customer Information */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1">
                      รหัสลูกค้า *
                    </label>
                    <div className="flex gap-1.5">
                      <Input
                        value={wCustomerCode}
                        onChange={(e) => setWCustomerCode(e.target.value)}
                        onBlur={() => handleLookupCustomerCode(wCustomerCode)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault()
                            handleLookupCustomerCode(wCustomerCode)
                          }
                        }}
                        maxLength={10}
                        className="font-mono text-xs bg-white"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          fetchCustomers()
                          setCustomerModalOpen(true)
                        }}
                        className="border-slate-300 text-xs px-2.5 cursor-pointer"
                        title="ค้นหาลูกค้า (F4)"
                      >
                        <Search className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1">
                      ชื่อลูกค้า
                    </label>
                    <Input
                      value={wCustomerName}
                      onChange={(e) => setWCustomerName(e.target.value)}
                      className="text-xs bg-white"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1">
                      ที่อยู่ลูกค้า
                    </label>
                    <Input
                      value={wCustomerAddress}
                      onChange={(e) => setWCustomerAddress(e.target.value)}
                      className="text-xs bg-white"
                    />
                  </div>
                </div>

                {/* Department, Warehouse, VAT */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 pt-1">
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1">
                      แผนก
                    </label>
                    <Input
                      value={wDepartment}
                      onChange={(e) => setWDepartment(e.target.value)}
                      maxLength={2}
                      className="font-mono text-xs bg-white"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1">
                      คลังสินค้า
                    </label>
                    <Input
                      value={wWarehouse}
                      onChange={(e) => setWWarehouse(e.target.value.toUpperCase())}
                      maxLength={5}
                      className="font-mono text-xs uppercase bg-white"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1">
                      ภาษีมูลค่าเพิ่ม (VAT)
                    </label>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant={wVatStatus === "Y" ? "default" : "outline"}
                        size="sm"
                        onClick={() => setWVatStatus("Y")}
                        className={cn("flex-1 text-xs h-9 cursor-pointer", wVatStatus === "Y" && "bg-blue-600")}
                      >
                        คิด VAT (7%)
                      </Button>
                      <Button
                        type="button"
                        variant={wVatStatus === "N" ? "default" : "outline"}
                        size="sm"
                        onClick={() => setWVatStatus("N")}
                        className={cn("flex-1 text-xs h-9 cursor-pointer", wVatStatus === "N" && "bg-slate-700 text-white")}
                      >
                        ไม่คิด VAT
                      </Button>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1">
                      ประเภท VAT
                    </label>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant={wVatType === "E" ? "default" : "outline"}
                        size="sm"
                        onClick={() => setWVatType("E")}
                        className={cn("flex-1 text-xs h-9 cursor-pointer", wVatType === "E" && "bg-blue-700 text-white")}
                      >
                        E (แยกนอก)
                      </Button>
                      <Button
                        type="button"
                        variant={wVatType === "I" ? "default" : "outline"}
                        size="sm"
                        onClick={() => setWVatType("I")}
                        className={cn("flex-1 text-xs h-9 cursor-pointer", wVatType === "I" && "bg-blue-700 text-white")}
                      >
                        I (รวมใน)
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Reason & Remarks according to Revenue Dept law */}
                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-100 block">
                    เหตุผลและข้อความในการออกใบลดหนี้/ใบเพิ่มหนี้ (ตามระเบียบกรมสรรพากร)
                  </label>

                  {/* Quick Chips */}
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {COMMON_REASONS.map((r, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setWNote1(r)}
                        className="text-[11px] bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-700 px-2.5 py-1 rounded-full border border-slate-200 cursor-pointer transition-colors"
                      >
                        {r}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    <div>
                      <span className="text-[11px] text-slate-500 block mb-0.5">เหตุผลการออกเอกสาร บรรทัดที่ 1</span>
                      <Input
                        value={wNote1}
                        onChange={(e) => setWNote1(e.target.value)}
                        maxLength={60}
                        className="text-xs bg-white"
                      />
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block mb-0.5">หมายเหตุเพิ่มเติม บรรทัดที่ 2</span>
                      <Input
                        value={wNote2}
                        onChange={(e) => setWNote2(e.target.value)}
                        maxLength={60}
                        className="text-xs bg-white"
                      />
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block mb-0.5">หมายเหตุเพิ่มเติม บรรทัดที่ 3</span>
                      <Input
                        value={wNote3}
                        onChange={(e) => setWNote3(e.target.value)}
                        maxLength={60}
                        className="text-xs bg-white"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ─── STEP 2: LINE ITEMS & ADJUSTMENTS (SCRN03 - SCRN04) ───── */}
            {wizardStep === 2 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      รายการสินค้าที่ต้องการรับคืนหรือปรับปรุงยอดเงิน ({wLineItems.length} รายการ)
                    </h3>
                    <p className="text-xs text-slate-500">
                      ระบุจำนวนรับคืนและราคาต่อหน่วยเพื่อคำนวณยอดเงินลดหนี้/เพิ่มหนี้
                    </p>
                  </div>
                  <Button
                    type="button"
                    onClick={handleAddWizardLineItem}
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-8 flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>เพิ่มรายการ</span>
                  </Button>
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader className="bg-slate-100 dark:bg-slate-800 text-xs">
                      <TableRow>
                        <TableHead className="w-10 text-center">#</TableHead>
                        <TableHead className="w-44">รหัสสินค้า / ค้นหา (F4)</TableHead>
                        <TableHead className="min-w-[180px]">รายละเอียดสินค้า</TableHead>
                        <TableHead className="w-20">คลัง</TableHead>
                        <TableHead className="w-20 text-right">จน.เดิม</TableHead>
                        <TableHead className="w-24 text-right">จน.คืน/ปรับ</TableHead>
                        <TableHead className="w-28 text-right">ราคาต่อหน่วย</TableHead>
                        <TableHead className="w-28 text-right">ยอดปรับปรุง</TableHead>
                        <TableHead className="w-12 text-center">ลบ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {wLineItems.map((item, idx) => (
                        <TableRow key={item.id} className="hover:bg-transparent">
                          <TableCell className="text-center font-mono text-xs">{idx + 1}</TableCell>
                          <TableCell>
                            <div className="flex gap-1 items-center">
                              <Input
                                value={item.product_code}
                                onChange={(e) =>
                                  handleWizardLineItemChange(idx, "product_code", e.target.value.toUpperCase())
                                }
                                maxLength={20}
                                placeholder="รหัสสินค้า"
                                className="font-mono text-xs h-8 bg-white uppercase"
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
                                title="ค้นหาสินค้า (F4)"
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
                              placeholder="ชื่อสินค้า"
                              className="text-xs h-8 bg-white"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              value={item.warehouse}
                              onChange={(e) =>
                                handleWizardLineItemChange(idx, "warehouse", e.target.value.toUpperCase())
                              }
                              maxLength={5}
                              className="font-mono text-xs h-8 text-center bg-white uppercase"
                            />
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs text-slate-500">
                            {item.original_qty}
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              value={item.return_qty}
                              onChange={(e) =>
                                handleWizardLineItemChange(idx, "return_qty", e.target.value)
                              }
                              onFocus={(e) => e.target.select()}
                              min={1}
                              className="font-mono text-xs h-8 text-right bg-white"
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
                              className="font-mono text-xs h-8 text-right bg-white"
                            />
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-bold text-slate-900">
                            {formatCurrency(item.adjust_amount)}
                          </TableCell>
                          <TableCell className="text-center">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveWizardLineItem(idx)}
                              disabled={wLineItems.length <= 1}
                              className="h-7 w-7 p-0 text-rose-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer disabled:opacity-30"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <div className="flex justify-end p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <div className="text-right text-xs">
                    <span className="text-slate-500 mr-2">ยอดรวมสินค้า (Subtotal):</span>
                    <span className="font-mono font-bold text-sm text-slate-900">
                      {formatCurrency(wizardSubtotal)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* ─── STEP 3: FINANCIAL SUMMARY & CONFIRMATION (SCRN06 - 09) ─ */}
            {wizardStep === 3 && (
              <div className="space-y-6">
                <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 space-y-3">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                    สรุปยอดเงินเอกสาร ({wDocType === "15" ? "ใบลดหนี้" : "ใบเพิ่มหนี้"})
                  </h4>

                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="text-slate-500 block">ลูกค้า:</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {wCustomerCode} — {wCustomerName}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">อ้างอิงใบกำกับภาษีเดิม:</span>
                      <span className="font-mono font-bold text-blue-700">
                        {wRefDocNo || "ไม่อ้างอิง (Direct Entry)"}
                      </span>
                    </div>
                  </div>

                  <div className="border-t border-slate-200 pt-3 space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-600">มูลค่าสินค้าก่อนภาษี:</span>
                      <span className="font-mono font-semibold">{formatCurrency(wizardSubtotal)}</span>
                    </div>
                    {wVatStatus === "Y" && (
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-600">
                          ภาษีมูลค่าเพิ่ม (7% {wVatType === "I" ? "รวมใน" : "แยกนอก"}):
                        </span>
                        <span className="font-mono font-semibold">{formatCurrency(wizardVat)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm font-bold pt-2 border-t border-slate-300">
                      <span className="text-slate-900 dark:text-white">
                        ยอดสุทธิรวมทั้งสิ้น ({wDocType === "15" ? "ยอดลดหนี้" : "ยอดเพิ่มหนี้"}):
                      </span>
                      <span className={cn("font-mono text-base", wDocType === "15" ? "text-rose-600" : "text-emerald-600")}>
                        {formatCurrency(wizardTotalAmount)}
                      </span>
                    </div>
                  </div>

                  <div className="bg-white p-3 rounded border border-slate-200 text-xs">
                    <span className="font-bold text-slate-600 mr-2">จำนวนเงินตัวอักษร:</span>
                    <span className="font-semibold text-blue-900">
                      ( {thaiBahtText(wizardTotalAmount)} )
                    </span>
                  </div>
                </div>

                {/* Offset Reference Invoice Open Items (SCRN08 / SCRN09) */}
                {wRefDocNo && (
                  <div className="p-4 bg-blue-50/60 dark:bg-blue-950/20 rounded-xl border border-blue-200 space-y-2">
                    <h5 className="text-xs font-bold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                      <Check className="w-4 h-4 text-emerald-600" />
                      การตัดลดยอดลูกหนี้ค้างชำระ (A/R Open Item Offset - SCRN08/09)
                    </h5>
                    <div className="grid grid-cols-3 gap-3 text-xs pt-1">
                      <div>
                        <span className="text-slate-500 block">ยอดหนี้เดิมก่อนปรับ:</span>
                        <span className="font-mono font-bold">{formatCurrency(wRefDocBalance)}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">ยอดลดหนี้ฉบับนี้:</span>
                        <span className="font-mono font-bold text-rose-600">
                          - {formatCurrency(wizardTotalAmount)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">ยอดหนี้คงเหลือหลังปรับ:</span>
                        <span className="font-mono font-bold text-emerald-600">
                          {formatCurrency(remainingRefBalance)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
            <div>
              {wizardStep > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setWizardStep((s) => (s - 1) as 1 | 2 | 3)}
                  className="text-xs cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                  ย้อนกลับ
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setWizardOpen(false)}
                className="text-xs cursor-pointer"
              >
                ยกเลิก (F3)
              </Button>

              {wizardStep < 3 ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (wizardStep === 1 && !wCustomerCode.trim()) {
                      alert("กรุณาระบุรหัสลูกค้า")
                      return
                    }
                    setWizardStep((s) => (s + 1) as 1 | 2 | 3)
                  }}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer font-semibold flex items-center gap-1.5"
                >
                  <span>ถัดไป</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveNewCreditNote}
                  disabled={savingNew}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs cursor-pointer font-bold flex items-center gap-1.5 px-4"
                >
                  {savingNew ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>บันทึกเอกสาร (F10)</span>
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── 6. Voucher Print / Details Modal (ARM150P - F1 / F2) ────────── */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100 dark:bg-slate-900 border-slate-300">
          <DialogHeader className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 flex flex-row items-center justify-between">
            <div>
              <DialogTitle className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-rose-600" />
                <span>
                  รายละเอียดเอกสาร / พิมพ์ซ้ำ (F1/F2): {selectedInvoice?.doc_no}
                </span>
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                {selectedInvoice?.doc_name} • รหัสลูกค้า: {selectedInvoice?.customer_code} ({selectedInvoice?.customer_name})
              </DialogDescription>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handlePrintVoucher}
              className="text-xs h-8 border-slate-300 cursor-pointer flex items-center gap-1.5 bg-white"
            >
              <Printer className="w-3.5 h-3.5 text-blue-700" />
              <span>พิมพ์เอกสาร (F2)</span>
            </Button>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6">
            {detailLoading ? (
              <div className="h-64 flex flex-col items-center justify-center gap-2 text-slate-500">
                <RefreshCw className="w-8 h-8 animate-spin text-blue-600" />
                <span className="text-sm">กำลังโหลดรายละเอียดเอกสาร...</span>
              </div>
            ) : (
              /* ─── VOUCHER PRINT VIEW (ARM150P Standard) ─────────────────── */
              <div
                id="printable-area"
                className="bg-white text-slate-900 border border-slate-300 p-8 rounded shadow-sm max-w-3xl mx-auto font-sans text-xs leading-relaxed"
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
                    <h3 className="text-sm font-bold tracking-tight text-rose-900 uppercase">
                      {selectedInvoice?.doc_code?.startsWith("13")
                        ? "ใบเพิ่มหนี้ (DEBIT NOTE)"
                        : "ใบลดหนี้ / ใบกำกับภาษี (CREDIT NOTE / TAX INVOICE)"}
                    </h3>
                    <p className="text-xs font-mono font-bold text-slate-800 mt-1">
                      เลขที่: {selectedInvoice?.doc_no}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      วันที่: {selectedInvoice?.doc_date_formatted || "-"}
                    </p>
                  </div>
                </div>

                {/* Customer & Ref Invoice Info */}
                <div className="grid grid-cols-2 gap-4 my-4 py-2 border-b border-slate-200 text-[11px]">
                  <div>
                    <span className="font-bold text-slate-700">ชื่อลูกค้า: </span>
                    <span className="font-semibold text-slate-900">
                      {selectedInvoice?.customer_name}
                    </span>
                    <br />
                    <span className="font-bold text-slate-700">รหัสลูกค้า: </span>
                    <span className="font-mono text-slate-800">
                      {selectedInvoice?.customer_code}
                    </span>
                    <br />
                    <span className="font-bold text-slate-700">ที่อยู่: </span>
                    <span className="text-slate-600">
                      {selectedInvoice?.customer_address1 || "จังหวัดระยอง"}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-slate-700">อ้างถึงใบกำกับภาษีเลขที่: </span>
                    <span className="font-mono font-bold text-blue-900">
                      {selectedInvoice?.ORDAM1 || "-"}
                    </span>
                    <br />
                    <span className="font-bold text-slate-700">แผนก: </span>
                    <span>{selectedInvoice?.department_code || "62 (ฝ่ายอะไหล่/ทั่วไป)"}</span>
                    <br />
                    <span className="font-bold text-slate-700">เหตุผล: </span>
                    <span className="text-rose-800 font-medium">
                      {selectedInvoice?.SERAM1 || "รับคืนสินค้าชำรุดเสียหาย"}
                    </span>
                  </div>
                </div>

                {/* Line Items Table */}
                <table className="w-full text-left border-collapse my-3 text-[11px]">
                  <thead>
                    <tr className="border-y-2 border-slate-800 bg-slate-50 font-bold">
                      <th className="py-1.5 px-2 text-center w-8">ลำดับ</th>
                      <th className="py-1.5 px-2 w-28">รหัสสินค้า</th>
                      <th className="py-1.5 px-2">รายการสินค้า / รายละเอียด</th>
                      <th className="py-1.5 px-2 text-right w-16">จำนวน</th>
                      <th className="py-1.5 px-2 text-right w-24">ราคา/หน่วย</th>
                      <th className="py-1.5 px-2 text-right w-28">จำนวนเงิน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {detailItems.map((it, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 px-2 text-center font-mono">{idx + 1}</td>
                        <td className="py-1.5 px-2 font-mono font-medium">{it.product_code}</td>
                        <td className="py-1.5 px-2">
                          <div className="font-medium text-slate-900">{it.product_name}</div>
                          {it.warehouse && (
                            <div className="text-[10px] text-slate-500 font-mono">คลัง: {it.warehouse}</div>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono">{it.shipped_qty}</td>
                        <td className="py-1.5 px-2 text-right font-mono">
                          {formatCurrency(it.unit_price)}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono font-medium">
                          {formatCurrency(it.total_amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Financial Totals */}
                <div className="border-t-2 border-slate-800 pt-3 mt-4">
                  <div className="flex justify-between items-start gap-4">
                    <div className="flex-1 bg-slate-50 p-2.5 rounded border border-slate-200">
                      <span className="font-bold text-slate-700 text-[10px] block">
                        จำนวนเงินตัวอักษร:
                      </span>
                      <span className="text-xs font-semibold text-blue-900">
                        ( {thaiBahtText(Math.abs(selectedInvoice?.total_amount || 0))} )
                      </span>
                    </div>

                    <div className="w-64 space-y-1.5 text-right text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-slate-600">มูลค่าสินค้าก่อนภาษี:</span>
                        <span className="font-mono font-semibold">
                          {formatCurrency(Math.abs(selectedInvoice?.total_amount || 0) / 1.07)}
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>ภาษีมูลค่าเพิ่ม (7%):</span>
                        <span className="font-mono font-semibold">
                          {formatCurrency(
                            Math.abs(selectedInvoice?.total_amount || 0) -
                              Math.abs(selectedInvoice?.total_amount || 0) / 1.07
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-slate-400 pt-1 text-xs font-bold text-slate-900">
                        <span>จำนวนเงินรวมสุทธิ:</span>
                        <span className="font-mono text-sm text-rose-800">
                          {formatCurrency(Math.abs(selectedInvoice?.total_amount || 0))}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Signatures */}
                <div className="grid grid-cols-4 gap-4 mt-12 pt-4 border-t border-slate-300 text-center text-[10px]">
                  <div>
                    <div className="border-b border-slate-400 pb-8 mb-1"></div>
                    <span className="font-bold text-slate-700">ผู้จัดทำเอกสาร</span>
                    <p className="text-slate-500 text-[9px] mt-0.5">วันที่ ..../..../....</p>
                  </div>
                  <div>
                    <div className="border-b border-slate-400 pb-8 mb-1"></div>
                    <span className="font-bold text-slate-700">ผู้ตรวจสอบ</span>
                    <p className="text-slate-500 text-[9px] mt-0.5">วันที่ ..../..../....</p>
                  </div>
                  <div>
                    <div className="border-b border-slate-400 pb-8 mb-1"></div>
                    <span className="font-bold text-slate-700">ผู้ส่งมอบ/รับคืนสินค้า</span>
                    <p className="text-slate-500 text-[9px] mt-0.5">วันที่ ..../..../....</p>
                  </div>
                  <div>
                    <div className="border-b border-slate-400 pb-8 mb-1"></div>
                    <span className="font-bold text-slate-700">ผู้มีอำนาจลงนาม</span>
                    <p className="text-slate-500 text-[9px] mt-0.5">วันที่ ..../..../....</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/50 flex items-center justify-between">
            <span className="text-xs text-slate-500">กดปุ่ม Esc หรือ F3 เพื่อปิดหน้าต่าง</span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDetailModalOpen(false)}
                className="text-xs cursor-pointer"
              >
                ปิด (F3)
              </Button>
              <Button
                onClick={handlePrintVoucher}
                className="bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold px-4 cursor-pointer flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>พิมพ์เอกสาร (F2)</span>
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── 7. Reference Invoice Search Dialog Modal ───────────────────── */}
      <Dialog open={invoiceLookupOpen} onOpenChange={setInvoiceLookupOpen}>
        <DialogContent className="max-w-2xl bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Search className="w-4 h-4 text-amber-600" />
              <span>ค้นหาใบกำกับภาษีขายเดิมที่ต้องการอ้างอิง (Tax Invoice Search)</span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex gap-2">
              <Input
                value={invoiceLookupSearch}
                onChange={(e) => setInvoiceLookupSearch(e.target.value)}
                placeholder="พิมพ์เลขที่ใบกำกับภาษี หรือรหัสลูกค้า..."
                className="text-xs bg-slate-50 dark:bg-slate-800"
              />
              <Button
                type="button"
                size="sm"
                onClick={fetchLookupInvoices}
                className="bg-blue-600 text-white text-xs px-3"
              >
                ค้นหา
              </Button>
            </div>

            <div className="max-h-72 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <Table>
                <TableHeader className="bg-slate-50 dark:bg-slate-800 text-xs">
                  <TableRow>
                    <TableHead className="w-28">เลขที่ใบกำกับ</TableHead>
                    <TableHead className="w-20 text-center">วันที่</TableHead>
                    <TableHead className="w-24">รหัสลูกค้า</TableHead>
                    <TableHead>ชื่อลูกค้า</TableHead>
                    <TableHead className="w-24 text-right">ยอดคงค้าง</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lookupInvoicesLoading ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-6 text-xs text-slate-500">
                        กำลังค้นหา...
                      </TableCell>
                    </TableRow>
                  ) : lookupInvoices.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-6 text-xs text-slate-500">
                        ไม่พบใบกำกับภาษี
                      </TableCell>
                    </TableRow>
                  ) : (
                    lookupInvoices.map((inv) => (
                      <TableRow
                        key={inv.doc_no}
                        onClick={() => handleSelectInvoice(inv)}
                        className="cursor-pointer hover:bg-blue-50/60 dark:hover:bg-blue-950/40 text-xs border-b border-slate-100 dark:border-slate-800"
                      >
                        <TableCell className="font-mono font-bold text-blue-700">
                          {inv.doc_no}
                        </TableCell>
                        <TableCell className="text-center font-mono">
                          {inv.doc_date_formatted}
                        </TableCell>
                        <TableCell className="font-mono">{inv.customer_code}</TableCell>
                        <TableCell className="truncate max-w-[160px]">{inv.customer_name}</TableCell>
                        <TableCell className="text-right font-mono font-semibold text-rose-600">
                          {formatCurrency(inv.balance_amount || inv.total_amount)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── 8. Customer Search Dialog Modal ─────────────────────────────── */}
      <Dialog open={customerModalOpen} onOpenChange={setCustomerModalOpen}>
        <DialogContent className="max-w-xl bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Search className="w-4 h-4 text-blue-600" />
              <span>ค้นหารหัสลูกค้า (Customer Master Lookup - BIKCM1)</span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex gap-2">
              <Input
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="พิมพ์รหัสลูกค้า หรือชื่อลูกค้า..."
                className="text-xs bg-slate-50 dark:bg-slate-800"
              />
              <Button
                type="button"
                size="sm"
                onClick={fetchCustomers}
                className="bg-blue-600 text-white text-xs px-3"
              >
                ค้นหา
              </Button>
            </div>

            <div className="max-h-64 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <Table>
                <TableHeader className="bg-slate-50 dark:bg-slate-800 text-xs">
                  <TableRow>
                    <TableHead className="w-24">รหัสลูกค้า</TableHead>
                    <TableHead>ชื่อลูกค้า</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {customersLoading ? (
                    <TableRow>
                      <TableCell colSpan={2} className="text-center py-6 text-xs text-slate-500">
                        กำลังค้นหา...
                      </TableCell>
                    </TableRow>
                  ) : customers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={2} className="text-center py-6 text-xs text-slate-500">
                        ไม่พบข้อมูลลูกค้า
                      </TableCell>
                    </TableRow>
                  ) : (
                    customers.map((c) => (
                      <TableRow
                        key={c.customer_code}
                        onClick={() => handleSelectCustomer(c)}
                        className="cursor-pointer hover:bg-blue-50/60 dark:hover:bg-blue-950/40 text-xs border-b border-slate-100 dark:border-slate-800"
                      >
                        <TableCell className="font-mono font-bold text-blue-700">
                          {c.customer_code}
                        </TableCell>
                        <TableCell className="font-medium">{c.customer_name}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── 9. Product Search Dialog Modal ─────────────────────────────── */}
      <Dialog open={productModalOpen} onOpenChange={setProductModalOpen}>
        <DialogContent className="max-w-xl bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Search className="w-4 h-4 text-emerald-600" />
              <span>ค้นหารหัสสินค้า (Product Master Lookup - BIKPM1)</span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
            <Input
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="พิมพ์รหัสสินค้า หรือชื่อสินค้า..."
              className="text-xs bg-slate-50 dark:bg-slate-800"
            />

            <div className="max-h-64 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <Table>
                <TableHeader className="bg-slate-50 dark:bg-slate-800 text-xs">
                  <TableRow>
                    <TableHead className="w-28">รหัสสินค้า</TableHead>
                    <TableHead>ชื่อสินค้า</TableHead>
                    <TableHead className="w-24 text-right">ราคา/หน่วย</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {productsLoading ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-6 text-xs text-slate-500">
                        กำลังค้นหา...
                      </TableCell>
                    </TableRow>
                  ) : (
                    products
                      .filter((p) => {
                        if (!productSearch.trim()) return true
                        const q = productSearch.toLowerCase()
                        return (
                          p.item_code.toLowerCase().includes(q) ||
                          p.item_name.toLowerCase().includes(q)
                        )
                      })
                      .map((p) => (
                        <TableRow
                          key={p.item_code}
                          onClick={() => handleSelectProduct(p)}
                          className="cursor-pointer hover:bg-emerald-50/60 dark:hover:bg-emerald-950/40 text-xs border-b border-slate-100 dark:border-slate-800"
                        >
                          <TableCell className="font-mono font-bold text-emerald-700">
                            {p.item_code}
                          </TableCell>
                          <TableCell className="font-medium truncate max-w-[200px]">
                            {p.item_name}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold">
                            {formatCurrency(p.unit_price)}
                          </TableCell>
                        </TableRow>
                      ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
