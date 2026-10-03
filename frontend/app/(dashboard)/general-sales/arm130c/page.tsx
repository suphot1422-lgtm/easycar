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
  FileText,
  Building2,
  Clock,
  Eye,
  Check,
  Truck,
  ArrowRight,
  CreditCard,
  Edit,
  Save,
  Trash2,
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
  DCDAM1: string
  DNOAM1: string
  CNOAM1: string
  AMTAM1: number
  BALAM1: number
  IDTAM1: number
  DDTAM1: number
  CRTAM1: number
  DEPAM1: string
  STSAM1: string
  ORDAM1?: number | null
  customer_name: string
  customer_address1?: string
  customer_address2?: string
  doc_date_formatted?: string
  due_date_formatted?: string
  doc_name?: string
  total_amount: number
  balance_amount: number
}

interface InvoiceDetailResponse {
  header: InvoiceHeader
  items: InvoiceItem[]
  subtotal: number
  vat_amount: number
  net_total: number
}

interface PendingSalesOrderItem {
  order_no: number
  seq_no: number
  product_code: string
  product_name: string
  order_qty: number
  balance_qty: number
  unit_price: number
  warehouse: string
  amount: number
}

interface PendingSalesOrder {
  order_no: number
  order_date: number
  order_date_formatted: string
  customer_code: string
  customer_name: string
  credit_days: number
  department_code: string
  delivery_method: string
  is_approved: boolean
  items: PendingSalesOrderItem[]
}

interface CustomerOption {
  cust_code: string
  cust_name_th: string
  addr1_th_line1?: string
  addr1_th_line2?: string
}

