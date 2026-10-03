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
  Edit,
  Save,
  Eye,
  X,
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

  // State: Master List & Filters
  const [invoices, setInvoices] = useState<MasterInvoiceRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [docTypeFilter, setDocTypeFilter] = useState("ALL")
  const [currentPage, setCurrentPage] = useState(1)

  // State: Edit & Detail Modal (Double click opens here!)
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<"edit" | "voucher">("edit")
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceHeader | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [savingEdit, setSavingEdit] = useState(false)

  // Edit Form Fields
  const [editCustomerCode, setEditCustomerCode] = useState("")
  const [editCustomerName, setEditCustomerName] = useState("")
  const [editCustomerAddress, setEditCustomerAddress] = useState("")
  const [editInvoiceDate, setEditInvoiceDate] = useState("")
  const [editPaymentType, setEditPaymentType] = useState("R")
  const [editCreditDays, setEditCreditDays] = useState(30)
  const [editDepartment, setEditDepartment] = useState("62")
  const [editDeliveryMethod, setEditDeliveryMethod] = useState("L")
  const [editStatus, setEditStatus] = useState("A")
  const [editItems, setEditItems] = useState<DirectLineItem[]>([])

  // State: Create Direct Invoice Wizard (F6)
  const [wizardOpen, setWizardOpen] = useState(false)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1)
  const [savingNew, setSavingNew] = useState(false)

  // Wizard Header Form
  const [wDocType, setWDocType] = useState("175")
  const [wDocNo, setWDocNo] = useState("")
  const [wCustomerCode, setWCustomerCode] = useState("")
  const [wCustomerName, setWCustomerName] = useState("")
  const [wCustomerAddress, setWCustomerAddress] = useState("")
  const [wInvoiceDate, setWInvoiceDate] = useState("03/10/26")
  const [wPaymentType, setWPaymentType] = useState("R")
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
  const [lookupTarget, setLookupTarget] = useState<"wizard" | "edit">("wizard")

  const [productModalOpen, setProductModalOpen] = useState(false)
  const [productSearch, setProductSearch] = useState("")
  const [products, setProducts] = useState<ProductLookup[]>([])
  const [productsLoading, setProductsLoading] = useState(false)
  const [activeLineIndexForProduct, setActiveLineIndexForProduct] = useState<number | null>(null)
  const [productLookupTarget, setProductLookupTarget] = useState<"wizard" | "edit">("wizard")

  // 1. Fetch Invoices List
  const fetchInvoices = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/v1/general-sales/invoices?limit=500")
      if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลใบส่งสินค้า/ใบกำกับภาษีได้")
      const data = await res.json()
      setInvoices(data.items || [])
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [])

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

  // 4. Double-Click Row to Edit (or Click Pencil)
  const handleEditInvoice = async (row: MasterInvoiceRow) => {
    setDetailLoading(true)
    setDetailModalOpen(true)
    setModalMode("edit")
    fetchCustomers()
    fetchProducts()

    try {
      const res = await fetch(`/api/v1/general-sales/invoices/${encodeURIComponent(row.doc_no)}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลเอกสารเพื่อแก้ไขได้")
      const data = await res.json()
      const header: InvoiceHeader = data.header
      const items: InvoiceItem[] = data.items || []

      setSelectedInvoice(header)
      setEditCustomerCode(header.customer_code || row.customer_code)
      setEditCustomerName(header.customer_name || row.customer_name)
      setEditCustomerAddress(
        `${header.customer_address1 || ""} ${header.customer_address2 || ""}`.trim()
      )
      setEditInvoiceDate(header.doc_date_formatted || row.doc_date_formatted || "03/10/26")
      setEditPaymentType(header.credit_days && header.credit_days > 0 ? "R" : "C")
      setEditCreditDays(header.credit_days || 30)
      setEditDepartment(header.department_code || row.department_code || "62")
      setEditDeliveryMethod("L")
      setEditStatus(header.status || row.status || "A")

      const formattedItems: DirectLineItem[] = items.map((it, idx) => ({
        id: `edit-line-${idx + 1}`,
        product_code: it.product_code,
        product_name: it.product_name,
        warehouse: it.warehouse || "MKS",
        qty: Number(it.shipped_qty) || 1,
        unit_price: Number(it.unit_price) || 0,
        discount: 0,
        amount: Number(it.total_amount) || 0,
      }))

      setEditItems(
        formattedItems.length > 0
          ? formattedItems
          : [
              {
                id: "edit-line-1",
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
      setEditCustomerCode(row.customer_code)
      setEditCustomerName(row.customer_name)
      setEditInvoiceDate(row.doc_date_formatted)
      setEditItems([
        {
          id: "edit-line-1",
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

  // 5. Open Voucher Print Directly
  const handleOpenPrintPreview = async (row: MasterInvoiceRow) => {
    await handleEditInvoice(row)
    setModalMode("voucher")
  }

  // 6. Save Existing Invoice Changes (PUT)
  const handleSaveEditInvoice = async () => {
    if (!selectedInvoice) return

    if (!editCustomerCode.trim()) {
      alert("กรุณาระบุรหัสลูกค้า")
      return
    }

    const validItems = editItems.filter((i) => i.product_code.trim() && i.qty > 0)
    if (validItems.length === 0) {
      alert("กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")
      return
    }

    setSavingEdit(true)
    try {
      const payload = {
        customer_code: editCustomerCode.trim(),
        invoice_date: editInvoiceDate,
        credit_days: editPaymentType === "C" ? 0 : editCreditDays,
        department_code: editDepartment,
        delivery_method: editDeliveryMethod,
        status: editStatus,
        items: validItems.map((it, idx) => ({
          seq_no: idx + 1,
          product_code: it.product_code.trim(),
          shipped_qty: Number(it.qty),
          unit_price: Number(it.unit_price),
          warehouse: it.warehouse || "MKS",
        })),
      }

      const res = await fetch(`/api/v1/general-sales/invoices/${encodeURIComponent(selectedInvoice.doc_no)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const errJson = await res.json()
        throw new Error(errJson.detail || "บันทึกการแก้ไขไม่สำเร็จ")
      }

      alert(`แก้ไขเอกสารเลขที่ ${selectedInvoice.doc_no} เรียบร้อยแล้ว`)
      setDetailModalOpen(false)
      fetchInvoices()
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSavingEdit(false)
    }
  }

  // 7. Open Create Wizard (F6)
  const handleOpenWizard = () => {
    setWDocType("175")
    setWDocNo("")
    setWCustomerCode("")
    setWCustomerName("")
    setWCustomerAddress("")
    setWInvoiceDate("03/10/26")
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

  // Edit Mode Line Items Handler
  const handleEditLineItemChange = (index: number, field: keyof DirectLineItem, value: any) => {
    setEditItems((prev) => {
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

  const handleAddEditLineItem = () => {
    setEditItems((prev) => [
      ...prev,
      {
        id: `edit-line-${Date.now()}-${prev.length + 1}`,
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

  const handleRemoveEditLineItem = (index: number) => {
    if (editItems.length <= 1) return
    setEditItems((prev) => prev.filter((_, i) => i !== index))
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

  // Product Selection
  const handleSelectProduct = (p: ProductLookup) => {
    if (activeLineIndexForProduct === null) return
    const idx = activeLineIndexForProduct

    if (productLookupTarget === "edit") {
      setEditItems((prev) => {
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
    } else {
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
    }

    setProductModalOpen(false)
    setActiveLineIndexForProduct(null)
  }

  // Customer Selection
  const handleSelectCustomer = (c: CustomerLookup) => {
    if (lookupTarget === "edit") {
      setEditCustomerCode(c.customer_code)
      setEditCustomerName(c.customer_name)
      setEditCustomerAddress(`${c.address1 || ""} ${c.address2 || ""}`.trim())
      if (c.credit_days && editPaymentType === "R") {
        setEditCreditDays(c.credit_days)
      }
    } else {
      setWCustomerCode(c.customer_code)
      setWCustomerName(c.customer_name)
      setWCustomerAddress(`${c.address1 || ""} ${c.address2 || ""}`.trim())
      if (c.credit_days && wPaymentType === "R") {
        setWCreditDays(c.credit_days)
      }
    }
    setCustomerModalOpen(false)
  }

  // Calculation for Edit
  const editSubtotal = useMemo(() => {
    return editItems.reduce((acc, it) => acc + (Number(it.amount) || 0), 0)
  }, [editItems])

  const editDocType = selectedInvoice?.DCDAM1 || selectedInvoice?.doc_code || "175"
  const editHasVat = editDocType === "175" || editDocType === "125"
  const editVat = useMemo(() => {
    return editHasVat ? Math.round(editSubtotal * 0.07 * 100) / 100 : 0
  }, [editSubtotal, editHasVat])
  const editTotalAmount = useMemo(() => editSubtotal + editVat, [editSubtotal, editVat])

  // Calculation for Wizard
  const wizardSubtotal = useMemo(() => {
    return wLineItems.reduce((acc, it) => acc + (Number(it.amount) || 0), 0)
  }, [wLineItems])
  const wHasVat = wDocType === "175" || wDocType === "125"
  const wizardVat = useMemo(() => {
    return wHasVat ? Math.round(wizardSubtotal * 0.07 * 100) / 100 : 0
  }, [wizardSubtotal, wHasVat])
  const wizardTotalAmount = useMemo(() => wizardSubtotal + wizardVat, [wizardSubtotal, wizardVat])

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

      // Open in Edit / Voucher mode immediately
      handleOpenPrintPreview({
        status: "A",
        doc_code: wDocType,
        doc_no: resData.doc_no,
        doc_date: 260101,
        due_date: 260101,
        customer_code: wCustomerCode,
        customer_name: wCustomerName,
        total_amount: resData.total_amount,
        balance_amount: resData.total_amount,
        department_code: wDepartment,
        currency_code: "THB",
        doc_date_formatted: wInvoiceDate,
        due_date_formatted: wInvoiceDate,
        doc_name:
          wDocType === "115"
            ? "ใบส่งสินค้า"
            : wDocType === "125"
            ? "ใบกำกับภาษีขายสด"
            : "ใบกำกับภาษี/ส่งของ",
      })
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSavingNew(false)
    }
  }

  // Filtered & Sorted Invoices
  const filteredInvoices = useMemo(() => {
    let result = [...invoices]

    if (docTypeFilter !== "ALL") {
      result = result.filter((row) => (row.doc_code || "").trim() === docTypeFilter)
    }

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
  }, [invoices, docTypeFilter, searchTerm])

  // Pagination Calculations
  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / PAGE_SIZE))
  const paginatedInvoices = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return filteredInvoices.slice(start, start + PAGE_SIZE)
  }, [filteredInvoices, currentPage])

  // Summary Totals
  const totalAmountSum = useMemo(() => {
    return filteredInvoices.reduce((acc, row) => acc + (Number(row.total_amount) || 0), 0)
  }, [filteredInvoices])

  const totalBalanceSum = useMemo(() => {
    return filteredInvoices.reduce((acc, row) => acc + (Number(row.balance_amount) || 0), 0)
  }, [filteredInvoices])

  // Print Voucher handler
  const handlePrintVoucher = () => {
    printElement("printable-area", `ใบสำคัญ_${selectedInvoice?.doc_no || "ARM140"}`)
  }

  // Action Bar Handlers (F1 - F10, Enter, Esc)
  const handleF1Details = () => {
    if (paginatedInvoices.length > 0) {
      handleOpenPrintPreview(paginatedInvoices[0])
    }
  }

  const handleF2Reprint = () => {
    if (detailModalOpen && modalMode === "voucher") {
      handlePrintVoucher()
    } else if (paginatedInvoices.length > 0) {
      handleOpenPrintPreview(paginatedInvoices[0])
    }
  }

  const handleF3Exit = () => {
    if (detailModalOpen) setDetailModalOpen(false)
    else if (wizardOpen) setWizardOpen(false)
    else router.push("/general-sales")
  }

  const handleF10Save = () => {
    if (detailModalOpen && modalMode === "edit") {
      handleSaveEditInvoice()
    } else if (wizardOpen && wizardStep === 3) {
      handleSaveNewInvoice()
    }
  }

  // Keyboard Shortcuts Listener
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
        handleOpenWizard()
      } else if (e.key === "F10") {
        e.preventDefault()
        handleF10Save()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    detailModalOpen,
    modalMode,
    wizardOpen,
    wizardStep,
    paginatedInvoices,
    handleSaveEditInvoice,
    handleSaveNewInvoice,
    handlePrintVoucher,
    fetchInvoices,
  ])

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans pb-16">
      {/* ─── 1. Header Banner (AS/400 Standard) ─────────────────────────── */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4 sticky top-0 z-20 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="bg-blue-700 text-white font-mono text-xs font-bold px-2.5 py-1 rounded">
                ARM140C
              </span>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                เปิดใบส่งสินค้า / ใบกำกับภาษี (ไม่อ้างถึงใบคำสั่งซื้อ)
              </h1>
              <Badge variant="outline" className="border-blue-400 text-blue-700 dark:text-blue-300 bg-blue-50/50">
                Direct Sales Invoices
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-3">
              <span className="flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                <Building2 className="w-3.5 h-3.5 text-blue-600" />
                99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)
              </span>
              <span>•</span>
              <span className="font-mono text-slate-600">Period: 01/26 (ปี 2569)</span>
              <span>•</span>
              <span className="text-slate-500">ISZLIB: BIKAM1 / BIKST3 / BIKOM2</span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              onClick={handleOpenWizard}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>เปิดใบกำกับ/ส่งของใหม่ (F6)</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchInvoices}
              className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              <RefreshCw className={cn("w-4 h-4 mr-1", loading && "animate-spin")} />
              รีเฟรช (F5)
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportReportToExcel({
                  reportCode: "ARM140C",
                  reportTitle: "เปิดใบส่งสินค้า/ใบกำกับภาษี (ไม่อ้างถึงใบคำสั่งซื้อ)",
                  params: {
                    "ประเภทเอกสาร": docTypeFilter,
                    "ค้นหา": searchTerm || "-",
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
                  rows: filteredInvoices.map((inv) => [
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
              className="border-slate-300 dark:border-slate-700 text-emerald-700 dark:text-emerald-400 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 mr-1" />
              Excel
            </Button>
          </div>
        </div>

        {/* Search & Document Type Filters */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                type="text"
                placeholder="ค้นหาเลขที่เอกสาร, รหัสลูกค้า, ชื่อลูกค้า..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value)
                  setCurrentPage(1)
                }}
                className="pl-9 bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-sm h-9"
              />
            </div>
            {searchTerm && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSearchTerm("")}
                className="text-xs text-slate-500 h-8 px-2 cursor-pointer"
              >
                ล้าง
              </Button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
            {[
              { id: "ALL", label: "ทั้งหมด" },
              { id: "175", label: "175: ใบกำกับภาษี/ส่งของ" },
              { id: "125", label: "125: ใบกำกับภาษีขายสด" },
              { id: "115", label: "115: ใบส่งสินค้า" },
              { id: "135", label: "135/185: รับคืน/ลดหนี้" },
            ].map((f) => (
              <Button
                key={f.id}
                variant={docTypeFilter === f.id ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setDocTypeFilter(f.id)
                  setCurrentPage(1)
                }}
                className={cn(
                  "text-xs h-8 whitespace-nowrap cursor-pointer",
                  docTypeFilter === f.id
                    ? "bg-blue-700 hover:bg-blue-800 text-white font-medium"
                    : "border-slate-200 dark:border-slate-800 text-slate-600 hover:bg-slate-100"
                )}
              >
                {f.label}
              </Button>
            ))}
          </div>
        </div>
      </header>

      {/* ─── 2. Master Table ────────────────────────────────────────────── */}
      <main className="flex-1 p-6">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-blue-700 dark:text-blue-400 font-medium">
            💡 ดับเบิลคลิกที่แถวเพื่อแก้ไขข้อมูลเอกสาร หรือคลิกไอคอนขวาสุดเพื่อดูแบบพิมพ์
          </span>
          <span className="text-xs text-slate-500 font-mono">
            แสดง {paginatedInvoices.length} จาก {filteredInvoices.length} รายการ
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-100 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700">
                <TableRow>
                  <TableHead className="w-[150px] font-bold text-slate-700 dark:text-slate-200 text-xs">
                    เลขที่เอกสาร
                  </TableHead>
                  <TableHead className="w-[95px] text-center font-bold text-slate-700 dark:text-slate-200 text-xs">
                    วันที่
                  </TableHead>
                  <TableHead className="w-[95px] text-center font-bold text-slate-700 dark:text-slate-200 text-xs">
                    กำหนดชำระ
                  </TableHead>
                  <TableHead className="w-[110px] font-bold text-slate-700 dark:text-slate-200 text-xs">
                    รหัสลูกค้า
                  </TableHead>
                  <TableHead className="font-bold text-slate-700 dark:text-slate-200 text-xs min-w-[200px]">
                    ชื่อลูกค้า
                  </TableHead>
                  <TableHead className="w-[160px] font-bold text-slate-700 dark:text-slate-200 text-xs">
                    ประเภทเอกสาร
                  </TableHead>
                  <TableHead className="w-[125px] text-right font-bold text-slate-700 dark:text-slate-200 text-xs">
                    ยอดเงินรวม
                  </TableHead>
                  <TableHead className="w-[125px] text-right font-bold text-slate-700 dark:text-slate-200 text-xs">
                    ยอดคงค้าง
                  </TableHead>
                  <TableHead className="w-[80px] text-center font-bold text-slate-700 dark:text-slate-200 text-xs">
                    สถานะ
                  </TableHead>
                  <TableHead className="w-[140px] text-center font-bold text-slate-700 dark:text-slate-200 text-xs">
                    การดำเนินการ
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-44 text-center">
                      <div className="flex flex-col items-center justify-center gap-2 text-slate-500">
                        <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
                        <span className="text-sm">กำลังโหลดข้อมูลใบส่งสินค้า/ใบกำกับภาษี...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedInvoices.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-44 text-center">
                      <div className="flex flex-col items-center justify-center gap-2 text-slate-400">
                        <FileText className="w-8 h-8 stroke-[1.5]" />
                        <span className="text-sm">ไม่พบข้อมูลเอกสารตามเงื่อนไขที่เลือก</span>
                        {searchTerm && (
                          <Button
                            variant="link"
                            size="sm"
                            onClick={() => setSearchTerm("")}
                            className="text-xs text-blue-600 cursor-pointer"
                          >
                            ล้างคำค้นหา
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedInvoices.map((row, idx) => (
                    <TableRow
                      key={`${row.doc_code}-${row.doc_no}-${idx}`}
                      onDoubleClick={() => handleEditInvoice(row)}
                      title="ดับเบิลคลิกเพื่อเปิดโหมดแก้ไขข้อมูลเอกสาร"
                      className="cursor-pointer hover:bg-blue-50/60 dark:hover:bg-blue-950/20 transition-colors border-b border-slate-100 dark:border-slate-800"
                    >
                      <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400 text-sm">
                        {row.doc_no}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs text-slate-600 dark:text-slate-300">
                        {row.doc_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs text-slate-600 dark:text-slate-300">
                        {row.due_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-slate-600 dark:text-slate-400 font-semibold">
                        {row.customer_code}
                      </TableCell>
                      <TableCell className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate max-w-[240px]">
                        {row.customer_name || "-"}
                      </TableCell>
                      <TableCell className="text-xs">
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded text-[11px] font-medium inline-block",
                            row.doc_code === "115"
                              ? "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                              : row.doc_code === "125"
                              ? "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300"
                              : row.doc_code === "175"
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          )}
                        >
                          {row.doc_code}: {row.doc_name}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(row.total_amount)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-mono text-sm font-medium",
                          row.balance_amount > 0
                            ? "text-amber-700 dark:text-amber-400"
                            : "text-slate-400"
                        )}
                      >
                        {formatCurrency(row.balance_amount)}
                      </TableCell>
                      <TableCell className="text-center">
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
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleEditInvoice(row)
                            }}
                            className="h-6 text-[10px] px-1.5 border-blue-300 text-blue-700 hover:bg-blue-50 cursor-pointer gap-0.5"
                            title="แก้ไขข้อมูลเอกสาร (F5)"
                          >
                            <Edit className="w-3 h-3 text-blue-600" />
                            แก้ไข
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleEditInvoice(row)
                            }}
                            className="h-6 w-6 p-0 text-slate-600 hover:text-blue-600 cursor-pointer"
                            title="ดูรายละเอียดเอกสาร"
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
                            title="พิมพ์เอกสาร (F2)"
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
      </main>

      {/* ─── 3. Double-Click Edit & Voucher Modal ───────────────────────── */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border-slate-300">
          <DialogHeader className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
            <div className="flex items-center justify-between">
              <div>
                <DialogTitle className="text-lg font-bold flex items-center gap-2">
                  <Edit className="w-5 h-5 text-blue-600" />
                  <span>
                    {modalMode === "edit" ? "แก้ไขเอกสาร" : "แบบพิมพ์เอกสาร"} {selectedInvoice?.doc_no}
                  </span>
                  <Badge variant="outline" className="border-blue-400 text-blue-700 font-mono">
                    {selectedInvoice?.DCDAM1 || selectedInvoice?.doc_code}
                  </Badge>
                </DialogTitle>
                <p className="text-xs text-slate-500 mt-1">
                  {selectedInvoice?.doc_name} — บริษัท 99 สาขา 00 (สำนักงานใหญ่)
                </p>
              </div>

              {/* Mode Switcher Tabs */}
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant={modalMode === "edit" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setModalMode("edit")}
                  className={cn(
                    "text-xs h-8 cursor-pointer",
                    modalMode === "edit" ? "bg-blue-700 text-white font-medium" : ""
                  )}
                >
                  <Edit className="w-3.5 h-3.5 mr-1" />
                  แก้ไขข้อมูล (Edit)
                </Button>
                <Button
                  type="button"
                  variant={modalMode === "voucher" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setModalMode("voucher")}
                  className={cn(
                    "text-xs h-8 cursor-pointer",
                    modalMode === "voucher" ? "bg-blue-700 text-white font-medium" : ""
                  )}
                >
                  <Printer className="w-3.5 h-3.5 mr-1" />
                  แบบพิมพ์ (Voucher)
                </Button>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6">
            {detailLoading ? (
              <div className="h-64 flex flex-col items-center justify-center gap-2 text-slate-500">
                <RefreshCw className="w-8 h-8 animate-spin text-blue-600" />
                <span className="text-sm">กำลังโหลดรายละเอียดเอกสาร...</span>
              </div>
            ) : modalMode === "edit" ? (
              /* ─── EDIT FORM (SCRN03 & SCRN04) ────────────────────────── */
              <div className="space-y-6">
                {/* Header Locked & Editable Details */}
                <div className="p-4 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div>
                      <span className="text-xs text-slate-500 block mb-0.5">เลขที่เอกสาร (Locked)</span>
                      <Input
                        value={selectedInvoice?.doc_no || ""}
                        disabled
                        className="font-mono font-bold text-red-700 dark:text-red-400 bg-slate-100 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      />
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 block mb-0.5">ประเภทเอกสาร</span>
                      <Input
                        value={`${selectedInvoice?.DCDAM1 || "175"}: ${selectedInvoice?.doc_name || ""}`}
                        disabled
                        className="text-xs font-bold text-red-700 dark:text-red-400 bg-slate-100 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-slate-700 block mb-0.5">วันที่เอกสาร *</span>
                      <AS400DatePicker value={editInvoiceDate} onChange={setEditInvoiceDate} />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-slate-700 block mb-0.5">สถานะเอกสาร</span>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant={editStatus === "A" ? "default" : "outline"}
                          size="sm"
                          onClick={() => setEditStatus("A")}
                          className={cn(
                            "flex-1 text-xs h-9 cursor-pointer",
                            editStatus === "A" ? "bg-emerald-600 text-white" : ""
                          )}
                        >
                          Active
                        </Button>
                        <Button
                          type="button"
                          variant={editStatus === "C" ? "default" : "outline"}
                          size="sm"
                          onClick={() => setEditStatus("C")}
                          className={cn(
                            "flex-1 text-xs h-9 cursor-pointer",
                            editStatus === "C" ? "bg-rose-600 text-white" : ""
                          )}
                        >
                          Inactive
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* Customer Information */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-200">
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">
                        รหัสลูกค้า (Customer) *
                      </label>
                      <div className="flex gap-1.5">
                        <Input
                          value={editCustomerCode}
                          onChange={(e) => setEditCustomerCode(e.target.value)}
                          maxLength={10}
                          className="font-mono text-sm bg-white"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setLookupTarget("edit")
                            fetchCustomers()
                            setCustomerModalOpen(true)
                          }}
                          className="border-slate-300 text-xs px-2.5 cursor-pointer"
                        >
                          <Search className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">ชื่อลูกค้า</label>
                      <Input
                        value={editCustomerName}
                        onChange={(e) => setEditCustomerName(e.target.value)}
                        className="text-sm bg-white"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">ที่อยู่ลูกค้า</label>
                      <Input
                        value={editCustomerAddress}
                        onChange={(e) => setEditCustomerAddress(e.target.value)}
                        className="text-sm bg-white"
                      />
                    </div>
                  </div>

                  {/* Terms & Department */}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-3 border-t border-slate-200">
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">ประเภทการชำระ</label>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant={editPaymentType === "C" ? "default" : "outline"}
                          size="sm"
                          onClick={() => {
                            setEditPaymentType("C")
                            setEditCreditDays(0)
                          }}
                          className={cn(
                            "flex-1 text-xs h-9 cursor-pointer",
                            editPaymentType === "C" ? "bg-blue-700 text-white" : ""
                          )}
                        >
                          เงินสด (C)
                        </Button>
                        <Button
                          type="button"
                          variant={editPaymentType === "R" ? "default" : "outline"}
                          size="sm"
                          onClick={() => {
                            setEditPaymentType("R")
                            if (editCreditDays === 0) setEditCreditDays(30)
                          }}
                          className={cn(
                            "flex-1 text-xs h-9 cursor-pointer",
                            editPaymentType === "R" ? "bg-blue-700 text-white" : ""
                          )}
                        >
                          เงินเชื่อ (R)
                        </Button>
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">เครดิต (วัน)</label>
                      <Input
                        type="number"
                        value={editCreditDays}
                        disabled={editPaymentType === "C"}
                        onChange={(e) => setEditCreditDays(Number(e.target.value) || 0)}
                        onFocus={(e) => e.target.select()}
                        className="font-mono text-sm bg-white"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">แผนก</label>
                      <Input
                        value={editDepartment}
                        onChange={(e) => setEditDepartment(e.target.value)}
                        maxLength={2}
                        className="font-mono text-sm bg-white"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">วิธีจัดส่ง</label>
                      <select
                        value={editDeliveryMethod}
                        onChange={(e) => setEditDeliveryMethod(e.target.value)}
                        className="w-full h-9 rounded-md border border-slate-200 dark:border-slate-700 bg-white px-3 text-xs"
                      >
                        <option value="L">L — บริษัทจัดส่ง (Delivery)</option>
                        <option value="R">R — ลูกค้ารับเอง (Pick up)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Editable Line Items */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      รายการสินค้าในเอกสาร ({editItems.length} รายการ)
                    </h4>
                    <Button
                      type="button"
                      onClick={handleAddEditLineItem}
                      size="sm"
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>เพิ่มรายการสินค้า</span>
                    </Button>
                  </div>

                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                    <Table>
                      <TableHeader className="bg-slate-100 dark:bg-slate-800 text-xs">
                        <TableRow>
                          <TableHead className="w-10 text-center">#</TableHead>
                          <TableHead className="w-48">รหัสสินค้า / ค้นหา (F4)</TableHead>
                          <TableHead className="min-w-[180px]">รายละเอียดสินค้า</TableHead>
                          <TableHead className="w-20">คลัง</TableHead>
                          <TableHead className="w-24 text-right">จำนวน</TableHead>
                          <TableHead className="w-28 text-right">ราคาต่อหน่วย</TableHead>
                          <TableHead className="w-28 text-right">จำนวนเงิน</TableHead>
                          <TableHead className="w-12 text-center">ลบ</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {editItems.map((item, idx) => (
                          <TableRow key={item.id} className="hover:bg-transparent">
                            <TableCell className="text-center font-mono text-xs">{idx + 1}</TableCell>
                            <TableCell>
                              <div className="flex gap-1 items-center">
                                <Input
                                  value={item.product_code}
                                  onChange={(e) =>
                                    handleEditLineItemChange(idx, "product_code", e.target.value.toUpperCase())
                                  }
                                  maxLength={20}
                                  className="font-mono text-xs h-8 bg-white uppercase"
                                />
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setProductLookupTarget("edit")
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
                                  handleEditLineItemChange(idx, "product_name", e.target.value)
                                }
                                className="text-xs h-8 bg-white"
                              />
                            </TableCell>
                            <TableCell>
                              <Input
                                value={item.warehouse}
                                onChange={(e) =>
                                  handleEditLineItemChange(idx, "warehouse", e.target.value.toUpperCase())
                                }
                                maxLength={5}
                                className="font-mono text-xs h-8 text-center bg-white uppercase"
                              />
                            </TableCell>
                            <TableCell>
                              <Input
                                type="number"
                                value={item.qty}
                                onChange={(e) => handleEditLineItemChange(idx, "qty", e.target.value)}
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
                                  handleEditLineItemChange(idx, "unit_price", e.target.value)
                                }
                                onFocus={(e) => e.target.select()}
                                className="font-mono text-xs h-8 text-right bg-white"
                              />
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs font-bold text-slate-800">
                              {formatCurrency(item.amount)}
                            </TableCell>
                            <TableCell className="text-center">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRemoveEditLineItem(idx)}
                                disabled={editItems.length <= 1}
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

                  {/* Edit Amount Summary */}
                  <div className="flex justify-between items-center p-4 bg-blue-50/50 dark:bg-blue-950/30 rounded-lg border border-blue-200">
                    <div className="text-xs text-blue-900 dark:text-blue-200">
                      <span className="font-bold">ตัวอักษร: </span>
                      <span>( {thaiBahtText(editTotalAmount)} )</span>
                    </div>

                    <div className="flex items-center gap-6 text-xs">
                      <div>
                        <span className="text-slate-500 block">มูลค่าก่อนภาษี:</span>
                        <span className="font-mono font-bold text-sm text-slate-800">
                          {formatCurrency(editSubtotal)}
                        </span>
                      </div>
                      {editHasVat && (
                        <div>
                          <span className="text-slate-500 block">ภาษี 7%:</span>
                          <span className="font-mono font-bold text-sm text-slate-800">
                            {formatCurrency(editVat)}
                          </span>
                        </div>
                      )}
                      <div>
                        <span className="text-slate-500 block">ยอดสุทธิรวมทั้งสิ้น:</span>
                        <span className="font-mono font-bold text-base text-blue-700">
                          {formatCurrency(editTotalAmount)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* ─── VOUCHER PRINT VIEW ─────────────────────────────────── */
              <div
                id="printable-area"
                className="bg-white text-slate-900 border border-slate-300 p-8 rounded shadow-sm max-w-3xl mx-auto font-sans text-xs leading-relaxed"
              >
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
                      {selectedInvoice?.DCDAM1 === "115"
                        ? "ใบส่งสินค้า (DELIVERY SLIP)"
                        : selectedInvoice?.DCDAM1 === "125"
                        ? "ใบกำกับภาษี / ใบเสร็จรับเงิน (TAX INVOICE / RECEIPT)"
                        : "ใบส่งสินค้า / ใบกำกับภาษี (DELIVERY ORDER / TAX INVOICE)"}
                    </h3>
                    <p className="text-xs font-mono font-bold text-slate-800 mt-1">
                      เลขที่: {selectedInvoice?.doc_no}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      วันที่: {editInvoiceDate || selectedInvoice?.doc_date_formatted || "-"}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 my-4 py-2 border-b border-slate-200 text-[11px]">
                  <div>
                    <span className="font-bold text-slate-700">ชื่อลูกค้า: </span>
                    <span className="font-semibold text-slate-900">
                      {editCustomerName || selectedInvoice?.customer_name}
                    </span>
                    <br />
                    <span className="font-bold text-slate-700">รหัสลูกค้า: </span>
                    <span className="font-mono text-slate-800">
                      {editCustomerCode || selectedInvoice?.customer_code}
                    </span>
                    <br />
                    <span className="font-bold text-slate-700">ที่อยู่: </span>
                    <span className="text-slate-600">
                      {editCustomerAddress || selectedInvoice?.customer_address1 || "จังหวัดระยอง"}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-slate-700">เงื่อนไขการชำระ: </span>
                    <span>
                      {editPaymentType === "R" && editCreditDays > 0
                        ? `เครดิต ${editCreditDays} วัน`
                        : "เงินสด (Cash)"}
                    </span>
                    <br />
                    <span className="font-bold text-slate-700">แผนก: </span>
                    <span>{editDepartment || "62 (ฝ่ายอะไหล่/ทั่วไป)"}</span>
                  </div>
                </div>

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
                    {editItems.map((it, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 px-2 text-center font-mono">{idx + 1}</td>
                        <td className="py-1.5 px-2 font-mono font-medium">{it.product_code}</td>
                        <td className="py-1.5 px-2">
                          <div className="font-medium text-slate-900">{it.product_name}</div>
                          {it.warehouse && (
                            <div className="text-[10px] text-slate-500 font-mono">คลัง: {it.warehouse}</div>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono">{it.qty}</td>
                        <td className="py-1.5 px-2 text-right font-mono">
                          {formatCurrency(it.unit_price)}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono font-medium">
                          {formatCurrency(it.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="border-t-2 border-slate-800 pt-3 mt-4">
                  <div className="flex justify-between items-start gap-4">
                    <div className="flex-1 bg-slate-50 p-2.5 rounded border border-slate-200">
                      <span className="font-bold text-slate-700 text-[10px] block">
                        จำนวนเงินตัวอักษร:
                      </span>
                      <span className="text-xs font-semibold text-blue-900">
                        ( {thaiBahtText(editTotalAmount)} )
                      </span>
                    </div>

                    <div className="w-64 space-y-1.5 text-right text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-slate-600">มูลค่าสินค้าก่อนภาษี:</span>
                        <span className="font-mono font-semibold">{formatCurrency(editSubtotal)}</span>
                      </div>
                      {editHasVat && (
                        <div className="flex justify-between text-slate-600">
                          <span>ภาษีมูลค่าเพิ่ม (7%):</span>
                          <span className="font-mono font-semibold">{formatCurrency(editVat)}</span>
                        </div>
                      )}
                      <div className="flex justify-between border-t border-slate-400 pt-1 text-xs font-bold text-slate-900">
                        <span>จำนวนเงินรวมสุทธิ:</span>
                        <span className="font-mono text-sm text-blue-800">
                          {formatCurrency(editTotalAmount)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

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
                    <span className="font-bold text-slate-700">ผู้ส่งมอบสินค้า</span>
                    <p className="text-slate-500 text-[9px] mt-0.5">วันที่ ..../..../....</p>
                  </div>
                  <div>
                    <div className="border-b border-slate-400 pb-8 mb-1"></div>
                    <span className="font-bold text-slate-700">ผู้รับสินค้า / บริการ</span>
                    <p className="text-slate-500 text-[9px] mt-0.5">วันที่ ..../..../....</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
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
              {modalMode === "edit" ? (
                <Button
                  onClick={handleSaveEditInvoice}
                  disabled={savingEdit}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 cursor-pointer flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingEdit ? "กำลังบันทึก..." : "บันทึกการแก้ไข (F10)"}</span>
                </Button>
              ) : (
                <Button
                  onClick={handlePrintVoucher}
                  className="bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold px-4 cursor-pointer flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>สั่งพิมพ์เอกสาร (F2)</span>
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── 4. Create Direct Invoice Wizard Modal (F6) ─────────────────── */}
      <Dialog open={wizardOpen} onOpenChange={setWizardOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border-slate-300">
          <DialogHeader className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
            <div className="flex items-center justify-between">
              <div>
                <DialogTitle className="text-lg font-bold flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-emerald-600" />
                  <span>เปิดใบส่งสินค้า / ใบกำกับภาษีขายตรง (ARM140C)</span>
                </DialogTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  ขั้นตอนที่ {wizardStep} จาก 3:{" "}
                  {wizardStep === 1
                    ? "กำหนดหัวเอกสาร (SCRN01 / SCRN03)"
                    : wizardStep === 2
                    ? "บันทึกรายการสินค้า (SCRN04 / UPDSFL)"
                    : "สรุปยอดเงินและภาษี (SCRN07)"}
                </p>
              </div>

              {/* Step Indicators */}
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span
                  className={cn(
                    "px-2.5 py-1 rounded-full",
                    wizardStep === 1
                      ? "bg-blue-600 text-white"
                      : wizardStep > 1
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-200 text-slate-600"
                  )}
                >
                  1. หัวเอกสาร
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <span
                  className={cn(
                    "px-2.5 py-1 rounded-full",
                    wizardStep === 2
                      ? "bg-blue-600 text-white"
                      : wizardStep > 2
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-200 text-slate-600"
                  )}
                >
                  2. รายการสินค้า
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <span
                  className={cn(
                    "px-2.5 py-1 rounded-full",
                    wizardStep === 3 ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-600"
                  )}
                >
                  3. สรุปยอด
                </span>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* STEP 1: Document Header */}
            {wizardStep === 1 && (
              <div className="space-y-5">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-2">
                    เลือกประเภทเอกสารที่ต้องการเปิด
                  </label>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {[
                      {
                        code: "175",
                        title: "175: ใบส่งสินค้า/ใบกำกับภาษี",
                        desc: "ส่งมอบสินค้าพร้อมใบกำกับภาษี (คิด VAT 7%)",
                      },
                      {
                        code: "125",
                        title: "125: ใบกำกับภาษีขายสด",
                        desc: "ขายสดหน้าร้าน / ฝ่ายบริการ (คิด VAT 7%)",
                      },
                      {
                        code: "115",
                        title: "115: ใบส่งสินค้าชั่วคราว",
                        desc: "ส่งสินค้าเพื่อวางบิลหรือตรวจรับ (ยังไม่คิดภาษี)",
                      },
                    ].map((dt) => (
                      <div
                        key={dt.code}
                        onClick={() => setWDocType(dt.code)}
                        className={cn(
                          "cursor-pointer p-3.5 rounded-lg border text-left transition-all",
                          wDocType === dt.code
                            ? "border-blue-600 bg-blue-50/50 dark:bg-blue-950/30 ring-1 ring-blue-600"
                            : "border-slate-200 hover:border-slate-300 bg-white dark:bg-slate-800"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm text-slate-900 dark:text-white">
                            {dt.title}
                          </span>
                          {wDocType === dt.code && <Check className="w-4 h-4 text-blue-600" />}
                        </div>
                        <p className="text-xs text-slate-500 mt-1">{dt.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Company & Branch Locked */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200 text-xs">
                  <div>
                    <span className="text-slate-500 block mb-0.5">บริษัท (Company)</span>
                    <span className="font-bold text-red-700 dark:text-red-400">
                      99 — บ.ระยองอีซูซุเซลส์ จก.
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block mb-0.5">สาขา (Branch)</span>
                    <span className="font-bold text-red-700 dark:text-red-400">
                      00 — สำนักงานใหญ่
                    </span>
                  </div>
                </div>

                {/* Customer Lookup & Date */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2">
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      รหัสลูกค้า (Customer Code) *
                    </label>
                    <div className="flex gap-2">
                      <Input
                        value={wCustomerCode}
                        onChange={(e) => setWCustomerCode(e.target.value)}
                        placeholder="กรอกรหัสลูกค้า หรือกดค้นหา"
                        maxLength={10}
                        className="font-mono text-sm bg-white"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setLookupTarget("wizard")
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
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      วันที่เอกสาร (DD/MM/YY) *
                    </label>
                    <AS400DatePicker value={wInvoiceDate} onChange={setWInvoiceDate} />
                  </div>
                </div>

                {/* Customer Name & Address */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">ชื่อลูกค้า</label>
                    <Input
                      value={wCustomerName}
                      onChange={(e) => setWCustomerName(e.target.value)}
                      placeholder="ชื่อลูกค้า / บริษัท"
                      className="text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">ที่อยู่ลูกค้า</label>
                    <Input
                      value={wCustomerAddress}
                      onChange={(e) => setWCustomerAddress(e.target.value)}
                      placeholder="ที่อยู่สำหรับออกใบกำกับภาษี"
                      className="text-sm bg-white"
                    />
                  </div>
                </div>

                {/* Terms */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">ประเภทการชำระ</label>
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
                    <label className="text-xs font-bold text-slate-700 block mb-1">เครดิต (วัน)</label>
                    <Input
                      type="number"
                      value={wCreditDays}
                      disabled={wPaymentType === "C"}
                      onChange={(e) => setWCreditDays(Number(e.target.value) || 0)}
                      onFocus={(e) => e.target.select()}
                      className="font-mono text-sm bg-white"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">แผนก</label>
                    <Input
                      value={wDepartment}
                      onChange={(e) => setWDepartment(e.target.value)}
                      maxLength={2}
                      className="font-mono text-sm bg-white"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">วิธีจัดส่ง</label>
                    <select
                      value={wDeliveryMethod}
                      onChange={(e) => setWDeliveryMethod(e.target.value)}
                      className="w-full h-9 rounded-md border border-slate-200 dark:border-slate-700 bg-white px-3 text-xs"
                    >
                      <option value="L">L — บริษัทจัดส่ง (Delivery)</option>
                      <option value="R">R — ลูกค้ารับเอง (Pick up)</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: Line Items */}
            {wizardStep === 2 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      รายการสินค้าที่ต้องการเปิดบิลขายตรง (SCRN04)
                    </h3>
                    <p className="text-xs text-slate-500">
                      พิมพ์รหัสสินค้าหรือกดค้นหา (F4) เพื่อดึงข้อมูลสินค้าและราคาขายมาตรฐาน
                    </p>
                  </div>

                  <Button
                    type="button"
                    onClick={handleAddWizardLineItem}
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>เพิ่มรายการสินค้า</span>
                  </Button>
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader className="bg-slate-100 dark:bg-slate-800 text-xs">
                      <TableRow>
                        <TableHead className="w-10 text-center">ลำดับ</TableHead>
                        <TableHead className="w-48">รหัสสินค้า / ค้นหา (F4)</TableHead>
                        <TableHead className="min-w-[180px]">ชื่อและรายละเอียดสินค้า</TableHead>
                        <TableHead className="w-20">คลัง</TableHead>
                        <TableHead className="w-24 text-right">จำนวน</TableHead>
                        <TableHead className="w-28 text-right">ราคาต่อหน่วย</TableHead>
                        <TableHead className="w-28 text-right">จำนวนเงิน</TableHead>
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
                                onBlur={() => {
                                  if (item.product_code) {
                                    const match = products.find(
                                      (p) =>
                                        p.item_code.trim().toUpperCase() ===
                                        item.product_code.trim().toUpperCase()
                                    )
                                    if (match) {
                                      handleWizardLineItemChange(idx, "product_name", match.item_name)
                                      if (item.unit_price === 0) {
                                        handleWizardLineItemChange(idx, "unit_price", match.unit_price)
                                      }
                                    }
                                  }
                                }}
                                maxLength={20}
                                placeholder="รหัสสินค้า"
                                className="font-mono text-xs h-8 bg-white uppercase"
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setProductLookupTarget("wizard")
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
                              placeholder="รายละเอียดสินค้า"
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
                          <TableCell>
                            <Input
                              type="number"
                              value={item.qty}
                              onChange={(e) => handleWizardLineItemChange(idx, "qty", e.target.value)}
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
                          <TableCell className="text-right font-mono text-xs font-bold text-slate-800">
                            {formatCurrency(item.amount)}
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

                <div className="flex justify-end p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200">
                  <div className="text-right">
                    <span className="text-xs text-slate-500 mr-3">
                      รวมเงินค่าสินค้า ({wLineItems.length} รายการ):
                    </span>
                    <span className="font-mono text-base font-bold text-blue-700">
                      {formatCurrency(wizardSubtotal)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3: Summary */}
            {wizardStep === 3 && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-slate-50 dark:bg-slate-800/40 p-5 rounded-lg border border-slate-200 space-y-3">
                    <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                      ข้อมูลเอกสาร
                    </h4>
                    <div className="text-xs space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-slate-500">ประเภทเอกสาร:</span>
                        <span className="font-semibold text-slate-900">
                          {wDocType === "115"
                            ? "115: ใบส่งสินค้า (Delivery Slip)"
                            : wDocType === "125"
                            ? "125: ใบกำกับภาษีขายสด (Cash Tax Invoice)"
                            : "175: ใบส่งสินค้า/ใบกำกับภาษี (Tax Invoice)"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">วันที่เอกสาร:</span>
                        <span className="font-mono font-medium">{wInvoiceDate}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">ลูกค้า:</span>
                        <span className="font-semibold text-slate-900">
                          {wCustomerCode} — {wCustomerName}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">เงื่อนไขการชำระ:</span>
                        <span>{wPaymentType === "C" ? "เงินสด" : `เครดิต ${wCreditDays} วัน`}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">จำนวนรายการสินค้า:</span>
                        <span className="font-mono font-bold">{wLineItems.length} รายการ</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-blue-50/50 dark:bg-blue-950/20 p-5 rounded-lg border border-blue-200 space-y-3">
                    <h4 className="text-xs font-bold text-blue-900 uppercase tracking-wider">
                      ยอดเงินและภาษี (บาท)
                    </h4>
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-600">มูลค่าสินค้าก่อนภาษี:</span>
                        <span className="font-mono text-sm font-semibold">
                          {formatCurrency(wizardSubtotal)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">
                          ภาษีมูลค่าเพิ่ม (VAT {wHasVat ? "7%" : "0%"}):
                        </span>
                        <span className="font-mono text-sm font-semibold">
                          {formatCurrency(wizardVat)}
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-blue-300 pt-2 text-sm font-bold text-blue-950">
                        <span>ยอดสุทธิรวมทั้งสิ้น:</span>
                        <span className="font-mono text-base text-blue-700">
                          {formatCurrency(wizardTotalAmount)}
                        </span>
                      </div>
                    </div>
                    <div className="mt-3 pt-2 border-t border-blue-200 text-[11px] text-blue-800">
                      <span className="font-semibold">ตัวอักษร: </span>
                      <span>( {thaiBahtText(wizardTotalAmount)} )</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <label className="text-xs font-bold text-slate-700 block">
                    หมายเหตุเพิ่มเติมท้ายเอกสาร (NAR#1, NAR#2)
                  </label>
                  <div className="space-y-2">
                    <Input
                      value={wRemarks1}
                      onChange={(e) => setWRemarks1(e.target.value)}
                      placeholder="หมายเหตุบรรทัดที่ 1"
                      className="text-xs bg-white"
                    />
                    <Input
                      value={wRemarks2}
                      onChange={(e) => setWRemarks2(e.target.value)}
                      placeholder="หมายเหตุบรรทัดที่ 2"
                      className="text-xs bg-white"
                    />
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {COMMON_REMARKS.map((chip, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          if (!wRemarks1) setWRemarks1(chip)
                          else if (!wRemarks2) setWRemarks2(chip)
                        }}
                        className="text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded transition-colors cursor-pointer"
                      >
                        + {chip}
                      </button>
                    ))}
                  </div>
                </div>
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
                  onClick={() => setWizardStep((prev) => (prev - 1) as 1 | 2)}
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
                    if (wizardStep === 1) {
                      if (!wCustomerCode.trim()) {
                        alert("กรุณาเลือกลูกค้าก่อนดำเนินการต่อ")
                        return
                      }
                      setWizardStep(2)
                    } else if (wizardStep === 2) {
                      const valid = wLineItems.some((i) => i.product_code.trim() && i.qty > 0)
                      if (!valid) {
                        alert("กรุณาระบุรหัสสินค้าและจำนวนสินค้าอย่างน้อย 1 รายการ")
                        return
                      }
                      setWizardStep(3)
                    }
                  }}
                  className="bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold px-4 cursor-pointer"
                >
                  <span>ถัดไป</span>
                  <ChevronRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  disabled={savingNew}
                  onClick={handleSaveNewInvoice}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{savingNew ? "กำลังบันทึก..." : "ยืนยันและเปิดเอกสาร (F10)"}</span>
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── 5. Customer Lookup Modal (F4 Prompt) ───────────────────────── */}
      <Dialog open={customerModalOpen} onOpenChange={setCustomerModalOpen}>
        <DialogContent className="max-w-xl max-h-[80vh] flex flex-col p-0 overflow-hidden bg-white">
          <DialogHeader className="px-5 py-3 border-b border-slate-200">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Search className="w-4 h-4 text-blue-600" />
              <span>ค้นหาข้อมูลลูกค้า (F4 Customer Lookup - BIKCM1)</span>
            </DialogTitle>
          </DialogHeader>

          <div className="p-4 border-b border-slate-100">
            <Input
              type="text"
              placeholder="ค้นหาด้วยรหัสหรือชื่อลูกค้า..."
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              className="text-xs h-8"
              autoFocus
            />
          </div>

          <div className="flex-1 overflow-y-auto p-2 max-h-96">
            {customersLoading ? (
              <div className="p-8 text-center text-xs text-slate-500">กำลังค้นหาข้อมูลลูกค้า...</div>
            ) : (
              <div className="space-y-1">
                {customers
                  .filter(
                    (c) =>
                      c.customer_code.toLowerCase().includes(customerSearch.toLowerCase()) ||
                      c.customer_name.toLowerCase().includes(customerSearch.toLowerCase())
                  )
                  .map((c) => (
                    <div
                      key={c.customer_code}
                      onClick={() => handleSelectCustomer(c)}
                      className="p-2.5 rounded hover:bg-blue-50 cursor-pointer border border-transparent hover:border-blue-200 transition-colors flex justify-between items-center text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-blue-700 mr-2">
                          {c.customer_code}
                        </span>
                        <span className="font-medium text-slate-800">{c.customer_name}</span>
                        {(c.address1 || c.address2) && (
                          <p className="text-[11px] text-slate-500 truncate max-w-sm mt-0.5">
                            {c.address1} {c.address2}
                          </p>
                        )}
                      </div>
                      <Badge variant="outline" className="text-[10px]">
                        เครดิต {c.credit_days || 30} วัน
                      </Badge>
                    </div>
                  ))}
              </div>
            )}
          </div>

          <DialogFooter className="px-4 py-2 border-t border-slate-100">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCustomerModalOpen(false)}
              className="text-xs h-7 cursor-pointer"
            >
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── 6. Product Lookup Modal (F4 Prompt) ────────────────────────── */}
      <Dialog open={productModalOpen} onOpenChange={setProductModalOpen}>
        <DialogContent className="max-w-xl max-h-[80vh] flex flex-col p-0 overflow-hidden bg-white">
          <DialogHeader className="px-5 py-3 border-b border-slate-200">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Search className="w-4 h-4 text-blue-600" />
              <span>ค้นหารายการสินค้า (F4 Product Lookup - BIKPM1)</span>
            </DialogTitle>
          </DialogHeader>

          <div className="p-4 border-b border-slate-100">
            <Input
              type="text"
              placeholder="ค้นหาด้วยรหัสสินค้าหรือชื่อรุ่น..."
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              className="text-xs h-8"
              autoFocus
            />
          </div>

          <div className="flex-1 overflow-y-auto p-2 max-h-96">
            {productsLoading ? (
              <div className="p-8 text-center text-xs text-slate-500">กำลังค้นหาข้อมูลสินค้า...</div>
            ) : (
              <div className="space-y-1">
                {products
                  .filter(
                    (p) =>
                      p.item_code.toLowerCase().includes(productSearch.toLowerCase()) ||
                      p.item_name.toLowerCase().includes(productSearch.toLowerCase())
                  )
                  .map((p) => (
                    <div
                      key={p.item_code}
                      onClick={() => handleSelectProduct(p)}
                      className="p-2.5 rounded hover:bg-blue-50 cursor-pointer border border-transparent hover:border-blue-200 transition-colors flex justify-between items-center text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-blue-700 mr-2">
                          {p.item_code}
                        </span>
                        <span className="font-medium text-slate-800">{p.item_name}</span>
                      </div>
                      <div className="text-right">
                        <span className="font-mono font-semibold text-slate-900 block">
                          {formatCurrency(p.unit_price)}
                        </span>
                        <span className="text-[10px] text-slate-400">คลัง: {p.warehouse || "MKS"}</span>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>

          <DialogFooter className="px-4 py-2 border-t border-slate-100">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setProductModalOpen(false)}
              className="text-xs h-7 cursor-pointer"
            >
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── 7. Sticky Bottom Action Bar with Approved ARM130C Style ───── */}
      <footer className="sticky bottom-0 z-40 flex items-center justify-between px-3 py-1.5 border-t border-border/80 bg-muted/40 shrink-0 text-xs select-none">
        {/* Counters & Amount Summary */}
        <div className="flex items-center gap-3 text-muted-foreground flex-wrap">
          <span>
            รวมทั้งหมด: <strong className="text-foreground font-mono">{filteredInvoices.length}</strong> ฉบับ
          </span>
          <span>•</span>
          <span>
            ยอดเงินรวม:{" "}
            <strong className="text-emerald-800 font-mono font-semibold">
              {formatCurrency(totalAmountSum)}
            </strong>{" "}
            บาท
          </span>
          <span>•</span>
          <span>
            ยอดคงค้าง:{" "}
            <strong className="text-amber-800 font-mono font-semibold">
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

        {/* Real Clickable Action Buttons */}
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
            onClick={() => {
              if (paginatedInvoices.length > 0) {
                handleEditInvoice(paginatedInvoices[0])
              }
            }}
          >
            <Edit className="h-3.5 w-3.5 text-blue-600" />
            แก้ไขเอกสาร (F5)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-slate-300 cursor-pointer"
            onClick={() => {
              if (paginatedInvoices.length > 0) {
                handleOpenPrintPreview(paginatedInvoices[0])
              }
            }}
          >
            <Printer className="h-3.5 w-3.5 text-slate-600" />
            พิมพ์เอกสาร (F2)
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
                  "ค้นหา": searchTerm || "-",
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
                rows: filteredInvoices.map((inv) => [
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