export default function ARM130CPage() {
  const router = useRouter()
  const [invoices, setInvoices] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [docTypeFilter, setDocTypeFilter] = useState("ALL")
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // Detail Modal State (F5 / Double click)
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceDetailResponse | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailTab, setDetailTab] = useState("voucher")

  // Create Invoice Wizard Modal State (F6)
  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1)
  const [submittingInvoice, setSubmittingInvoice] = useState(false)

  // Wizard Step 1: Header Fields
  const [formDocType, setFormDocType] = useState<"175" | "115">("175")
  const [formCustomerCode, setFormCustomerCode] = useState("")
  const [formCustomerName, setFormCustomerName] = useState("")
  const [formCustomerAddress, setFormCustomerAddress] = useState("")
  const [formInvoiceDate, setFormInvoiceDate] = useState(() => {
    const now = new Date()
    const dd = String(now.getDate()).padStart(2, "0")
    const mm = String(now.getMonth() + 1).padStart(2, "0")
    const yy = String(now.getFullYear()).slice(-2)
    return `${dd}/${mm}/${yy}`
  })
  const [formCreditDays, setFormCreditDays] = useState(30)
  const [formDepartment, setFormDepartment] = useState("62")
  const [formDeliveryMethod, setFormDeliveryMethod] = useState("L")
  const [formRemarks, setFormRemarks] = useState("")

  // Customer Lookup Modal (F4 in Step 1)
  const [customerLookupOpen, setCustomerLookupOpen] = useState(false)
  const [customerSearch, setCustomerSearch] = useState("")
  const [customerList, setCustomerList] = useState<CustomerOption[]>([])
  const [loadingCustomers, setLoadingCustomers] = useState(false)

  // Wizard Step 2: Pending Sales Orders (OM1SFL)
  const [pendingOrders, setPendingOrders] = useState<PendingSalesOrder[]>([])
  const [loadingPendingOrders, setLoadingPendingOrders] = useState(false)
  const [selectedOrderItems, setSelectedOrderItems] = useState<{
    [key: string]: {
      order_no: number
      seq_no: number
      product_code: string
      product_name: string
      shipped_qty: number
      max_qty: number
      unit_price: number
      warehouse: string
    }
  }>({})

  // Fetch Invoices List
  const fetchInvoices = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/general-sales/invoices", window.location.origin)
      url.searchParams.set("limit", "500")
      if (searchQuery.trim()) {
        url.searchParams.set("search", searchQuery.trim())
      }
      if (docTypeFilter !== "ALL") {
        url.searchParams.set("doc_type", docTypeFilter)
      }

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch invoices")
      const data = await res.json()
      setInvoices(data.items || [])
    } catch (err) {
      console.error(err)
      setInvoices([])
    } finally {
      setLoading(false)
    }
  }, [searchQuery, docTypeFilter])

  useEffect(() => {
    fetchInvoices()
  }, [fetchInvoices])

  useEffect(() => {
    setPage(1)
    setSelectedRowIndex(null)
  }, [searchQuery, docTypeFilter])

  // Fetch Customers for Lookup
  const fetchCustomers = useCallback(async () => {
    setLoadingCustomers(true)
    try {
      const url = new URL("/api/v1/customers", window.location.origin)
      url.searchParams.set("limit", "100")
      if (customerSearch.trim()) {
        url.searchParams.set("search", customerSearch.trim())
      }
      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch customers")
      const data = await res.json()
      setCustomerList(data.items || [])
    } catch (err) {
      console.error(err)
      setCustomerList([])
    } finally {
      setLoadingCustomers(false)
    }
  }, [customerSearch])

  useEffect(() => {
    if (customerLookupOpen) {
      fetchCustomers()
    }
  }, [customerLookupOpen, fetchCustomers])

  // Fetch Pending Sales Orders for Billing (Step 2)
  const fetchPendingOrders = useCallback(async (custCode: string) => {
    setLoadingPendingOrders(true)
    try {
      const url = new URL("/api/v1/general-sales/orders/pending-delivery", window.location.origin)
      url.searchParams.set("limit", "100")
      if (custCode) {
        url.searchParams.set("customer_code", custCode)
      }
      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to load pending orders")
      const data = await res.json()
      setPendingOrders(data || [])
    } catch (err) {
      console.error(err)
      setPendingOrders([])
    } finally {
      setLoadingPendingOrders(false)
    }
  }, [])

  // Open Detail Modal
  const handleOpenDetail = async (docNo: string) => {
    setDetailLoading(true)
    setDetailModalOpen(true)
    setDetailTab("voucher")
    try {
      const res = await fetch(`/api/v1/general-sales/invoices/${encodeURIComponent(docNo)}`)
      if (!res.ok) throw new Error("Failed to load invoice details")
      const data = await res.json()
      setSelectedInvoice(data)
    } catch (err: any) {
      console.error(err)
      alert(`ไม่สามารถดึงข้อมูลเอกสารได้: ${err.message}`)
      setDetailModalOpen(false)
    } finally {
      setDetailLoading(false)
    }
  }

  // Edit Mode State (SCRN03 / SCRN04 - AS/400 F5 Correct Sales Invoice)
  const [editCustomerCode, setEditCustomerCode] = useState("")
  const [editCustomerName, setEditCustomerName] = useState("")
  const [editCustomerAddress, setEditCustomerAddress] = useState("")
  const [editInvoiceDate, setEditInvoiceDate] = useState("03/10/26")
  const [editCreditDays, setEditCreditDays] = useState(30)
  const [editDepartment, setEditDepartment] = useState("62")
  const [editStatus, setEditStatus] = useState("A")
  const [editItems, setEditItems] = useState<any[]>([])
  const [savingEdit, setSavingEdit] = useState(false)

  // Open Edit Mode (F5 / Double click)
  const handleOpenEdit = async (docNo: string) => {
    setDetailLoading(true)
    setDetailModalOpen(true)
    setDetailTab("edit")
    try {
      const res = await fetch(`/api/v1/general-sales/invoices/${encodeURIComponent(docNo)}`)
      if (!res.ok) throw new Error("Failed to load invoice details")
      const data = await res.json()
      setSelectedInvoice(data)
      setEditCustomerCode(data.header?.CNOAM1 || "")
      setEditCustomerName(data.header?.customer_name || "")
      setEditCustomerAddress(`${data.header?.customer_address1 || ""} ${data.header?.customer_address2 || ""}`.trim())
      setEditInvoiceDate(data.header?.doc_date_formatted || "03/10/26")
      setEditCreditDays(data.header?.CRTAM1 || 30)
      setEditDepartment(data.header?.DEPAM1 || "62")
      setEditStatus(data.header?.STSAM1 || "A")
      setEditItems(data.items || [])
    } catch (err: any) {
      console.error(err)
      alert(`ไม่สามารถดึงข้อมูลเอกสารได้: ${err.message}`)
      setDetailModalOpen(false)
    } finally {
      setDetailLoading(false)
    }
  }

  // Save Edit Invoice (PUT /invoices/{doc_no})
  const handleSaveEditInvoice = async () => {
    if (!selectedInvoice?.header?.DNOAM1) return
    const docNo = selectedInvoice.header.DNOAM1
    setSavingEdit(true)
    try {
      const payload = {
        customer_code: editCustomerCode,
        invoice_date: editInvoiceDate,
        credit_days: editCreditDays,
        department_code: editDepartment,
        status: editStatus,
        items: editItems.map((it, idx) => ({
          seq_no: idx + 1,
          product_code: it.product_code,
          shipped_qty: Number(it.shipped_qty),
          unit_price: Number(it.unit_price),
          warehouse: it.warehouse || "MKS",
        })),
      }
      const res = await fetch(`/api/v1/general-sales/invoices/${encodeURIComponent(docNo)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const errJson = await res.json()
        throw new Error(errJson.detail || "บันทึกการแก้ไขไม่สำเร็จ")
      }
      alert(`แก้ไขเอกสารเลขที่ ${docNo} สำเร็จเรียบร้อย`)
      fetchInvoices()
      await handleOpenDetail(docNo)
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setSavingEdit(false)
    }
  }

  // Edit Line Item Change
  const handleEditItemChange = (index: number, field: string, value: any) => {
    setEditItems((prev) => {
      const next = [...prev]
      const row = { ...next[index], [field]: value }
      if (field === "shipped_qty" || field === "unit_price") {
        const qty = field === "shipped_qty" ? Number(value) || 0 : row.shipped_qty
        const upr = field === "unit_price" ? Number(value) || 0 : row.unit_price
        row.total_amount = qty * upr
      }
      next[index] = row
      return next
    })
  }

  // Reprint / Print Voucher using printElement (AGENTS.md Section 23)
  const handlePrintVoucher = () => {
    const docNo = selectedInvoice?.header?.DNOAM1 || "ARM130P"
    const docName = selectedInvoice?.header?.doc_name || "ใบส่งสินค้า/ใบกำกับภาษี"
    printElement("printable-area", `${docName}_เลขที่_${docNo}`)
  }

  // Open Create Wizard (F6)
  const handleOpenCreateWizard = () => {
    setWizardStep(1)
    setFormDocType("175")
    setFormCustomerCode("")
    setFormCustomerName("")
    setFormCustomerAddress("")
    setFormCreditDays(30)
    setFormDepartment("62")
    setFormDeliveryMethod("L")
    setFormRemarks("")
    setSelectedOrderItems({})
    setCreateModalOpen(true)
  }

  // Select Customer from Lookup
  const handleSelectCustomer = (c: CustomerOption) => {
    setFormCustomerCode(c.cust_code)
    setFormCustomerName(c.cust_name_th)
    const addr = [c.addr1_th_line1, c.addr1_th_line2].filter(Boolean).join(" ")
    setFormCustomerAddress(addr)
    setCustomerLookupOpen(false)
  }

  // Toggle selection of pending order item
  const handleToggleOrderItem = (item: PendingSalesOrderItem) => {
    const key = `${item.order_no}-${item.seq_no}`
    setSelectedOrderItems((prev) => {
      const next = { ...prev }
      if (next[key]) {
        delete next[key]
      } else {
        next[key] = {
          order_no: item.order_no,
          seq_no: item.seq_no,
          product_code: item.product_code,
          product_name: item.product_name,
          shipped_qty: item.balance_qty,
          max_qty: item.balance_qty,
          unit_price: item.unit_price,
          warehouse: item.warehouse || "MKS",
        }
      }
      return next
    })
  }

  // Update shipped quantity for selected item
  const handleUpdateShippedQty = (key: string, qty: number) => {
    setSelectedOrderItems((prev) => {
      if (!prev[key]) return prev
      const clamped = Math.max(1, Math.min(qty, prev[key].max_qty))
      return {
        ...prev,
        [key]: {
          ...prev[key],
          shipped_qty: clamped,
        },
      }
    })
  }

  // Calculations for Wizard Step 3
  const wizardCalculations = useMemo(() => {
    const items = Object.values(selectedOrderItems)
    const subtotal = items.reduce((sum, it) => sum + it.shipped_qty * it.unit_price, 0)
    const vat = formDocType === "175" ? subtotal * 0.07 : 0
    const net = formDocType === "175" ? subtotal + vat : subtotal
    return { items, subtotal, vat, net }
  }, [selectedOrderItems, formDocType])

  // Submit Create Invoice
  const handleSubmitInvoice = async () => {
    const items = Object.values(selectedOrderItems)
    if (items.length === 0) {
      alert("กรุณาเลือกรายการสินค้าที่ต้องการเปิดใบส่งสินค้า/ใบกำกับภาษีอย่างน้อย 1 รายการ")
      return
    }

    setSubmittingInvoice(true)
    try {
      const payload = {
        doc_type: formDocType,
        customer_code: formCustomerCode,
        invoice_date: formInvoiceDate,
        credit_days: formCreditDays,
        department_code: formDepartment,
        delivery_method: formDeliveryMethod,
        order_no: items[0]?.order_no || null,
        items: items.map((it) => ({
          order_no: it.order_no,
          seq_no: it.seq_no,
          product_code: it.product_code,
          warehouse: it.warehouse,
          shipped_qty: it.shipped_qty,
          unit_price: it.unit_price,
        })),
        remarks: formRemarks.trim() || null,
        user_id: "Admin",
      }

      const res = await fetch("/api/v1/general-sales/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const errData = await res.json()
        throw new Error(errData.detail || "Failed to create invoice")
      }

      const resData = await res.json()
      setCreateModalOpen(false)
      fetchInvoices()

      // Automatically open detail & voucher preview
      if (resData.doc_no) {
        handleOpenDetail(resData.doc_no)
      }

      alert(
        `บันทึกเปิด${formDocType === "115" ? "ใบส่งสินค้า" : "ใบกำกับภาษี/ส่งของ"} เลขที่ ${resData.doc_no} เรียบร้อยแล้ว`
      )
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setSubmittingInvoice(false)
    }
  }

  // Sorting
  const sortedInvoices = useMemo(() => {
    return [...invoices].sort((a, b) =>
      as400SortCompare(String(a.doc_no), String(b.doc_no))
    )
  }, [invoices])

  // Pagination
  const totalPages = Math.max(1, Math.ceil(sortedInvoices.length / PAGE_SIZE))
  const paginatedInvoices = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sortedInvoices.slice(start, start + PAGE_SIZE)
  }, [sortedInvoices, page])

  // Summary counts
  const summaryCounts = useMemo(() => {
    let count115 = 0
    let count175 = 0
    let totalAmt = 0
    let totalBal = 0

    invoices.forEach((inv) => {
      totalAmt += inv.total_amount || 0
      totalBal += inv.balance_amount || 0
      if (inv.doc_code === "115") count115++
      else if (inv.doc_code === "175") count175++
    })

    return { count115, count175, totalAmt, totalBal }
  }, [invoices])

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (customerLookupOpen) {
          setCustomerLookupOpen(false)
        } else if (createModalOpen) {
          setCreateModalOpen(false)
        } else if (detailModalOpen) {
          setDetailModalOpen(false)
        } else {
          router.push("/general-sales")
        }
      } else if (e.key === "F6") {
        e.preventDefault()
        if (!createModalOpen && !detailModalOpen) {
          handleOpenCreateWizard()
        }
      } else if (e.key === "F2") {
        e.preventDefault()
        if (detailModalOpen) {
          handlePrintVoucher()
        } else if (selectedRowIndex !== null && paginatedInvoices[selectedRowIndex]) {
          handleOpenDetail(paginatedInvoices[selectedRowIndex].doc_no)
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedRowIndex !== null && paginatedInvoices[selectedRowIndex]) {
          handleOpenEdit(paginatedInvoices[selectedRowIndex].doc_no)
        } else if (paginatedInvoices.length > 0) {
          handleOpenEdit(paginatedInvoices[0].doc_no)
        }
      } else if (e.key === "F10") {
        e.preventDefault()
        if (detailModalOpen && detailTab === "edit") {
          handleSaveEditInvoice()
        } else {
          fetchInvoices()
        }
      } else if (e.key === "ArrowDown") {
        if (!detailModalOpen && !createModalOpen && !customerLookupOpen) {
          e.preventDefault()
          setSelectedRowIndex((prev) => {
            if (prev === null) return 0
            return Math.min(prev + 1, paginatedInvoices.length - 1)
          })
        }
      } else if (e.key === "ArrowUp") {
        if (!detailModalOpen && !createModalOpen && !customerLookupOpen) {
          e.preventDefault()
          setSelectedRowIndex((prev) => {
            if (prev === null) return 0
            return Math.max(prev - 1, 0)
          })
        }
      } else if (e.key === "Enter") {
        if (!detailModalOpen && !createModalOpen && !customerLookupOpen) {
          if (selectedRowIndex !== null && paginatedInvoices[selectedRowIndex]) {
            e.preventDefault()
            handleOpenEdit(paginatedInvoices[selectedRowIndex].doc_no)
          }
        }
      } else if (e.key === "Escape") {
        if (customerLookupOpen) setCustomerLookupOpen(false)
        else if (createModalOpen) setCreateModalOpen(false)
        else if (detailModalOpen) setDetailModalOpen(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    router,
    detailModalOpen,
    createModalOpen,
    customerLookupOpen,
    selectedInvoice,
    selectedRowIndex,
    paginatedInvoices,
    fetchInvoices,
  ])

  // Export to Excel
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "ARM130C",
      reportTitle: "เปิดใบส่งสินค้า/ใบกำกับภาษี อ้างถึงใบคำสั่งซื้อจากลูกค้า (Invoices & Deliveries)",
      params: { "บริษัท": "99 — บ.ระยองอีซูซุเซลส์ จก.", "สาขา": "00 — สนญ.", "ประเภทเอกสาร": docTypeFilter },
      headers: [
        "ลำดับ",
        "เลขที่เอกสาร",
        "วันที่เอกสาร",
        "กำหนดชำระ",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "ประเภทเอกสาร",
        "ยอดเงินรวม",
        "ยอดคงค้าง",
        "สถานะ",
      ],
      rows: sortedInvoices.map((inv, idx) => [
        idx + 1,
        inv.doc_no,
        inv.doc_date_formatted || "-",
        inv.due_date_formatted || "-",
        inv.customer_code,
        inv.customer_name || "-",
        inv.doc_name || inv.doc_code,
        inv.total_amount || 0,
        inv.balance_amount || 0,
        inv.status === "C" ? "ยกเลิก" : "ปกติ",
      ]),
      summary: {
        "จำนวนเอกสารทั้งหมด": `${invoices.length} รายการ`,
        "ใบส่งสินค้า (115)": `${summaryCounts.count115} รายการ`,
        "ใบกำกับภาษี (175)": `${summaryCounts.count175} รายการ`,
        "ยอดเงินรวมทั้งสิ้น": summaryCounts.totalAmt,
        "ยอดคงค้างรวม": summaryCounts.totalBal,
      },
    })
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-background text-foreground">
      {/* Top Header Banner (AS/400 Standard) */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/60 bg-muted/20 shrink-0">
        <div className="flex items-center gap-2">
          <Badge className="font-mono text-xs bg-slate-900 text-white hover:bg-slate-800 shadow-sm">
            ARM130C
          </Badge>
          <span className="font-bold text-sm text-slate-800 dark:text-slate-200">
            เปิดใบส่งสินค้า/ใบกำกับภาษี อ้างถึงใบคำสั่งซื้อจากลูกค้า (Invoices & Deliveries By Order)
          </span>
          <span className="text-xs text-muted-foreground hidden md:inline">
            [AS/400: BIKAM1 / BIKOM2 / BIKOT1]
          </span>
        </div>

        {/* Company & Branch Standard */}
        <div className="flex items-center gap-3 text-xs">
          <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 text-slate-700 dark:text-slate-300">
            <Building2 className="h-3 w-3 text-slate-500" />
            <span>99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</span>
            <span className="font-mono text-[10px] text-slate-400">ปี 26</span>
          </div>

          <Button
            size="sm"
            className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
            onClick={handleOpenCreateWizard}
            title="สร้างเอกสารใหม่ (F6)"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>เปิดเอกสารใหม่ (F6)</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 text-slate-600 gap-1 border-slate-300"
            onClick={fetchInvoices}
            title="รีเฟรชข้อมูล (F10)"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            <span className="hidden sm:inline">รีเฟรช (F10)</span>
          </Button>
        </div>
      </div>

      {/* Filter Row */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border/40 bg-muted/10 shrink-0 text-xs flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="ค้นหาเลขที่เอกสาร, รหัสลูกค้า, ชื่อลูกค้า..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") fetchInvoices()
            }}
            className="h-7 pl-8 text-xs bg-background"
          />
        </div>

        <select
          value={docTypeFilter}
          onChange={(e) => setDocTypeFilter(e.target.value)}
          className="h-7 px-2.5 border border-border rounded text-xs bg-background outline-none font-medium"
        >
          <option value="ALL">ประเภทเอกสาร: ทั้งหมด ({invoices.length})</option>
          <option value="115">115 — ใบส่งสินค้า (Delivery Slip)</option>
          <option value="175">175 — ใบกำกับภาษี/ส่งของ (Sales Tax Invoice)</option>
          <option value="125">125 — ใบกำกับภาษีศูนย์บริการ</option>
          <option value="RETURN">ใบลดหนี้/รับคืน (Credit Note)</option>
        </select>

        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-3 border-slate-300"
          onClick={fetchInvoices}
        >
          ค้นหา (Enter)
        </Button>

        {(searchQuery || docTypeFilter !== "ALL") && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs px-2 text-muted-foreground"
            onClick={() => {
              setSearchQuery("")
              setDocTypeFilter("ALL")
            }}
          >
            ล้างตัวกรอง
          </Button>
        )}

        <div className="ml-auto text-[11px] text-muted-foreground hidden lg:flex items-center gap-2">
          <span>💡 ดับเบิลคลิกแถวเพื่อดูรายละเอียดและสั่งพิมพ์</span>
          <span>•</span>
          <span>F2: พิมพ์เอกสาร</span>
          <span>•</span>
          <span>F5: ดูรายละเอียด</span>
          <span>•</span>
          <span>F6: เปิดเอกสารใหม่</span>
        </div>
      </div>

      {/* Main Table */}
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
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-36 text-center">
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
                    ไม่พบรายการใบส่งสินค้า/ใบกำกับภาษีที่ตรงกับเงื่อนไข
                  </TableCell>
                </TableRow>
              ) : (
                paginatedInvoices.map((inv, idx) => {
                  const globalIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === globalIdx
                  return (
                    <TableRow
                      key={inv.doc_no}
                      className={cn(
                        "h-8 border-b border-border/40 text-xs transition-colors hover:bg-muted/40 cursor-pointer select-none",
                        isSelected && "bg-blue-50/90 dark:bg-blue-950/40 font-medium ring-1 ring-inset ring-blue-300"
                      )}
                      onClick={() => setSelectedRowIndex(globalIdx)}
                      onDoubleClick={() => handleOpenEdit(inv.doc_no)}
                      title="ดับเบิลคลิกเพื่อแก้ไขข้อมูลเอกสาร (F5)"
                    >
                      <TableCell className="h-8 py-1 px-2.5 text-center text-muted-foreground font-mono text-[11px]">
                        {globalIdx + 1}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                        {inv.doc_no}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center font-mono text-slate-700">
                        {inv.doc_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center font-mono text-slate-600">
                        {inv.due_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono text-slate-600">
                        {inv.customer_code}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 truncate max-w-[220px]" title={inv.customer_name}>
                        {inv.customer_name}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5">
                        <Badge
                          variant="secondary"
                          className={cn(
                            "text-[10px] px-1.5 py-0 font-normal",
                            inv.doc_code === "115"
                              ? "bg-sky-100 text-sky-800 border-sky-300"
                              : inv.doc_code === "175"
                              ? "bg-purple-100 text-purple-800 border-purple-300"
                              : "bg-slate-100 text-slate-800"
                          )}
                        >
                          {inv.doc_name || inv.doc_code}
                        </Badge>
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-semibold text-slate-800">
                        {formatCurrency(inv.total_amount)}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-medium text-amber-700">
                        {formatCurrency(inv.balance_amount)}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center">
                        <Badge
                          variant={inv.status === "C" ? "destructive" : "default"}
                          className="text-[10px] px-1.5 py-0 font-normal"
                        >
                          {inv.status === "C" ? "ยกเลิก" : "ปกติ"}
                        </Badge>
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 text-[10px] px-1.5 border-blue-300 text-blue-700 hover:bg-blue-50 gap-0.5 cursor-pointer"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenEdit(inv.doc_no)
                            }}
                            title="แก้ไขข้อมูลเอกสาร (F5)"
                          >
                            <Edit className="h-3 w-3 text-blue-600" />
                            แก้ไข
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 w-6 p-0 text-slate-600 hover:text-blue-600 cursor-pointer"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenDetail(inv.doc_no)
                            }}
                            title="ดูรายละเอียดเอกสาร"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 text-[10px] px-1.5 text-slate-600 hover:text-slate-900 gap-0.5 cursor-pointer"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenDetail(inv.doc_no)
                            }}
                            title="พิมพ์เอกสาร (F2)"
                          >
                            <Printer className="h-3 w-3 text-slate-500" />
                            พิมพ์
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
      </div>

      {/* Bottom Sticky Footer */}
      <div className="flex items-center justify-between px-3 py-1.5 border-t border-border/80 bg-muted/40 shrink-0 text-xs select-none">
        <div className="flex items-center gap-3 text-muted-foreground flex-wrap">
          <span>
            รวมทั้งหมด: <strong className="text-foreground font-mono">{invoices.length}</strong> ฉบับ
          </span>
          <span>•</span>
          <span className="text-purple-700">
            ใบกำกับภาษี (175): <strong className="font-mono">{summaryCounts.count175}</strong>
          </span>
          <span>•</span>
          <span className="text-sky-700">
            ใบส่งสินค้า (115): <strong className="font-mono">{summaryCounts.count115}</strong>
          </span>
          <span>•</span>
          <span>
            ยอดเงินรวม:{" "}
            <strong className="text-emerald-800 font-mono font-semibold">
              {formatCurrency(summaryCounts.totalAmt)}
            </strong>{" "}
            บาท
          </span>
          <span>•</span>
          <span>
            ยอดคงค้าง:{" "}
            <strong className="text-amber-800 font-mono font-semibold">
              {formatCurrency(summaryCounts.totalBal)}
            </strong>{" "}
            บาท
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-muted-foreground"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="text-[11px] font-mono px-1">
            {page} / {totalPages}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-muted-foreground"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            className="h-7 text-xs px-2.5 gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
            onClick={handleOpenCreateWizard}
          >
            <Plus className="h-3.5 w-3.5" />
            เปิดเอกสาร (F6)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-blue-400 text-blue-800 hover:bg-blue-50"
            onClick={() => {
              if (selectedRowIndex !== null && paginatedInvoices[selectedRowIndex]) {
                handleOpenEdit(paginatedInvoices[selectedRowIndex].doc_no)
              } else if (paginatedInvoices.length > 0) {
                handleOpenEdit(paginatedInvoices[0].doc_no)
              }
            }}
          >
            <Edit className="h-3.5 w-3.5 text-blue-600" />
            แก้ไขเอกสาร (F5)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-slate-300"
            onClick={() => {
              if (selectedRowIndex !== null && paginatedInvoices[selectedRowIndex]) {
                handleOpenDetail(paginatedInvoices[selectedRowIndex].doc_no)
              } else if (paginatedInvoices.length > 0) {
                handleOpenDetail(paginatedInvoices[0].doc_no)
              }
            }}
          >
            <Printer className="h-3.5 w-3.5 text-slate-600" />
            พิมพ์เอกสาร (F2)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50"
            onClick={handleExportExcel}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            ส่งออก Excel (.xlsx)
          </Button>
          <Button
            size="sm"
            variant="default"
            className="h-7 text-xs px-3 gap-1 bg-slate-900 hover:bg-slate-800 text-white"
            onClick={() => router.push("/general-sales")}
          >
            <LogOut className="h-3.5 w-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* Detail & Voucher Preview Modal (ARM130P / ARM115P)                       */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto p-4 bg-background text-foreground shadow-2xl">
          <DialogHeader className="border-b pb-2 flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-purple-600" />
              <DialogTitle className="text-sm font-bold">
                {selectedInvoice?.header?.doc_name || "ใบส่งสินค้า/ใบกำกับภาษี"} เลขที่:{" "}
                <span className="font-mono text-blue-700">
                  {selectedInvoice?.header?.DNOAM1 || "กำลังโหลด..."}
                </span>
              </DialogTitle>
              <Badge
                variant="outline"
                className="text-[10px] ml-2 font-mono"
              >
                รหัส: {selectedInvoice?.header?.DCDAM1}
              </Badge>
            </div>

            <div className="flex items-center gap-2 mr-6">
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1 border-slate-300"
                onClick={handlePrintVoucher}
              >
                <Printer className="h-3.5 w-3.5 text-slate-600" />
                พิมพ์เอกสาร (F2)
              </Button>
            </div>
          </DialogHeader>

          {detailLoading ? (
            <div className="text-center py-12 text-xs text-muted-foreground">
              <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2" />
              กำลังโหลดข้อมูลเอกสาร...
            </div>
          ) : selectedInvoice ? (
            <Tabs value={detailTab} onValueChange={setDetailTab} className="w-full mt-2">
              <TabsList className="grid grid-cols-4 h-8 bg-muted/60 p-0.5">
                <TabsTrigger value="edit" className="text-xs h-7 gap-1">
                  <Edit className="h-3.5 w-3.5 text-blue-600" />
                  แก้ไขเอกสาร (F5)
                </TabsTrigger>
                <TabsTrigger value="voucher" className="text-xs h-7 gap-1">
                  <Printer className="h-3.5 w-3.5" />
                  แบบพิมพ์ ({selectedInvoice.header.DCDAM1 === "115" ? "ARM115P" : "ARM130P"})
                </TabsTrigger>
                <TabsTrigger value="header" className="text-xs h-7 gap-1">
                  <Building2 className="h-3.5 w-3.5" />
                  1. ข้อมูลหัวเอกสาร (SCRN03)
                </TabsTrigger>
                <TabsTrigger value="items" className="text-xs h-7 gap-1">
                  <Truck className="h-3.5 w-3.5" />
                  2. รายการสินค้าที่ส่งมอบ ({selectedInvoice.items?.length || 0})
                </TabsTrigger>
              </TabsList>

              {/* ───────────────────────────────────────────────────────────── */}
              {/* TAB 0: EDIT MODE (SCRN03 & SCRN04 - F5 Correct Invoice)      */}
              {/* ───────────────────────────────────────────────────────────── */}
              <TabsContent value="edit" className="pt-3 space-y-4">
                <div className="p-4 bg-slate-50 dark:bg-slate-800/40 rounded border space-y-3">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500 block mb-0.5">เลขที่เอกสาร (Locked)</span>
                      <Input
                        value={selectedInvoice?.header?.DNOAM1 || ""}
                        disabled
                        className="font-mono font-bold text-red-700 bg-slate-100 h-8"
                      />
                    </div>
                    <div>
                      <span className="text-slate-500 block mb-0.5">ประเภทเอกสาร</span>
                      <Input
                        value={`${selectedInvoice?.header?.DCDAM1 || "175"}: ${selectedInvoice?.header?.doc_name || ""}`}
                        disabled
                        className="font-bold text-red-700 bg-slate-100 h-8 text-[11px]"
                      />
                    </div>
                    <div>
                      <span className="text-slate-700 font-bold block mb-0.5">วันที่เอกสาร</span>
                      <AS400DatePicker value={editInvoiceDate} onChange={setEditInvoiceDate} />
                    </div>
                    <div>
                      <span className="text-slate-700 font-bold block mb-0.5">สถานะ</span>
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          variant={editStatus === "A" ? "default" : "outline"}
                          size="sm"
                          onClick={() => setEditStatus("A")}
                          className={cn("flex-1 text-xs h-8", editStatus === "A" && "bg-emerald-600 text-white")}
                        >
                          ปกติ
                        </Button>
                        <Button
                          type="button"
                          variant={editStatus === "C" ? "default" : "outline"}
                          size="sm"
                          onClick={() => setEditStatus("C")}
                          className={cn("flex-1 text-xs h-8", editStatus === "C" && "bg-rose-600 text-white")}
                        >
                          ยกเลิก
                        </Button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-200 text-xs">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">รหัสลูกค้า</label>
                      <Input
                        value={editCustomerCode}
                        onChange={(e) => setEditCustomerCode(e.target.value)}
                        className="font-mono h-8 bg-white"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">ชื่อลูกค้า</label>
                      <Input
                        value={editCustomerName}
                        onChange={(e) => setEditCustomerName(e.target.value)}
                        className="h-8 bg-white"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">เครดิต (วัน) / แผนก</label>
                      <div className="flex gap-2">
                        <Input
                          type="number"
                          value={editCreditDays}
                          onChange={(e) => setEditCreditDays(Number(e.target.value) || 0)}
                          className="font-mono h-8 bg-white w-20 text-center"
                        />
                        <Input
                          value={editDepartment}
                          onChange={(e) => setEditDepartment(e.target.value)}
                          maxLength={2}
                          className="font-mono h-8 bg-white w-16 text-center"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Editable Items */}
                <div className="border rounded overflow-hidden">
                  <Table>
                    <TableHeader className="bg-slate-100 text-[11px]">
                      <TableRow className="h-7">
                        <TableHead className="w-10 text-center">#</TableHead>
                        <TableHead className="w-32">รหัสสินค้า</TableHead>
                        <TableHead>รายละเอียดสินค้า</TableHead>
                        <TableHead className="w-20 text-center">คลัง</TableHead>
                        <TableHead className="w-24 text-right">จำนวนส่งมอบ</TableHead>
                        <TableHead className="w-28 text-right">ราคา/หน่วย</TableHead>
                        <TableHead className="w-28 text-right">จำนวนเงิน</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {editItems.map((item, idx) => (
                        <TableRow key={idx} className="h-8 text-xs">
                          <TableCell className="text-center font-mono">{idx + 1}</TableCell>
                          <TableCell className="font-mono font-medium text-blue-700">{item.product_code}</TableCell>
                          <TableCell className="font-medium">{item.product_name}</TableCell>
                          <TableCell>
                            <Input
                              value={item.warehouse || "MKS"}
                              onChange={(e) => handleEditItemChange(idx, "warehouse", e.target.value)}
                              className="font-mono text-xs h-7 text-center uppercase"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              value={item.shipped_qty}
                              onChange={(e) => handleEditItemChange(idx, "shipped_qty", e.target.value)}
                              onFocus={(e) => e.target.select()}
                              min={1}
                              className="font-mono text-xs h-7 text-right"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              step="0.01"
                              value={item.unit_price}
                              onChange={(e) => handleEditItemChange(idx, "unit_price", e.target.value)}
                              onFocus={(e) => e.target.select()}
                              className="font-mono text-xs h-7 text-right"
                            />
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold">
                            {formatCurrency(item.total_amount)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <div className="flex justify-between items-center p-3 bg-blue-50/60 rounded border border-blue-200">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDetailTab("voucher")}
                    className="text-xs h-8 border-blue-300 text-blue-700"
                  >
                    <Printer className="w-3.5 h-3.5 mr-1" />
                    ดูแบบพิมพ์เอกสาร
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    disabled={savingEdit}
                    onClick={handleSaveEditInvoice}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-8 px-4 font-semibold flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingEdit ? "กำลังบันทึก..." : "บันทึกการแก้ไข (F10)"}</span>
                  </Button>
                </div>
              </TabsContent>

              {/* ───────────────────────────────────────────────────────────── */}
              {/* TAB 1: Voucher Preview (A4 Printable Area - Section 23)       */}
              {/* ───────────────────────────────────────────────────────────── */}
              <TabsContent value="voucher" className="pt-3">
                <div
                  id="printable-area"
                  className="p-6 bg-white text-slate-900 border border-slate-300 rounded shadow-sm text-xs font-sans"
                >
                  {/* Company Header */}
                  <div className="text-center border-b border-slate-400 pb-3 mb-3">
                    <div className="text-base font-bold tracking-wide">
                      บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)
                    </div>
                    <div className="text-[11px] text-slate-600">RAYONG ISUZU SALES CO., LTD.</div>
                    <div className="text-sm font-bold mt-2 text-slate-800 underline decoration-slate-400">
                      {selectedInvoice.header.DCDAM1 === "115"
                        ? "ใบส่งสินค้า / DELIVERY ORDER"
                        : "ใบกำกับภาษี / ใบส่งของ (TAX INVOICE / DELIVERY NOTE)"}
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                      แบบฟอร์ม: {selectedInvoice.header.DCDAM1 === "115" ? "ARM115P" : "ARM130P"}
                    </div>
                  </div>

                  {/* Header Meta Box */}
                  <div className="grid grid-cols-2 gap-4 border border-slate-300 p-3 rounded mb-3 bg-slate-50/50">
                    <div className="space-y-1">
                      <div className="flex">
                        <span className="w-28 text-slate-600">เลขที่เอกสาร:</span>
                        <strong className="font-mono text-blue-800 text-sm">
                          {selectedInvoice.header.DNOAM1}
                        </strong>
                      </div>
                      <div className="flex">
                        <span className="w-28 text-slate-600">วันที่เอกสาร:</span>
                        <span className="font-mono">{selectedInvoice.header.doc_date_formatted || "-"}</span>
                      </div>
                      <div className="flex">
                        <span className="w-28 text-slate-600">รหัสลูกค้า:</span>
                        <span className="font-mono font-bold text-red-700">{selectedInvoice.header.CNOAM1}</span>
                      </div>
                      <div className="flex">
                        <span className="w-28 text-slate-600">ชื่อลูกค้า:</span>
                        <span className="font-semibold text-slate-900">{selectedInvoice.header.customer_name}</span>
                      </div>
                      {selectedInvoice.header.customer_address1 && (
                        <div className="flex">
                          <span className="w-28 text-slate-600">ที่อยู่:</span>
                          <span className="text-slate-700 flex-1">
                            {selectedInvoice.header.customer_address1} {selectedInvoice.header.customer_address2}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex">
                        <span className="w-28 text-slate-600">บริษัท / สาขา:</span>
                        <span>99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สนญ.)</span>
                      </div>
                      <div className="flex">
                        <span className="w-28 text-slate-600">แผนกงาน:</span>
                        <span>{selectedInvoice.header.DEPAM1 || "62 — ฝ่ายขายทั่วไป"}</span>
                      </div>
                      <div className="flex">
                        <span className="w-28 text-slate-600">เงื่อนไขชำระเงิน:</span>
                        <span>เครดิต {selectedInvoice.header.CRTAM1 || 30} วัน</span>
                      </div>
                      <div className="flex">
                        <span className="w-28 text-slate-600">กำหนดชำระ:</span>
                        <span className="font-mono text-amber-800">
                          {selectedInvoice.header.due_date_formatted || "-"}
                        </span>
                      </div>
                      {selectedInvoice.header.ORDAM1 && (
                        <div className="flex">
                          <span className="w-28 text-slate-600">อ้างอิงคำสั่งซื้อ:</span>
                          <span className="font-mono font-bold text-blue-700">
                            {selectedInvoice.header.ORDAM1}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Items Table */}
                  <div className="border border-slate-300 rounded overflow-hidden mb-3">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-100 border-b border-slate-300">
                        <tr className="h-7 text-[11px] text-slate-700">
                          <th className="py-1 px-2 text-center w-10">ลำดับ</th>
                          <th className="py-1 px-2 font-mono w-28">รหัสสินค้า</th>
                          <th className="py-1 px-2">รายการสินค้า</th>
                          <th className="py-1 px-2 text-center w-14 font-mono">คลัง</th>
                          <th className="py-1 px-2 text-right w-20">จำนวนส่งมอบ</th>
                          <th className="py-1 px-2 text-right w-24">ราคา/หน่วย</th>
                          <th className="py-1 px-2 text-right w-28">จำนวนเงิน</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedInvoice.items?.map((it, i) => (
                          <tr key={i} className="h-7">
                            <td className="py-1 px-2 text-center font-mono text-[11px]">{it.seq_no}</td>
                            <td className="py-1 px-2 font-mono font-medium text-slate-800">{it.product_code}</td>
                            <td className="py-1 px-2">{it.product_name}</td>
                            <td className="py-1 px-2 text-center font-mono">{it.warehouse || "MKS"}</td>
                            <td className="py-1 px-2 text-right font-mono font-medium">{it.shipped_qty}</td>
                            <td className="py-1 px-2 text-right font-mono">{formatCurrency(it.unit_price)}</td>
                            <td className="py-1 px-2 text-right font-mono font-semibold">
                              {formatCurrency(it.total_amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Totals & Tax Box */}
                  <div className="grid grid-cols-2 gap-4 border border-slate-300 p-3 rounded mb-4 bg-slate-50/50 summary-container">
                    <div className="flex flex-col justify-center">
                      <span className="text-slate-500 text-[11px] mb-1">จำนวนเงินตัวอักษร:</span>
                      <strong className="text-slate-800 text-xs">
                        ( {thaiBahtText(selectedInvoice.net_total || selectedInvoice.header.total_amount)} )
                      </strong>
                    </div>
                    <div className="space-y-1 text-right text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span>ราคาสินค้ารวม (Subtotal):</span>
                        <span className="font-mono">{formatCurrency(selectedInvoice.subtotal)} บาท</span>
                      </div>
                      {selectedInvoice.header.DCDAM1 === "175" && (
                        <div className="flex justify-between text-slate-600">
                          <span>ภาษีมูลค่าเพิ่ม 7% (V.A.T.):</span>
                          <span className="font-mono">{formatCurrency(selectedInvoice.vat_amount)} บาท</span>
                        </div>
                      )}
                      <div className="flex justify-between pt-1 border-t border-slate-300">
                        <strong className="text-slate-800">ยอดเงินรวมทั้งสิ้น:</strong>
                        <strong className="font-mono text-base text-emerald-800">
                          {formatCurrency(selectedInvoice.net_total || selectedInvoice.header.total_amount)} บาท
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* 4 Signature Blocks (Rule 15) */}
                  <div className="grid grid-cols-4 gap-2 pt-6 border-t border-slate-300 text-center text-[11px] signature-container">
                    <div className="space-y-8">
                      <div>ผู้จัดทำ (Prepared By)</div>
                      <div className="border-b border-dotted border-slate-400 mx-4"></div>
                      <div className="text-[10px] text-slate-500">วันที่ ...../...../.....</div>
                    </div>
                    <div className="space-y-8">
                      <div>ผู้ส่งของ (Delivered By)</div>
                      <div className="border-b border-dotted border-slate-400 mx-4"></div>
                      <div className="text-[10px] text-slate-500">วันที่ ...../...../.....</div>
                    </div>
                    <div className="space-y-8">
                      <div>ผู้อนุมัติ (Approved By)</div>
                      <div className="border-b border-dotted border-slate-400 mx-4"></div>
                      <div className="text-[10px] text-slate-500">วันที่ ...../...../.....</div>
                    </div>
                    <div className="space-y-8">
                      <div>ผู้รับสินค้า / ลูกค้า (Received By)</div>
                      <div className="border-b border-dotted border-slate-400 mx-4"></div>
                      <div className="text-[10px] text-slate-500">วันที่ ...../...../.....</div>
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* ───────────────────────────────────────────────────────────── */}
              {/* TAB 2: Header Info (SCRN03)                                  */}
              {/* ───────────────────────────────────────────────────────────── */}
              <TabsContent value="header" className="pt-3 space-y-3">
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
                    <div className="font-mono font-bold text-red-700 text-sm">
                      {selectedInvoice.header.DNOAM1}
                    </div>
                  </div>
                  <div>
                    <label className="text-muted-foreground block mb-0.5">ประเภทเอกสาร</label>
                    <div>{selectedInvoice.header.doc_name || selectedInvoice.header.DCDAM1}</div>
                  </div>
                  <div>
                    <label className="text-muted-foreground block mb-0.5">วันที่เอกสาร</label>
                    <div className="font-mono">{selectedInvoice.header.doc_date_formatted || "-"}</div>
                  </div>
                  <div>
                    <label className="text-muted-foreground block mb-0.5">กำหนดชำระ</label>
                    <div className="font-mono text-amber-800">{selectedInvoice.header.due_date_formatted || "-"}</div>
                  </div>
                  <div>
                    <label className="text-muted-foreground block mb-0.5">รหัสลูกค้า</label>
                    <div className="font-mono font-bold text-red-700">{selectedInvoice.header.CNOAM1}</div>
                  </div>
                  <div>
                    <label className="text-muted-foreground block mb-0.5">ชื่อลูกค้า</label>
                    <div className="font-semibold text-slate-900">{selectedInvoice.header.customer_name}</div>
                  </div>
                  <div>
                    <label className="text-muted-foreground block mb-0.5">เงื่อนไขเครดิต</label>
                    <div>{selectedInvoice.header.CRTAM1 || 30} วัน</div>
                  </div>
                  <div>
                    <label className="text-muted-foreground block mb-0.5">แผนกงาน</label>
                    <div>{selectedInvoice.header.DEPAM1 || "62 — ฝ่ายขายทั่วไป"}</div>
                  </div>
                  {selectedInvoice.header.ORDAM1 && (
                    <div>
                      <label className="text-muted-foreground block mb-0.5">คำสั่งซื้อที่อ้างอิง</label>
                      <div className="font-mono font-bold text-blue-700">{selectedInvoice.header.ORDAM1}</div>
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* ───────────────────────────────────────────────────────────── */}
              {/* TAB 3: Items Table                                           */}
              {/* ───────────────────────────────────────────────────────────── */}
              <TabsContent value="items" className="pt-3">
                <div className="border rounded overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/70">
                      <TableRow className="h-7 text-[11px]">
                        <TableHead className="w-10 text-center">ลำดับ</TableHead>
                        <TableHead className="w-28 font-mono">รหัสสินค้า</TableHead>
                        <TableHead>รายการสินค้า</TableHead>
                        <TableHead className="w-16 text-center font-mono">คลัง</TableHead>
                        <TableHead className="w-20 text-right">จำนวนส่งมอบ</TableHead>
                        <TableHead className="w-24 text-right">ราคา/หน่วย</TableHead>
                        <TableHead className="w-28 text-right font-mono">จำนวนเงิน</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedInvoice.items?.map((it, i) => (
                        <TableRow key={i} className="h-7 text-xs">
                          <TableCell className="text-center font-mono text-[11px]">{it.seq_no}</TableCell>
                          <TableCell className="font-mono font-medium text-slate-800">{it.product_code}</TableCell>
                          <TableCell>{it.product_name}</TableCell>
                          <TableCell className="text-center font-mono">{it.warehouse || "MKS"}</TableCell>
                          <TableCell className="text-right font-mono font-medium">{it.shipped_qty}</TableCell>
                          <TableCell className="text-right font-mono">{formatCurrency(it.unit_price)}</TableCell>
                          <TableCell className="text-right font-mono font-semibold">
                            {formatCurrency(it.total_amount)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>
            </Tabs>
          ) : null}

          <DialogFooter className="border-t pt-2 mt-2">
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={() => setDetailModalOpen(false)}
            >
              ปิด (F3 / Esc)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* Create Delivery / Invoice Wizard Modal (F6)                              */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      <Dialog open={createModalOpen} onOpenChange={setCreateModalOpen}>
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto p-4 bg-background text-foreground shadow-2xl">
          <DialogHeader className="border-b pb-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4 text-emerald-600" />
                <DialogTitle className="text-sm font-bold">
                  เปิดใบส่งสินค้า / ใบกำกับภาษี อ้างถึงใบคำสั่งซื้อ (ARM130C)
                </DialogTitle>
              </div>
              <div className="flex items-center gap-1 text-xs">
                <span className={cn("px-2 py-0.5 rounded font-medium", wizardStep === 1 ? "bg-emerald-600 text-white" : "bg-muted text-muted-foreground")}>
                  1. หัวเอกสาร
                </span>
                <ArrowRight className="h-3 w-3 text-muted-foreground" />
                <span className={cn("px-2 py-0.5 rounded font-medium", wizardStep === 2 ? "bg-emerald-600 text-white" : "bg-muted text-muted-foreground")}>
                  2. เลือกคำสั่งซื้อ (OM1SFL)
                </span>
                <ArrowRight className="h-3 w-3 text-muted-foreground" />
                <span className={cn("px-2 py-0.5 rounded font-medium", wizardStep === 3 ? "bg-emerald-600 text-white" : "bg-muted text-muted-foreground")}>
                  3. สรุปและบันทึก
                </span>
              </div>
            </div>
          </DialogHeader>

          {/* STEP 1: Document Header */}
          {wizardStep === 1 && (
            <div className="space-y-4 py-2 text-xs">
              <div className="grid grid-cols-2 gap-3 border p-3 rounded bg-muted/10">
                <div className="col-span-2">
                  <label className="font-semibold block mb-1">ประเภทเอกสาร:</label>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant={formDocType === "175" ? "default" : "outline"}
                      className={cn(
                        "h-8 text-xs justify-center",
                        formDocType === "175" && "bg-purple-700 hover:bg-purple-800 text-white"
                      )}
                      onClick={() => setFormDocType("175")}
                    >
                      <CreditCard className="h-3.5 w-3.5 mr-1" />
                      175 — ใบกำกับภาษี / ส่งของ (Tax Invoice)
                    </Button>
                    <Button
                      type="button"
                      variant={formDocType === "115" ? "default" : "outline"}
                      className={cn(
                        "h-8 text-xs justify-center",
                        formDocType === "115" && "bg-sky-700 hover:bg-sky-800 text-white"
                      )}
                      onClick={() => setFormDocType("115")}
                    >
                      <Truck className="h-3.5 w-3.5 mr-1" />
                      115 — ใบส่งสินค้า (Delivery Slip)
                    </Button>
                  </div>
                </div>

                <div>
                  <label className="font-semibold block mb-1">บริษัท:</label>
                  <Input value="99 — บ.ระยองอีซูซุเซลส์ จก." disabled className="h-7 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]" />
                </div>

                <div>
                  <label className="font-semibold block mb-1">สาขา:</label>
                  <Input value="00 — สำนักงานใหญ่" disabled className="h-7 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]" />
                </div>

                <div className="col-span-2">
                  <label className="font-semibold block mb-1">ลูกค้ารายนี้ (Customer Code / F4):</label>
                  <div className="flex gap-2">
                    <Input
                      placeholder="เลือกรหัสลูกค้า..."
                      value={formCustomerCode}
                      onChange={(e) => setFormCustomerCode(e.target.value)}
                      className="h-7 text-xs w-36 font-mono font-bold"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs px-2.5 gap-1 border-slate-300"
                      onClick={() => setCustomerLookupOpen(true)}
                    >
                      <Search className="h-3 w-3" />
                      ค้นหาลูกค้า (F4)
                    </Button>
                    <Input
                      placeholder="ชื่อลูกค้า..."
                      value={formCustomerName}
                      disabled
                      className="h-7 text-xs flex-1 font-semibold bg-slate-50 text-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold block mb-1">วันที่เอกสาร (AS/400 DD/MM/YY):</label>
                  <AS400DatePicker value={formInvoiceDate} onChange={setFormInvoiceDate} />
                </div>

                <div>
                  <label className="font-semibold block mb-1">เครดิตเทอม (วัน):</label>
                  <Input
                    type="number"
                    value={formCreditDays}
                    onChange={(e) => setFormCreditDays(Number(e.target.value) || 0)}
                    className="h-7 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">แผนกงาน:</label>
                  <select
                    value={formDepartment}
                    onChange={(e) => setFormDepartment(e.target.value)}
                    className="w-full h-7 px-2 border rounded text-xs bg-background outline-none"
                  >
                    <option value="62">62 — ฝ่ายขายทั่วไป</option>
                    <option value="61">61 — ฝ่ายขายรถยนต์</option>
                    <option value="63">63 — ฝ่ายบริการ</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold block mb-1">วิธีการจัดส่ง:</label>
                  <select
                    value={formDeliveryMethod}
                    onChange={(e) => setFormDeliveryMethod(e.target.value)}
                    className="w-full h-7 px-2 border rounded text-xs bg-background outline-none"
                  >
                    <option value="L">รถยนต์ขนส่ง (Land)</option>
                    <option value="S">ทางเรือ (Sea)</option>
                    <option value="A">ทางอากาศ (Air)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Select Approved Sales Orders (OM1SFL) */}
          {wizardStep === 2 && (
            <div className="space-y-3 py-2 text-xs">
              <div className="flex items-center justify-between pb-1 border-b">
                <span className="font-semibold text-slate-800">
                  เลือกคำสั่งซื้อจากลูกค้าที่อนุมัติแล้วและมียอดค้างส่ง (OM1SFL):
                </span>
                <span className="text-muted-foreground text-[11px]">
                  ลูกค้า: <strong className="text-blue-700">{formCustomerCode}</strong> ({formCustomerName})
                </span>
              </div>

              {loadingPendingOrders ? (
                <div className="text-center py-8 text-xs text-muted-foreground">
                  <RefreshCw className="h-4 w-4 animate-spin inline-block mr-2" />
                  กำลังค้นหาคำสั่งซื้อที่ค้างส่ง...
                </div>
              ) : pendingOrders.length === 0 ? (
                <div className="text-center py-8 text-xs text-muted-foreground border rounded p-4 bg-muted/10">
                  ไม่พบรายการคำสั่งซื้อที่มียอดค้างส่งสำหรับลูกค้ารายนี้
                </div>
              ) : (
                <div className="border rounded overflow-hidden max-h-[350px] overflow-y-auto">
                  <Table>
                    <TableHeader className="bg-muted/70">
                      <TableRow className="h-7 text-[11px]">
                        <TableHead className="w-8 text-center"></TableHead>
                        <TableHead className="w-24 font-mono">เลขที่คำสั่งซื้อ</TableHead>
                        <TableHead className="w-20 text-center font-mono">วันที่</TableHead>
                        <TableHead className="w-28 font-mono">รหัสสินค้า</TableHead>
                        <TableHead>รายการสินค้า</TableHead>
                        <TableHead className="w-20 text-right">ยอดค้างส่ง</TableHead>
                        <TableHead className="w-24 text-right">จำนวนตัดส่ง</TableHead>
                        <TableHead className="w-24 text-right font-mono">ราคา/หน่วย</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pendingOrders.map((ord) =>
                        ord.items.map((it) => {
                          const key = `${it.order_no}-${it.seq_no}`
                          const isChecked = !!selectedOrderItems[key]
                          return (
                            <TableRow
                              key={key}
                              className={cn(
                                "h-8 text-xs border-b cursor-pointer transition-colors",
                                isChecked && "bg-emerald-50/80 dark:bg-emerald-950/30 font-medium"
                              )}
                              onClick={() => handleToggleOrderItem(it)}
                            >
                              <TableCell className="text-center p-1">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => handleToggleOrderItem(it)}
                                  className="h-3.5 w-3.5 rounded text-emerald-600 cursor-pointer"
                                />
                              </TableCell>
                              <TableCell className="font-mono font-bold text-blue-700">
                                {it.order_no}
                              </TableCell>
                              <TableCell className="text-center font-mono text-slate-600">
                                {ord.order_date_formatted || "-"}
                              </TableCell>
                              <TableCell className="font-mono text-slate-800">
                                {it.product_code}
                              </TableCell>
                              <TableCell className="truncate max-w-[150px]">
                                {it.product_name}
                              </TableCell>
                              <TableCell className="text-right font-mono text-amber-700 font-medium">
                                {it.balance_qty}
                              </TableCell>
                              <TableCell className="text-right p-1" onClick={(e) => e.stopPropagation()}>
                                {isChecked ? (
                                  <Input
                                    type="number"
                                    min={1}
                                    max={it.balance_qty}
                                    value={selectedOrderItems[key]?.shipped_qty || it.balance_qty}
                                    onChange={(e) => handleUpdateShippedQty(key, Number(e.target.value) || 1)}
                                    className="h-6 w-16 text-xs text-right font-mono ml-auto"
                                  />
                                ) : (
                                  <span className="text-muted-foreground">-</span>
                                )}
                              </TableCell>
                              <TableCell className="text-right font-mono">
                                {formatCurrency(it.unit_price)}
                              </TableCell>
                            </TableRow>
                          )
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: Review & Summary */}
          {wizardStep === 3 && (
            <div className="space-y-4 py-2 text-xs">
              <div className="border p-3 rounded bg-muted/20 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-muted-foreground">ประเภทเอกสาร:</span>{" "}
                    <strong>{formDocType === "115" ? "115 — ใบส่งสินค้า" : "175 — ใบกำกับภาษี/ส่งของ"}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">วันที่เอกสาร:</span>{" "}
                    <strong className="font-mono">{formInvoiceDate}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">ลูกค้า:</span>{" "}
                    <strong className="text-blue-700">{formCustomerCode}</strong> - {formCustomerName}
                  </div>
                  <div>
                    <span className="text-muted-foreground">เครดิตเทอม:</span>{" "}
                    <strong>{formCreditDays} วัน</strong>
                  </div>
                </div>
              </div>

              {/* Items Summary Table */}
              <div className="border rounded overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 border-b">
                    <tr className="h-7 text-[11px] text-slate-700">
                      <th className="py-1 px-2">รหัสสินค้า</th>
                      <th className="py-1 px-2">รายการสินค้า</th>
                      <th className="py-1 px-2 text-center font-mono">อ้างอิง SO</th>
                      <th className="py-1 px-2 text-right">จำนวนส่ง</th>
                      <th className="py-1 px-2 text-right">ราคา/หน่วย</th>
                      <th className="py-1 px-2 text-right">จำนวนเงิน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {wizardCalculations.items.map((it, i) => (
                      <tr key={i} className="h-7">
                        <td className="py-1 px-2 font-mono font-medium">{it.product_code}</td>
                        <td className="py-1 px-2">{it.product_name}</td>
                        <td className="py-1 px-2 text-center font-mono text-blue-700">{it.order_no}</td>
                        <td className="py-1 px-2 text-right font-mono font-medium">{it.shipped_qty}</td>
                        <td className="py-1 px-2 text-right font-mono">{formatCurrency(it.unit_price)}</td>
                        <td className="py-1 px-2 text-right font-mono font-semibold">
                          {formatCurrency(it.shipped_qty * it.unit_price)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Calculation Summary Box */}
              <div className="grid grid-cols-2 gap-4 border p-3 rounded bg-slate-50">
                <div className="flex flex-col justify-center">
                  <span className="text-slate-500 text-[11px] mb-0.5">จำนวนเงินตัวอักษร:</span>
                  <strong className="text-slate-800 text-xs">
                    ( {thaiBahtText(wizardCalculations.net)} )
                  </strong>
                </div>
                <div className="space-y-1 text-right text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>ราคาสินค้ารวม (Subtotal):</span>
                    <span className="font-mono">{formatCurrency(wizardCalculations.subtotal)} บาท</span>
                  </div>
                  {formDocType === "175" && (
                    <div className="flex justify-between text-slate-600">
                      <span>ภาษีมูลค่าเพิ่ม 7% (V.A.T.):</span>
                      <span className="font-mono">{formatCurrency(wizardCalculations.vat)} บาท</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1 border-t border-slate-300">
                    <strong className="text-slate-800">ยอดเงินรวมทั้งสิ้น:</strong>
                    <strong className="font-mono text-base text-emerald-800">
                      {formatCurrency(wizardCalculations.net)} บาท
                    </strong>
                  </div>
                </div>
              </div>

              <div>
                <label className="font-semibold block mb-1">หมายเหตุเพิ่มเติม:</label>
                <Input
                  placeholder="หมายเหตุเพิ่มเติม..."
                  value={formRemarks}
                  onChange={(e) => setFormRemarks(e.target.value)}
                  className="h-7 text-xs"
                />
              </div>
            </div>
          )}

          <DialogFooter className="border-t pt-2 gap-2">
            {wizardStep > 1 && (
              <Button
                variant="outline"
                size="sm"
                className="text-xs"
                onClick={() => setWizardStep((s) => (s - 1) as 1 | 2 | 3)}
                disabled={submittingInvoice}
              >
                ย้อนกลับ
              </Button>
            )}

            {wizardStep === 1 && (
              <Button
                size="sm"
                className="text-xs bg-slate-900 text-white hover:bg-slate-800"
                onClick={() => {
                  if (!formCustomerCode) {
                    alert("กรุณาเลือกรหัสลูกค้าก่อนดำเนินการต่อ")
                    return
                  }
                  fetchPendingOrders(formCustomerCode)
                  setWizardStep(2)
                }}
              >
                ถัดไป: เลือกคำสั่งซื้อ (F4)
              </Button>
            )}

            {wizardStep === 2 && (
              <Button
                size="sm"
                className="text-xs bg-slate-900 text-white hover:bg-slate-800"
                onClick={() => {
                  if (Object.keys(selectedOrderItems).length === 0) {
                    alert("กรุณาเลือกรายการคำสั่งซื้ออย่างน้อย 1 รายการ")
                    return
                  }
                  setWizardStep(3)
                }}
              >
                ถัดไป: สรุปยอดเงิน
              </Button>
            )}

            {wizardStep === 3 && (
              <Button
                size="sm"
                className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                onClick={handleSubmitInvoice}
                disabled={submittingInvoice}
              >
                {submittingInvoice && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                บันทึกและเปิดเอกสาร (Enter)
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ────────────────────────────────────────────────────────────────────────── */}
      {/* Customer Lookup Dialog (F4)                                              */}
      {/* ────────────────────────────────────────────────────────────────────────── */}
      <Dialog open={customerLookupOpen} onOpenChange={setCustomerLookupOpen}>
        <DialogContent className="max-w-md p-4 bg-background text-foreground shadow-2xl">
          <DialogHeader className="border-b pb-2">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Search className="h-4 w-4 text-slate-600" />
              ค้นหารหัสลูกค้า (Customer Lookup - F4)
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="พิมพ์รหัสหรือชื่อลูกค้า..."
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                className="h-7 pl-8 text-xs"
              />
            </div>

            <div className="border rounded overflow-hidden max-h-[280px] overflow-y-auto">
              <Table>
                <TableHeader className="bg-muted/70">
                  <TableRow className="h-7 text-[11px]">
                    <TableHead className="w-24 font-mono">รหัส</TableHead>
                    <TableHead>ชื่อลูกค้า</TableHead>
                    <TableHead className="w-16 text-center">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingCustomers ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-6 text-xs text-muted-foreground">
                        กำลังค้นหา...
                      </TableCell>
                    </TableRow>
                  ) : customerList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-6 text-xs text-muted-foreground">
                        ไม่พบข้อมูลลูกค้า
                      </TableCell>
                    </TableRow>
                  ) : (
                    customerList.map((c) => (
                      <TableRow
                        key={c.cust_code}
                        className="h-7 text-xs cursor-pointer hover:bg-muted/50"
                        onClick={() => handleSelectCustomer(c)}
                      >
                        <TableCell className="font-mono font-bold text-red-700">{c.cust_code}</TableCell>
                        <TableCell className="truncate max-w-[200px]">{c.cust_name_th}</TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 text-[10px] text-blue-600 hover:text-blue-800"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleSelectCustomer(c)
                            }}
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

          <DialogFooter className="border-t pt-2">
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={() => setCustomerLookupOpen(false)}
            >
              ปิด (Esc)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
