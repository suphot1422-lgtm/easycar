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
} from "@/components/ui/dialog"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import {
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  FileText,
  Package,
  Truck,
  Plus,
  Trash2,
  Tag,
  Check,
  Pencil,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { printElement } from "@/lib/print-utils"

// AGENTS.md Rule 7 & 12: Strictly PAGE_SIZE = 10
const PAGE_SIZE = 10

interface SalesOrder {
  status: string | null
  order_no: number
  order_date: number
  order_date_formatted: string
  company_code: string
  branch_code: string
  department_code: string | null
  customer_code: string
  customer_name: string
  product_code: string | null
  product_name: string | null
  total_order_qty: number
  total_balance_qty: number
  total_amount: number
  is_approved: boolean
  is_cancelled: boolean
  item_count: number
  reference_note: string | null
  warehouse: string | null
}

interface OrderLineItem {
  id: string
  product_code: string
  product_name: string
  warehouse: string
  order_qty: number
  unit_price: number
  discount_pct: number
  note: string
}

interface CustomerLookupItem {
  customer_code: string
  customer_name: string
  address: string
  credit_days: number
}

interface ProductLookupItem {
  product_code: string
  product_name: string
  unit: string
  unit_price: number
  warehouse: string
}

export default function ARM110CPage() {
  const router = useRouter()
  const [orders, setOrders] = useState<SalesOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [outstandingOnly, setOutstandingOnly] = useState(false)
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // Detail Modal state
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [modalLoading, setModalLoading] = useState(false)
  const [approving, setApproving] = useState(false)

  // Order Create/Edit Modal state (F6 / F2)
  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [editingOrderNo, setEditingOrderNo] = useState<number | null>(null)
  const [submittingOrder, setSubmittingOrder] = useState(false)
  const [formDate, setFormDate] = useState(() => {
    const now = new Date()
    const dd = String(now.getDate()).padStart(2, "0")
    const mm = String(now.getMonth() + 1).padStart(2, "0")
    const yy = String(now.getFullYear()).slice(-2)
    return `${dd}/${mm}/${yy}`
  })
  const [formCustomerCode, setFormCustomerCode] = useState("")
  const [formCustomerName, setFormCustomerName] = useState("")
  const [formCustomerAddress, setFormCustomerAddress] = useState("")
  const [formCreditDays, setFormCreditDays] = useState(30)
  const [formDeliveryMethod, setFormDeliveryMethod] = useState("L")
  const [formRefNote, setFormRefNote] = useState("")
  const [formItems, setFormItems] = useState<OrderLineItem[]>([
    {
      id: "line-1",
      product_code: "",
      product_name: "",
      warehouse: "MKS",
      order_qty: 1,
      unit_price: 0,
      discount_pct: 0,
      note: "",
    },
  ])

  // Lookups state (F4 Prompts)
  const [customerLookupOpen, setCustomerLookupOpen] = useState(false)
  const [customerLookupList, setCustomerLookupList] = useState<CustomerLookupItem[]>([])
  const [customerSearch, setCustomerSearch] = useState("")
  const [loadingCustomers, setLoadingCustomers] = useState(false)

  const [productLookupOpen, setProductLookupOpen] = useState(false)
  const [productLookupList, setProductLookupList] = useState<ProductLookupItem[]>([])
  const [productSearch, setProductSearch] = useState("")
  const [loadingProducts, setLoadingProducts] = useState(false)
  const [activeItemLineId, setActiveItemLineId] = useState<string | null>(null)

  // Fetch orders from API
  const fetchOrders = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/general-sales/orders", window.location.origin)
      url.searchParams.set("limit", "500")
      if (searchQuery.trim()) {
        url.searchParams.set("search", searchQuery.trim())
      }
      if (statusFilter !== "ALL") {
        url.searchParams.set("status", statusFilter)
      }
      if (outstandingOnly) {
        url.searchParams.set("outstanding_only", "true")
      }

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch")
      const data = await res.json()
      setOrders(data.items || [])
    } catch (err) {
      console.error(err)
      setOrders([])
    } finally {
      setLoading(false)
    }
  }, [searchQuery, statusFilter, outstandingOnly])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  useEffect(() => {
    setPage(1)
    setSelectedRowIndex(null)
  }, [searchQuery, statusFilter, outstandingOnly])

  // Open detail modal
  const handleOpenDetail = async (orderNo: number) => {
    setModalLoading(true)
    setModalOpen(true)
    try {
      const res = await fetch(`/api/v1/general-sales/orders/${orderNo}`)
      if (!res.ok) throw new Error("Failed to fetch order details")
      const data = await res.json()
      setSelectedOrder(data)
    } catch (err) {
      console.error(err)
      setSelectedOrder(null)
    } finally {
      setModalLoading(false)
    }
  }

  // Open Edit Mode for Order
  const handleStartEditOrder = (orderData: any) => {
    if (!orderData || !orderData.header) return
    const h = orderData.header
    setEditingOrderNo(h.ORDOM1)
    setFormDate(h.order_date_formatted || "")
    setFormCustomerCode(h.CNOOM1 || "")
    setFormCustomerName(h.customer_name || "")
    setFormCustomerAddress(
      [h.customer_address1, h.customer_address2].filter(Boolean).join(" ")
    )
    setFormCreditDays(h.CRTOM1 || 30)
    setFormDeliveryMethod(h.SPROM1 || "L")
    setFormRefNote(h.RE1OM1?.trim() || "")

    if (orderData.items && orderData.items.length > 0) {
      setFormItems(
        orderData.items.map((it: any, idx: number) => ({
          id: `line-${idx + 1}-${Date.now()}`,
          product_code: it.product_code || "",
          product_name: it.product_name || "",
          warehouse: it.warehouse || "MKS",
          order_qty: Number(it.order_qty) || 1,
          unit_price: Number(it.unit_price) || 0,
          discount_pct: Number(it.discount_pct) || 0,
          note: it.ref_note1 || "",
        }))
      )
    } else {
      setFormItems([
        {
          id: "line-1",
          product_code: "",
          product_name: "",
          warehouse: "MKS",
          order_qty: 1,
          unit_price: 0,
          discount_pct: 0,
          note: "",
        },
      ])
    }
    setModalOpen(false)
    setCreateModalOpen(true)
  }

  // Edit from selected row
  const handleStartEditFromRow = async (orderNo: number) => {
    try {
      const res = await fetch(`/api/v1/general-sales/orders/${orderNo}`)
      if (!res.ok) throw new Error("Failed to fetch order")
      const data = await res.json()
      handleStartEditOrder(data)
    } catch (e) {
      console.error(e)
      alert("ไม่สามารถเปิดโหมดแก้ไขเอกสารได้")
    }
  }

  // Approve Order
  const handleApproveOrder = async (orderNo: number) => {
    if (!confirm(`ยืนยันการอนุมัติใบคำสั่งซื้อเลขที่ ${orderNo} หรือไม่?`)) return
    setApproving(true)
    try {
      const res = await fetch(`/api/v1/general-sales/orders/${orderNo}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved_by: "ADMIN" }),
      })
      if (!res.ok) throw new Error("Approval failed")
      await handleOpenDetail(orderNo)
      await fetchOrders()
      alert(`อนุมัติใบคำสั่งซื้อเลขที่ ${orderNo} เรียบร้อยแล้ว`)
    } catch (err) {
      console.error(err)
      alert("เกิดข้อผิดพลาดในการอนุมัติใบคำสั่งซื้อ")
    } finally {
      setApproving(false)
    }
  }

  // Open Customer Lookup Dialog (F4)
  const handleOpenCustomerLookup = async () => {
    setCustomerLookupOpen(true)
    setLoadingCustomers(true)
    try {
      const res = await fetch("/api/v1/general-sales/lookups/customers?limit=100")
      if (res.ok) {
        const data = await res.json()
        setCustomerLookupList(data)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingCustomers(false)
    }
  }

  // Open Product Lookup Dialog (F4)
  const handleOpenProductLookup = async (lineId: string) => {
    setActiveItemLineId(lineId)
    setProductLookupOpen(true)
    setLoadingProducts(true)
    try {
      const res = await fetch("/api/v1/general-sales/lookups/products?limit=150")
      if (res.ok) {
        const data = await res.json()
        setProductLookupList(data)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingProducts(false)
    }
  }

  // Select Customer from Lookup
  const handleSelectCustomer = (c: CustomerLookupItem) => {
    setFormCustomerCode(c.customer_code)
    setFormCustomerName(c.customer_name)
    setFormCustomerAddress(c.address || "")
    setFormCreditDays(c.credit_days || 30)
    setCustomerLookupOpen(false)
  }

  // Customer Code Driver Key Lookup onBlur
  const handleCustomerCodeBlur = async () => {
    const code = formCustomerCode.trim()
    if (!code) {
      setFormCustomerName("")
      return
    }
    try {
      const res = await fetch(`/api/v1/general-sales/lookups/customers?search=${encodeURIComponent(code)}&limit=1`)
      if (res.ok) {
        const data: CustomerLookupItem[] = await res.json()
        if (data && data.length > 0) {
          const match = data.find((item) => item.customer_code.toUpperCase() === code.toUpperCase()) || data[0]
          setFormCustomerName(match.customer_name)
          setFormCustomerAddress(match.address || "")
          setFormCreditDays(match.credit_days || 30)
          return
        }
      }
    } catch (e) {
      console.error(e)
    }
  }

  // Select Product from Lookup
  const handleSelectProduct = (p: ProductLookupItem) => {
    if (!activeItemLineId) return
    setFormItems((prev) =>
      prev.map((item) => {
        if (item.id === activeItemLineId) {
          return {
            ...item,
            product_code: p.product_code,
            product_name: p.product_name,
            warehouse: p.warehouse || "MKS",
            unit_price: p.unit_price || 0,
          }
        }
        return item
      })
    )
    setProductLookupOpen(false)
    setActiveItemLineId(null)
  }

  // Product Code Driver Key Lookup onBlur for a line
  const handleProductCodeBlur = async (lineId: string, code: string) => {
    const c = code.trim()
    if (!c) return
    try {
      const res = await fetch(`/api/v1/general-sales/lookups/products?search=${encodeURIComponent(c)}&limit=1`)
      if (res.ok) {
        const data: ProductLookupItem[] = await res.json()
        if (data && data.length > 0) {
          const match = data.find((p) => p.product_code.toUpperCase() === c.toUpperCase()) || data[0]
          setFormItems((prev) =>
            prev.map((item) => {
              if (item.id === lineId) {
                return {
                  ...item,
                  product_name: match.product_name,
                  warehouse: match.warehouse || item.warehouse || "MKS",
                  unit_price: match.unit_price > 0 ? match.unit_price : item.unit_price,
                }
              }
              return item
            })
          )
        }
      }
    } catch (e) {
      console.error(e)
    }
  }

  // Add Item Line
  const handleAddLineItem = () => {
    setFormItems((prev) => [
      ...prev,
      {
        id: `line-${Date.now()}`,
        product_code: "",
        product_name: "",
        warehouse: "MKS",
        order_qty: 1,
        unit_price: 0,
        discount_pct: 0,
        note: "",
      },
    ])
  }

  // Remove Item Line
  const handleRemoveLineItem = (id: string) => {
    if (formItems.length <= 1) return
    setFormItems((prev) => prev.filter((item) => item.id !== id))
  }

  // Update Item Line field
  const handleUpdateItemLine = (id: string, field: keyof OrderLineItem, value: any) => {
    setFormItems((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          return { ...item, [field]: value }
        }
        return item
      })
    )
  }

  // Reset Create Form
  const resetCreateForm = () => {
    const now = new Date()
    const dd = String(now.getDate()).padStart(2, "0")
    const mm = String(now.getMonth() + 1).padStart(2, "0")
    const yy = String(now.getFullYear()).slice(-2)
    setEditingOrderNo(null)
    setFormDate(`${dd}/${mm}/${yy}`)
    setFormCustomerCode("")
    setFormCustomerName("")
    setFormCustomerAddress("")
    setFormCreditDays(30)
    setFormDeliveryMethod("L")
    setFormRefNote("")
    setFormItems([
      {
        id: "line-1",
        product_code: "",
        product_name: "",
        warehouse: "MKS",
        order_qty: 1,
        unit_price: 0,
        discount_pct: 0,
        note: "",
      },
    ])
  }

  // Save Sales Order (Create or Update)
  const handleSaveSalesOrder = async () => {
    if (!formCustomerCode.trim()) {
      alert("กรุณาระบุรหัสลูกค้า")
      return
    }
    const validItems = formItems.filter((it) => it.product_code.trim())
    if (validItems.length === 0) {
      alert("กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")
      return
    }

    setSubmittingOrder(true)
    try {
      const payload = {
        order_date: formDate,
        company_code: "99",
        branch_code: "00",
        department_code: "62",
        customer_code: formCustomerCode.trim(),
        credit_days: Number(formCreditDays) || 30,
        delivery_method: formDeliveryMethod,
        reference_note: formRefNote.trim() || undefined,
        items: validItems.map((it) => ({
          product_code: it.product_code.trim(),
          warehouse: it.warehouse.trim() || "MKS",
          order_qty: Number(it.order_qty) || 1,
          unit_price: Number(it.unit_price) || 0,
          discount_pct: Number(it.discount_pct) || 0,
          note: it.note.trim() || undefined,
        })),
        user_id: "OPUSER",
      }

      let res: Response
      if (editingOrderNo) {
        // Edit existing order (PUT)
        res = await fetch(`/api/v1/general-sales/orders/${editingOrderNo}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      } else {
        // Create new order (POST)
        res = await fetch("/api/v1/general-sales/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      }

      if (!res.ok) {
        const errData = await res.json()
        throw new Error(errData.detail || "Failed to save order")
      }

      const resData = await res.json()
      const targetOrderNo = editingOrderNo || resData.order_no

      setCreateModalOpen(false)
      setEditingOrderNo(null)
      resetCreateForm()
      await fetchOrders()

      // Automatically open detail & voucher preview
      if (targetOrderNo) {
        handleOpenDetail(targetOrderNo)
      }
      alert(
        editingOrderNo
          ? `บันทึกการแก้ไขใบคำสั่งซื้อเลขที่ ${targetOrderNo} เรียบร้อยแล้ว`
          : `บันทึกใบคำสั่งซื้อใหม่เลขที่ ${targetOrderNo} สำเร็จแล้ว`
      )
    } catch (err: any) {
      console.error(err)
      alert(`เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setSubmittingOrder(false)
    }
  }

  // Sorting
  const sortedOrders = useMemo(() => {
    return [...orders].sort((a, b) =>
      as400SortCompare(String(a.order_no), String(b.order_no))
    )
  }, [orders])

  // Pagination
  const totalPages = Math.max(1, Math.ceil(sortedOrders.length / PAGE_SIZE))
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sortedOrders.slice(start, start + PAGE_SIZE)
  }, [sortedOrders, page])

  const totalNetAmount = useMemo(() => {
    return orders.reduce((sum, o) => sum + (o.total_amount || 0), 0)
  }, [orders])

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (createModalOpen) {
          setCreateModalOpen(false)
        } else if (modalOpen) {
          setModalOpen(false)
        } else {
          router.push("/general-sales")
        }
      } else if (e.key === "F2") {
        e.preventDefault()
        if (modalOpen && selectedOrder) {
          handleStartEditOrder(selectedOrder)
        } else if (selectedRowIndex !== null && paginatedOrders[selectedRowIndex]) {
          handleStartEditFromRow(paginatedOrders[selectedRowIndex].order_no)
        }
      } else if (e.key === "F6") {
        e.preventDefault()
        if (!createModalOpen && !modalOpen) {
          resetCreateForm()
          setCreateModalOpen(true)
        }
      } else if (e.key === "F7") {
        e.preventDefault()
        if (modalOpen && selectedOrder?.header?.ORDOM1 && !selectedOrder.header.is_approved) {
          handleApproveOrder(selectedOrder.header.ORDOM1)
        }
      } else if (e.key === "F10") {
        e.preventDefault()
        fetchOrders()
      } else if (e.key === "Escape") {
        if (customerLookupOpen) setCustomerLookupOpen(false)
        else if (productLookupOpen) setProductLookupOpen(false)
        else if (createModalOpen) setCreateModalOpen(false)
        else if (modalOpen) setModalOpen(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, modalOpen, createModalOpen, customerLookupOpen, productLookupOpen, selectedOrder, selectedRowIndex, paginatedOrders, fetchOrders])

  // Calculations for Create/Edit Modal
  const calculatedCreateTotals = useMemo(() => {
    let subtotal = 0
    let discountTotal = 0
    formItems.forEach((it) => {
      const gross = (Number(it.order_qty) || 0) * (Number(it.unit_price) || 0)
      const disc = gross * ((Number(it.discount_pct) || 0) / 100)
      subtotal += gross
      discountTotal += disc
    })
    const net = subtotal - discountTotal
    const vat = net * 0.07
    const grandTotal = net + vat
    return {
      subtotal,
      discountTotal,
      net,
      vat,
      grandTotal,
    }
  }, [formItems])

  // Export Excel
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "ARM110C",
      reportTitle: "เปิดและพิมพ์ใบคำสั่งซื้อจากลูกค้า (Customer Sales Orders)",
      params: { "บริษัท": "99", "สถานะ": statusFilter },
      headers: [
        "ลำดับ",
        "เลขที่คำสั่งซื้อ",
        "วันที่",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "รหัสสินค้า",
        "จำนวนสั่ง",
        "คงค้าง",
        "ยอดเงินรวม",
        "สถานะ",
      ],
      rows: sortedOrders.map((o, idx) => [
        idx + 1,
        o.order_no,
        o.order_date_formatted || "-",
        o.customer_code,
        o.customer_name || "-",
        o.product_code || "-",
        o.total_order_qty,
        o.total_balance_qty,
        o.total_amount,
        o.is_approved ? "อนุมัติแล้ว" : o.is_cancelled ? "ยกเลิก" : "รออนุมัติ",
      ]),
      summary: {
        "จำนวนรายการ": `${orders.length} รายการ`,
        "ยอดเงินรวม": totalNetAmount,
      },
    })
  }

  // Filtered customer lookups
  const filteredCustomers = useMemo(() => {
    if (!customerSearch.trim()) return customerLookupList
    const q = customerSearch.trim().toLowerCase()
    return customerLookupList.filter(
      (c) =>
        c.customer_code.toLowerCase().includes(q) ||
        c.customer_name.toLowerCase().includes(q)
    )
  }, [customerLookupList, customerSearch])

  // Filtered product lookups
  const filteredProducts = useMemo(() => {
    if (!productSearch.trim()) return productLookupList
    const q = productSearch.trim().toLowerCase()
    return productLookupList.filter(
      (p) =>
        p.product_code.toLowerCase().includes(q) ||
        p.product_name.toLowerCase().includes(q)
    )
  }, [productLookupList, productSearch])

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] bg-background text-foreground select-none">
      {/* ── Header Banner ──────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/60 bg-muted/20 shrink-0">
        <div className="flex items-center gap-2">
          <Badge className="font-mono text-xs bg-slate-800 text-white hover:bg-slate-700">ARM110C</Badge>
          <span className="font-semibold text-sm">เปิดและพิมพ์ใบคำสั่งซื้อจากลูกค้า (Customer Sales Orders)</span>
          <span className="text-xs text-muted-foreground hidden sm:inline">
            [AS/400: BIKOM1 / BIKOT1 / BIKCM1]
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="default"
            className="h-7 text-xs px-2.5 gap-1.5 bg-blue-600 hover:bg-blue-700 text-white font-medium"
            onClick={() => {
              resetCreateForm()
              setCreateModalOpen(true)
            }}
            title="เปิดใบคำสั่งซื้อใหม่ (F6)"
          >
            <Plus className="h-3.5 w-3.5" />
            เปิดใบสั่งซื้อใหม่ (F6)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2 text-slate-600"
            onClick={fetchOrders}
            title="รีเฟรช (F10)"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* ── Filter Row ────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border/40 bg-muted/10 shrink-0 text-xs flex-wrap">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="ค้นหาเลขที่คำสั่งซื้อ, ลูกค้า, สินค้า..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") fetchOrders()
            }}
            className="h-7 pl-8 text-xs bg-background"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-7 px-2 border border-border rounded text-xs bg-background outline-none font-sans"
        >
          <option value="ALL">สถานะ: ทั้งหมด (All)</option>
          <option value="PENDING">สถานะ: รออนุมัติ (Pending)</option>
          <option value="APPROVED">สถานะ: อนุมัติแล้ว (Approved)</option>
          <option value="CANCELLED">สถานะ: ยกเลิก (Cancelled)</option>
        </select>

        <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={outstandingOnly}
            onChange={(e) => setOutstandingOnly(e.target.checked)}
            className="rounded border-slate-300 text-blue-600 h-3.5 w-3.5"
          />
          <span>เฉพาะค้างส่ง (Backorder)</span>
        </label>

        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2.5"
          onClick={fetchOrders}
        >
          ค้นหา (Enter)
        </Button>

        {(searchQuery || statusFilter !== "ALL" || outstandingOnly) && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs px-2 text-muted-foreground"
            onClick={() => {
              setSearchQuery("")
              setStatusFilter("ALL")
              setOutstandingOnly(false)
            }}
          >
            ล้างตัวกรอง
          </Button>
        )}
      </div>

      {/* ── Table Container (Bounded Viewport) ─────────────────────────────────── */}
      <div className="flex-1 overflow-auto p-2">
        <div className="border border-border rounded overflow-hidden bg-card shadow-sm">
          <Table>
            <TableHeader className="bg-muted/70 sticky top-0 z-10">
              <TableRow className="h-7 border-b border-border/80">
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-12 text-center">#</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 font-mono">เลขที่สั่งซื้อ</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-20 text-center font-mono">วันที่</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 font-mono">รหัสลูกค้า</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700">ชื่อลูกค้า</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 font-mono">รหัสสินค้า</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-20 text-right">จำนวนสั่ง</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-20 text-right">คงค้าง</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 text-right">ยอดเงินรวม</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center">สถานะ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-12 text-xs text-muted-foreground">
                    <RefreshCw className="h-4 w-4 animate-spin inline-block mr-1.5" />
                    กำลังโหลดข้อมูลคำสั่งซื้อ...
                  </TableCell>
                </TableRow>
              ) : paginatedOrders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-12 text-xs text-muted-foreground">
                    ไม่พบรายการคำสั่งซื้อจากลูกค้า
                  </TableCell>
                </TableRow>
              ) : (
                paginatedOrders.map((o, idx) => {
                  const globalIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === globalIdx
                  return (
                    <TableRow
                      key={o.order_no}
                      className={cn(
                        "h-8 border-b border-border/40 text-xs transition-colors hover:bg-muted/40 cursor-pointer",
                        isSelected && "bg-blue-50/80 dark:bg-blue-950/40 font-medium"
                      )}
                      onClick={() => setSelectedRowIndex(globalIdx)}
                      onDoubleClick={() => handleOpenDetail(o.order_no)}
                      title="ดับเบิลคลิกเพื่อดูรายละเอียดและพิมพ์เอกสาร (หรือกด F2 เพื่อแก้ไข)"
                    >
                      <TableCell className="h-8 py-1 px-2.5 text-center text-muted-foreground font-mono text-[11px]">
                        {globalIdx + 1}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                        {o.order_no}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center font-mono text-slate-700">
                        {o.order_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono text-slate-600">
                        {o.customer_code}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 truncate max-w-[220px]" title={o.customer_name}>
                        {o.customer_name}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono text-slate-700">
                        {o.product_code || "-"}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-medium">
                        {o.total_order_qty.toLocaleString()}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono text-amber-700 font-medium">
                        {o.total_balance_qty.toLocaleString()}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-semibold text-slate-800">
                        {formatCurrency(o.total_amount)}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center">
                        <Badge
                          variant={o.is_approved ? "default" : "secondary"}
                          className={cn(
                            "text-[10px] px-1.5 py-0 font-normal",
                            o.is_approved
                              ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                              : o.is_cancelled
                              ? "bg-red-600 text-white"
                              : "bg-amber-100 text-amber-800"
                          )}
                        >
                          {o.is_approved ? "อนุมัติแล้ว" : o.is_cancelled ? "ยกเลิก" : "รออนุมัติ"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* ── Single-Line Sticky Footer (AGENTS.md Rule 10 & 12) ────────────────── */}
      <div className="flex items-center justify-between px-3 py-1.5 border-t border-border/80 bg-muted/40 shrink-0 text-xs select-none">
        <div className="flex items-center gap-4 text-muted-foreground">
          <span>
            จำนวน: <strong className="text-foreground font-mono">{orders.length}</strong> รายการ
          </span>
          <span>
            ยอดรวม:{" "}
            <strong className="text-emerald-700 font-mono font-semibold">
              {formatCurrency(totalNetAmount)}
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

      {/* ── Detail & Voucher Print Modal (ARM110P) ─────────────────────────────── */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent showClose={false} className="max-w-4xl max-h-[90vh] overflow-y-auto p-4 bg-background border shadow-2xl">
          <DialogHeader className="pb-2 border-b">
            <DialogTitle className="text-sm font-semibold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-600" />
                ใบคำสั่งซื้อจากลูกค้าเลขที่:{" "}
                <strong className="font-mono text-blue-700">{selectedOrder?.header?.ORDOM1}</strong>
              </span>
              <div className="flex items-center gap-2">
                {/* Edit Button (F2) */}
                <Button
                  size="sm"
                  variant="outline"
                  className="h-6 text-xs px-2.5 gap-1 border-blue-400 text-blue-700 hover:bg-blue-50 font-medium"
                  onClick={() => handleStartEditOrder(selectedOrder)}
                  title="แก้ไขข้อมูลคำสั่งซื้อ (F2)"
                >
                  <Pencil className="h-3 w-3" />
                  แก้ไขคำสั่งซื้อ (F2)
                </Button>

                {/* Approve Button (F7) */}
                {selectedOrder?.header?.is_approved ? (
                  <Badge className="bg-emerald-600 text-white font-normal text-xs">
                    อนุมัติแล้ว
                  </Badge>
                ) : selectedOrder?.header?.is_cancelled ? (
                  <Badge className="bg-red-600 text-white font-normal text-xs">
                    ยกเลิกแล้ว
                  </Badge>
                ) : (
                  <Button
                    size="sm"
                    className="h-6 text-xs px-2 bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                    disabled={approving}
                    onClick={() => handleApproveOrder(selectedOrder?.header?.ORDOM1)}
                  >
                    <Check className="h-3 w-3" />
                    {approving ? "กำลังอนุมัติ..." : "อนุมัติคำสั่งซื้อ (F7)"}
                  </Button>
                )}

                {/* Print Button (ARM110P) - Bulletproof Isolated Iframe */}
                <Button
                  size="sm"
                  variant="outline"
                  className="h-6 text-xs px-2.5 gap-1 border-slate-300 hover:bg-slate-50 font-medium text-slate-800"
                  onClick={() =>
                    printElement(
                      "printable-area",
                      `ใบคำสั่งซื้อจากลูกค้า - เลขที่ ${selectedOrder?.header?.ORDOM1}`
                    )
                  }
                  title="พิมพ์เอกสาร (ARM110P)"
                >
                  <Printer className="h-3 w-3 text-slate-600" />
                  พิมพ์ (ARM110P)
                </Button>
              </div>
            </DialogTitle>
          </DialogHeader>

          {modalLoading ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              <RefreshCw className="h-4 w-4 animate-spin inline-block mr-1.5" />
              กำลังโหลดรายละเอียดคำสั่งซื้อ...
            </div>
          ) : selectedOrder ? (
            <Tabs defaultValue="voucher" className="w-full">
              <TabsList className="grid grid-cols-4 h-8 text-xs mb-3">
                <TabsTrigger value="voucher" className="text-xs gap-1.5">
                  <Printer className="h-3.5 w-3.5" />
                  แบบพิมพ์ (ARM110P)
                </TabsTrigger>
                <TabsTrigger value="header" className="text-xs gap-1.5">
                  <FileText className="h-3.5 w-3.5" />
                  1. ข้อมูลคำสั่งซื้อ
                </TabsTrigger>
                <TabsTrigger value="items" className="text-xs gap-1.5">
                  <Package className="h-3.5 w-3.5" />
                  2. รายการสินค้า ({selectedOrder.items?.length || 0})
                </TabsTrigger>
                <TabsTrigger value="deliveries" className="text-xs gap-1.5">
                  <Truck className="h-3.5 w-3.5" />
                  3. การส่งของ ({selectedOrder.deliveries?.length || 0})
                </TabsTrigger>
              </TabsList>

              {/* Tab: ARM110P Official Voucher Print (strictly id="printable-area") */}
              <TabsContent value="voucher" className="space-y-4">
                <div
                  id="printable-area"
                  className="p-6 bg-white text-slate-900 border border-slate-300 rounded shadow-sm text-xs font-sans"
                >
                  {/* Company Header */}
                  <div className="text-center border-b border-slate-400 pb-3 mb-3">
                    <div className="text-base font-bold tracking-wide">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</div>
                    <div className="text-[11px] text-slate-600">RAYONG ISUZU SALES CO., LTD.</div>
                    <div className="text-sm font-bold mt-2 text-slate-800 underline decoration-slate-400">
                      ใบคำสั่งซื้อจากลูกค้า / CUSTOMER SALES ORDER
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono mt-0.5">แบบฟอร์ม: ARM110P</div>
                  </div>

                  {/* Header Meta Info Box */}
                  <div className="grid grid-cols-2 gap-4 border border-slate-300 p-3 rounded mb-3 bg-slate-50/50">
                    <div className="space-y-1">
                      <div className="flex">
                        <span className="w-24 text-slate-600">เลขที่คำสั่งซื้อ:</span>
                        <strong className="font-mono text-blue-800">{selectedOrder.header.ORDOM1}</strong>
                      </div>
                      <div className="flex">
                        <span className="w-24 text-slate-600">วันที่สั่งซื้อ:</span>
                        <span className="font-mono">{selectedOrder.header.order_date_formatted || "-"}</span>
                      </div>
                      <div className="flex">
                        <span className="w-24 text-slate-600">รหัสลูกค้า:</span>
                        <span className="font-mono font-bold text-red-700">{selectedOrder.header.CNOOM1}</span>
                      </div>
                      <div className="flex">
                        <span className="w-24 text-slate-600">ชื่อลูกค้า:</span>
                        <span className="font-semibold text-slate-900">{selectedOrder.header.customer_name}</span>
                      </div>
                      {selectedOrder.header.customer_address1 && (
                        <div className="flex">
                          <span className="w-24 text-slate-600">ที่อยู่:</span>
                          <span className="text-slate-700 flex-1">{selectedOrder.header.customer_address1} {selectedOrder.header.customer_address2}</span>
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
                        <span>{selectedOrder.header.DEPOM1 || "62 — ฝ่ายขายทั่วไป"}</span>
                      </div>
                      <div className="flex">
                        <span className="w-28 text-slate-600">เงื่อนไขชำระเงิน:</span>
                        <span>เครดิต {selectedOrder.header.CRTOM1 || 30} วัน</span>
                      </div>
                      <div className="flex">
                        <span className="w-28 text-slate-600">วิธีการส่งของ:</span>
                        <span>{selectedOrder.header.SPROM1 === "A" ? "ทางอากาศ" : selectedOrder.header.SPROM1 === "S" ? "ทางเรือ" : "รถยนต์ขนส่ง (Land)"}</span>
                      </div>
                      <div className="flex">
                        <span className="w-28 text-slate-600">ผู้บันทึกข้อมูล:</span>
                        <span className="font-mono">{selectedOrder.header.USROM1 || "SYSTEM"}</span>
                      </div>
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
                          <th className="py-1 px-2 text-right w-16">จำนวน</th>
                          <th className="py-1 px-2 text-right w-16">ค้างส่ง</th>
                          <th className="py-1 px-2 text-right w-24">ราคา/หน่วย</th>
                          <th className="py-1 px-2 text-right w-14">ส่วนลด</th>
                          <th className="py-1 px-2 text-right w-28">จำนวนเงิน</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedOrder.items?.map((it: any, i: number) => (
                          <tr key={i} className="h-7">
                            <td className="py-1 px-2 text-center font-mono text-[11px]">{it.seq_no}</td>
                            <td className="py-1 px-2 font-mono font-medium text-slate-800">{it.product_code}</td>
                            <td className="py-1 px-2">{it.product_name}</td>
                            <td className="py-1 px-2 text-center font-mono">{it.warehouse || "MKS"}</td>
                            <td className="py-1 px-2 text-right font-mono font-medium">{it.order_qty}</td>
                            <td className="py-1 px-2 text-right font-mono text-amber-700">{it.balance_qty}</td>
                            <td className="py-1 px-2 text-right font-mono">{formatCurrency(it.unit_price)}</td>
                            <td className="py-1 px-2 text-right font-mono">{it.discount_pct ? `${it.discount_pct}%` : "-"}</td>
                            <td className="py-1 px-2 text-right font-mono font-semibold">{formatCurrency(it.total_amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Summary & Thai Baht Text */}
                  <div className="grid grid-cols-2 gap-4 border border-slate-300 p-3 rounded mb-4 bg-slate-50/50 summary-container">
                    <div className="flex flex-col justify-center">
                      <span className="text-slate-500 text-[11px] mb-1">จำนวนเงินตัวอักษร:</span>
                      <strong className="text-slate-800 text-xs">
                        ( {thaiBahtText(selectedOrder.total_amount)} )
                      </strong>
                    </div>
                    <div className="space-y-1 text-right">
                      <div className="flex justify-between">
                        <span className="text-slate-600">ยอดเงินรวมทั้งสิ้น:</span>
                        <strong className="font-mono text-base text-emerald-800">
                          {formatCurrency(selectedOrder.total_amount)} บาท
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* 4 Signature Blocks (AGENTS.md Rule 15) */}
                  <div className="grid grid-cols-4 gap-2 pt-6 border-t border-slate-300 text-center text-[11px] signature-container">
                    <div className="space-y-8">
                      <div>ผู้จัดทำ (Prepared By)</div>
                      <div className="border-b border-dotted border-slate-400 mx-4"></div>
                      <div className="text-[10px] text-slate-500">วันที่ ...../...../.....</div>
                    </div>
                    <div className="space-y-8">
                      <div>ผู้ตรวจสอบ (Checked By)</div>
                      <div className="border-b border-dotted border-slate-400 mx-4"></div>
                      <div className="text-[10px] text-slate-500">วันที่ ...../...../.....</div>
                    </div>
                    <div className="space-y-8">
                      <div>ผู้อนุมัติ (Approved By)</div>
                      <div className="border-b border-dotted border-slate-400 mx-4"></div>
                      <div className="text-[10px] text-slate-500">วันที่ ...../...../.....</div>
                    </div>
                    <div className="space-y-8">
                      <div>ลูกค้า / ผู้รับของ (Customer)</div>
                      <div className="border-b border-dotted border-slate-400 mx-4"></div>
                      <div className="text-[10px] text-slate-500">วันที่ ...../...../.....</div>
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* Tab 1: Header */}
              <TabsContent value="header" className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3 p-3 bg-muted/20 rounded border border-border/60">
                  <div>
                    <span className="text-muted-foreground block text-[11px]">รหัสลูกค้า:</span>
                    <strong className="font-mono text-red-700 dark:text-red-400">
                      {selectedOrder.header.CNOOM1}
                    </strong>
                    <div className="font-medium text-slate-800 mt-0.5">
                      {selectedOrder.header.customer_name}
                    </div>
                    {selectedOrder.header.customer_address1 && (
                      <div className="text-muted-foreground text-[11px] mt-1">
                        {selectedOrder.header.customer_address1} {selectedOrder.header.customer_address2}
                      </div>
                    )}
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">วันที่คำสั่งซื้อ:</span>
                    <strong className="font-mono">{selectedOrder.header.order_date_formatted || "-"}</strong>
                    <div className="mt-2 text-muted-foreground text-[11px]">
                      บริษัท: <strong className="text-foreground">99 — บ.ระยองอีซูซุเซลส์ จก.</strong> | สาขา:{" "}
                      <strong className="text-foreground">00 — สำนักงานใหญ่</strong>
                    </div>
                    <div className="text-muted-foreground text-[11px] mt-0.5">
                      ผู้บันทึก: <strong className="text-foreground">{selectedOrder.header.USROM1 || "SYSTEM"}</strong>
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-muted/20 rounded border border-border/60 flex items-center justify-between">
                  <span className="text-muted-foreground">ยอดเงินคำสั่งซื้อรวม:</span>
                  <span className="text-base font-bold font-mono text-emerald-700">
                    {formatCurrency(selectedOrder.total_amount)} บาท
                  </span>
                </div>
              </TabsContent>

              {/* Tab 2: Items */}
              <TabsContent value="items" className="space-y-2 text-xs">
                <div className="border border-border rounded overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/70">
                      <TableRow className="h-7 border-b">
                        <TableHead className="h-7 py-1 px-2 text-[11px] w-10 text-center">#</TableHead>
                        <TableHead className="h-7 py-1 px-2 text-[11px] font-mono">รหัสสินค้า</TableHead>
                        <TableHead className="h-7 py-1 px-2 text-[11px]">ชื่อสินค้า</TableHead>
                        <TableHead className="h-7 py-1 px-2 text-[11px] w-16 text-center font-mono">คลัง</TableHead>
                        <TableHead className="h-7 py-1 px-2 text-[11px] w-16 text-right">จำนวน</TableHead>
                        <TableHead className="h-7 py-1 px-2 text-[11px] w-16 text-right">คงค้าง</TableHead>
                        <TableHead className="h-7 py-1 px-2 text-[11px] w-24 text-right">ราคา/หน่วย</TableHead>
                        <TableHead className="h-7 py-1 px-2 text-[11px] w-16 text-right">ส่วนลด</TableHead>
                        <TableHead className="h-7 py-1 px-2 text-[11px] w-24 text-right">ยอดรวม</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedOrder.items?.map((it: any, i: number) => (
                        <TableRow key={i} className="h-7 border-b">
                          <TableCell className="h-7 py-1 px-2 text-center font-mono text-[11px]">{it.seq_no}</TableCell>
                          <TableCell className="h-7 py-1 px-2 font-mono font-medium">{it.product_code}</TableCell>
                          <TableCell className="h-7 py-1 px-2">{it.product_name || "-"}</TableCell>
                          <TableCell className="h-7 py-1 px-2 text-center font-mono">{it.warehouse || "-"}</TableCell>
                          <TableCell className="h-7 py-1 px-2 text-right font-mono">{it.order_qty}</TableCell>
                          <TableCell className="h-7 py-1 px-2 text-right font-mono text-amber-700">{it.balance_qty}</TableCell>
                          <TableCell className="h-7 py-1 px-2 text-right font-mono">{formatCurrency(it.unit_price)}</TableCell>
                          <TableCell className="h-7 py-1 px-2 text-right font-mono">{it.discount_pct ? `${it.discount_pct}%` : "-"}</TableCell>
                          <TableCell className="h-7 py-1 px-2 text-right font-mono font-semibold">{formatCurrency(it.total_amount)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>

              {/* Tab 3: Deliveries */}
              <TabsContent value="deliveries" className="space-y-2 text-xs">
                {selectedOrder.deliveries?.length === 0 ? (
                  <div className="py-8 text-center text-muted-foreground text-xs">
                    ยังไม่มีประวัติการส่งสินค้าสำหรับคำสั่งซื้อนี้
                  </div>
                ) : (
                  <div className="border border-border rounded overflow-hidden">
                    <Table>
                      <TableHeader className="bg-muted/70">
                        <TableRow className="h-7 border-b">
                          <TableHead className="h-7 py-1 px-2 text-[11px] font-mono">เลขที่ใบส่งของ</TableHead>
                          <TableHead className="h-7 py-1 px-2 text-[11px] text-center font-mono">วันที่ส่ง</TableHead>
                          <TableHead className="h-7 py-1 px-2 text-[11px] font-mono">สินค้า</TableHead>
                          <TableHead className="h-7 py-1 px-2 text-[11px] w-16 text-right">จำนวนส่ง</TableHead>
                          <TableHead className="h-7 py-1 px-2 text-[11px] w-24 text-right">ราคา/หน่วย</TableHead>
                          <TableHead className="h-7 py-1 px-2 text-[11px] w-24 text-right">มูลค่ารวม</TableHead>
                          <TableHead className="h-7 py-1 px-2 text-[11px] w-16 text-center font-mono">คลัง</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selectedOrder.deliveries?.map((d: any, i: number) => (
                          <TableRow key={i} className="h-7 border-b">
                            <TableCell className="h-7 py-1 px-2 font-mono font-bold text-blue-700">{d.delivery_no}</TableCell>
                            <TableCell className="h-7 py-1 px-2 text-center font-mono">{d.delivery_date_formatted || "-"}</TableCell>
                            <TableCell className="h-7 py-1 px-2 font-mono">{d.product_code}</TableCell>
                            <TableCell className="h-7 py-1 px-2 text-right font-mono font-medium">{d.shipped_qty}</TableCell>
                            <TableCell className="h-7 py-1 px-2 text-right font-mono">{formatCurrency(d.unit_price)}</TableCell>
                            <TableCell className="h-7 py-1 px-2 text-right font-mono font-semibold">{formatCurrency(d.total_amount)}</TableCell>
                            <TableCell className="h-7 py-1 px-2 text-center font-mono">{d.warehouse || "-"}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          ) : null}

          <div className="flex justify-between pt-2 border-t">
            <div className="text-[11px] text-muted-foreground flex items-center gap-1">
              <span>คีย์ลัด:</span>
              <kbd className="px-1.5 py-0.5 border rounded bg-muted font-mono text-[10px]">F2 แก้ไข</kbd>
              <kbd className="px-1.5 py-0.5 border rounded bg-muted font-mono text-[10px]">Esc ปิด</kbd>
            </div>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setModalOpen(false)}>
              ปิดหน้าต่าง (Esc)
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Order Creation / Edit Wizard Modal (F6 / F2) ───────────────────────── */}
      <Dialog open={createModalOpen} onOpenChange={setCreateModalOpen}>
        <DialogContent showClose={false} className="max-w-4xl max-h-[92vh] overflow-y-auto p-4 bg-background border shadow-2xl">
          <DialogHeader className="pb-2 border-b">
            <DialogTitle className="text-sm font-semibold flex items-center justify-between">
              <span className="flex items-center gap-2">
                {editingOrderNo ? (
                  <>
                    <Pencil className="h-4 w-4 text-amber-600" />
                    แก้ไขใบคำสั่งซื้อจากลูกค้าเลขที่:{" "}
                    <strong className="font-mono text-blue-700">{editingOrderNo}</strong>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4 text-blue-600" />
                    เปิดใบคำสั่งซื้อจากลูกค้าใหม่ (New Sales Order Entry)
                  </>
                )}
              </span>
              <Badge
                className={cn(
                  "font-mono text-xs",
                  editingOrderNo
                    ? "bg-amber-100 text-amber-800 border-amber-300"
                    : "bg-blue-100 text-blue-800 border-blue-200"
                )}
              >
                {editingOrderNo ? "ARM110 (โหมดแก้ไข / Edit Mode)" : "ARM110 (SCRN01-02)"}
              </Badge>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            {/* Header Form */}
            <div className="p-3 border rounded bg-muted/20 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Company & Branch */}
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    บริษัทและสาขา
                  </label>
                  <Input
                    disabled
                    value="99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สนญ.)"
                    className="h-7 text-xs bg-slate-100 text-slate-700 font-medium cursor-not-allowed"
                  />
                </div>

                {/* Order Date */}
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    วันที่คำสั่งซื้อ
                  </label>
                  <AS400DatePicker value={formDate} onChange={setFormDate} />
                </div>

                {/* Delivery Method */}
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    วิธีการส่งของ
                  </label>
                  <select
                    value={formDeliveryMethod}
                    onChange={(e) => setFormDeliveryMethod(e.target.value)}
                    className="w-full h-7 px-2 border border-border rounded text-xs bg-background outline-none font-sans"
                  >
                    <option value="L">L — รถยนต์ขนส่ง (Land)</option>
                    <option value="S">S — ทางเรือ (Sea)</option>
                    <option value="A">A — ทางอากาศ (Air)</option>
                  </select>
                </div>
              </div>

              {/* Customer Row */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    รหัสลูกค้า
                  </label>
                  <div className="flex gap-1">
                    <Input
                      maxLength={7}
                      value={formCustomerCode}
                      onChange={(e) => setFormCustomerCode(e.target.value.toUpperCase())}
                      onBlur={handleCustomerCodeBlur}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleCustomerCodeBlur()
                        if (e.key === "F4") handleOpenCustomerLookup()
                      }}
                      className="h-7 text-xs font-mono uppercase bg-background"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs gap-1 border-blue-300 text-blue-700 hover:bg-blue-50"
                      onClick={handleOpenCustomerLookup}
                      title="ค้นหาลูกค้า (F4)"
                    >
                      <Search className="h-3 w-3" />
                      F4
                    </Button>
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    ชื่อลูกค้า
                  </label>
                  <Input
                    disabled
                    value={formCustomerName}
                    className="h-7 text-xs text-red-700 dark:text-red-400 font-bold bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
              </div>

              {/* Reference and Chips */}
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  บันทึกเพิ่มเติม / เงื่อนไขการจัดส่ง
                </label>
                <Input
                  maxLength={30}
                  value={formRefNote}
                  onChange={(e) => setFormRefNote(e.target.value)}
                  className="h-7 text-xs bg-background"
                />
                {/* Quick Chips (AGENTS.md Rule 5) */}
                <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                  <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                    <Tag className="h-2.5 w-2.5" /> เลือกข้อความด่วน:
                  </span>
                  {[
                    "ส่งด่วนตามรอบ",
                    "ส่งตามรอบปกติ",
                    "รับของเองที่สำนักงานใหญ่",
                    "มัดจำเรียบร้อย",
                    "ส่งพร้อมเอกสารใบกำกับ",
                  ].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setFormRefNote(chip)}
                      className="text-[10px] px-1.5 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 transition-colors"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-xs text-slate-800 flex items-center gap-1.5">
                  <Package className="h-3.5 w-3.5 text-blue-600" />
                  รายการสินค้าที่สั่งซื้อ (Line Items - BIKOT1)
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 text-xs px-2 gap-1 border-blue-300 text-blue-700 hover:bg-blue-50"
                  onClick={handleAddLineItem}
                >
                  <Plus className="h-3 w-3" />
                  เพิ่มแถวรายการ
                </Button>
              </div>

              <div className="border border-border rounded overflow-hidden bg-card">
                <Table>
                  <TableHeader className="bg-muted/70">
                    <TableRow className="h-7 border-b">
                      <TableHead className="h-7 py-1 px-1.5 text-[11px] w-8 text-center">#</TableHead>
                      <TableHead className="h-7 py-1 px-1.5 text-[11px] w-36 font-mono">รหัสสินค้า</TableHead>
                      <TableHead className="h-7 py-1 px-1.5 text-[11px]">ชื่อสินค้า</TableHead>
                      <TableHead className="h-7 py-1 px-1.5 text-[11px] w-20 text-center font-mono">คลัง</TableHead>
                      <TableHead className="h-7 py-1 px-1.5 text-[11px] w-20 text-right">จำนวน</TableHead>
                      <TableHead className="h-7 py-1 px-1.5 text-[11px] w-24 text-right">ราคา/หน่วย</TableHead>
                      <TableHead className="h-7 py-1 px-1.5 text-[11px] w-16 text-right">ส่วนลด%</TableHead>
                      <TableHead className="h-7 py-1 px-1.5 text-[11px] w-24 text-right">จำนวนเงิน</TableHead>
                      <TableHead className="h-7 py-1 px-1.5 text-[11px] w-10 text-center"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {formItems.map((item, idx) => {
                      const gross = (Number(item.order_qty) || 0) * (Number(item.unit_price) || 0)
                      const lineTotal = gross * (1 - (Number(item.discount_pct) || 0) / 100)
                      return (
                        <TableRow key={item.id} className="h-8 border-b">
                          <TableCell className="h-8 py-1 px-1.5 text-center font-mono text-[11px] text-muted-foreground">
                            {idx + 1}
                          </TableCell>

                          {/* Product Code with F4 button */}
                          <TableCell className="h-8 py-1 px-1.5">
                            <div className="flex gap-1 items-center">
                              <Input
                                maxLength={20}
                                value={item.product_code}
                                onChange={(e) =>
                                  handleUpdateItemLine(item.id, "product_code", e.target.value.toUpperCase())
                                }
                                onBlur={(e) => handleProductCodeBlur(item.id, e.target.value)}
                                className="h-6 text-xs font-mono uppercase bg-background px-1.5"
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-6 w-6 p-0 text-blue-600 hover:bg-blue-50"
                                onClick={() => handleOpenProductLookup(item.id)}
                                title="ค้นหาสินค้า (F4)"
                              >
                                <Search className="h-3 w-3" />
                              </Button>
                            </div>
                          </TableCell>

                          {/* Product Name (Locked Red) */}
                          <TableCell className="h-8 py-1 px-1.5">
                            <Input
                              disabled
                              value={item.product_name}
                              className="h-6 text-xs text-red-700 dark:text-red-400 font-bold bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            />
                          </TableCell>

                          {/* Warehouse */}
                          <TableCell className="h-8 py-1 px-1.5">
                            <Input
                              maxLength={3}
                              value={item.warehouse}
                              onChange={(e) =>
                                handleUpdateItemLine(item.id, "warehouse", e.target.value.toUpperCase())
                              }
                              className="h-6 text-xs font-mono uppercase text-center bg-background px-1"
                            />
                          </TableCell>

                          {/* Order Qty */}
                          <TableCell className="h-8 py-1 px-1.5">
                            <Input
                              type="number"
                              min="1"
                              value={item.order_qty}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                handleUpdateItemLine(item.id, "order_qty", parseFloat(e.target.value) || 0)
                              }
                              className="h-6 text-xs font-mono text-right bg-background px-1.5"
                            />
                          </TableCell>

                          {/* Unit Price */}
                          <TableCell className="h-8 py-1 px-1.5">
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              value={item.unit_price}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                handleUpdateItemLine(item.id, "unit_price", parseFloat(e.target.value) || 0)
                              }
                              className="h-6 text-xs font-mono text-right bg-background px-1.5"
                            />
                          </TableCell>

                          {/* Discount % */}
                          <TableCell className="h-8 py-1 px-1.5">
                            <Input
                              type="number"
                              min="0"
                              max="100"
                              step="0.1"
                              value={item.discount_pct}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                handleUpdateItemLine(item.id, "discount_pct", parseFloat(e.target.value) || 0)
                              }
                              className="h-6 text-xs font-mono text-right bg-background px-1"
                            />
                          </TableCell>

                          {/* Line Total */}
                          <TableCell className="h-8 py-1 px-1.5 text-right font-mono font-semibold text-slate-800">
                            {formatCurrency(lineTotal)}
                          </TableCell>

                          {/* Delete Line */}
                          <TableCell className="h-8 py-1 px-1.5 text-center">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={formItems.length <= 1}
                              onClick={() => handleRemoveLineItem(item.id)}
                              className="h-6 w-6 p-0 text-red-500 hover:bg-red-50 disabled:opacity-30"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* Financial Summary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-3 border rounded bg-muted/20">
              <div className="flex flex-col justify-center">
                <span className="text-[11px] text-muted-foreground mb-1">ยอดเงินสุทธิ (ตัวอักษร):</span>
                <strong className="text-slate-800 text-xs">
                  ( {thaiBahtText(calculatedCreateTotals.net)} )
                </strong>
              </div>

              <div className="space-y-1 text-right text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">ยอดเงินก่อนหักส่วนลด:</span>
                  <span className="font-mono">{formatCurrency(calculatedCreateTotals.subtotal)} บาท</span>
                </div>
                {calculatedCreateTotals.discountTotal > 0 && (
                  <div className="flex justify-between text-amber-700">
                    <span>ส่วนลดรวม:</span>
                    <span className="font-mono">- {formatCurrency(calculatedCreateTotals.discountTotal)} บาท</span>
                  </div>
                )}
                <div className="flex justify-between border-t pt-1 font-bold">
                  <span>ยอดเงินสุทธิคำสั่งซื้อ:</span>
                  <span className="font-mono text-emerald-700 text-sm">
                    {formatCurrency(calculatedCreateTotals.net)} บาท
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-between pt-2 border-t">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => {
                setCreateModalOpen(false)
                setEditingOrderNo(null)
              }}
            >
              ยกเลิก (Esc / F12)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="default"
              disabled={submittingOrder}
              onClick={handleSaveSalesOrder}
              className={cn(
                "h-7 text-xs px-3 text-white gap-1",
                editingOrderNo
                  ? "bg-amber-600 hover:bg-amber-700"
                  : "bg-blue-600 hover:bg-blue-700"
              )}
            >
              <Check className="h-3.5 w-3.5" />
              {submittingOrder
                ? "กำลังบันทึก..."
                : editingOrderNo
                ? "บันทึกการแก้ไข (F6 / Save)"
                : "บันทึกและเปิดใบคำสั่งซื้อ (F6)"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Customer F4 Search Dialog (SFLCNO) ─────────────────────────────────── */}
      <Dialog open={customerLookupOpen} onOpenChange={setCustomerLookupOpen}>
        <DialogContent showClose={false} className="max-w-2xl max-h-[80vh] overflow-y-auto p-4 bg-background border shadow-2xl">
          <DialogHeader className="pb-2 border-b">
            <DialogTitle className="text-sm font-semibold flex items-center justify-between">
              <span>ค้นหาและเลือกลูกค้า (Customer Lookup - F4)</span>
              <Badge className="font-mono text-xs">SFLCNO</Badge>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="ค้นหารหัส หรือชื่อลูกค้า..."
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                className="h-7 pl-8 text-xs bg-background"
                autoFocus
              />
            </div>

            <div className="border border-border rounded overflow-hidden max-h-[50vh] overflow-y-auto">
              <Table>
                <TableHeader className="bg-muted/70 sticky top-0">
                  <TableRow className="h-7 border-b">
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-24 font-mono">รหัสลูกค้า</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px]">ชื่อลูกค้า</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-16 text-right">เครดิต</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingCustomers ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-8 text-xs text-muted-foreground">
                        <RefreshCw className="h-4 w-4 animate-spin inline-block mr-1.5" />
                        กำลังค้นหาลูกค้า...
                      </TableCell>
                    </TableRow>
                  ) : filteredCustomers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-8 text-xs text-muted-foreground">
                        ไม่พบข้อมูลลูกค้า
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredCustomers.map((c) => (
                      <TableRow
                        key={c.customer_code}
                        className="h-8 border-b hover:bg-muted/50 cursor-pointer"
                        onClick={() => handleSelectCustomer(c)}
                      >
                        <TableCell className="h-8 py-1 px-2 font-mono font-bold text-blue-700">
                          {c.customer_code}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2 font-medium">
                          {c.customer_name}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2 text-right font-mono text-slate-600">
                          {c.credit_days} วัน
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t">
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setCustomerLookupOpen(false)}>
              ปิดหน้าต่าง (Esc)
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Product F4 Search Dialog (SFLPRD) ─────────────────────────────────── */}
      <Dialog open={productLookupOpen} onOpenChange={setProductLookupOpen}>
        <DialogContent showClose={false} className="max-w-2xl max-h-[80vh] overflow-y-auto p-4 bg-background border shadow-2xl">
          <DialogHeader className="pb-2 border-b">
            <DialogTitle className="text-sm font-semibold flex items-center justify-between">
              <span>ค้นหาและเลือกสินค้า (Product Item Lookup - F4)</span>
              <Badge className="font-mono text-xs">SFLPRD</Badge>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="ค้นหารหัส หรือชื่อสินค้า/รุ่นรถ..."
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                className="h-7 pl-8 text-xs bg-background"
                autoFocus
              />
            </div>

            <div className="border border-border rounded overflow-hidden max-h-[50vh] overflow-y-auto">
              <Table>
                <TableHeader className="bg-muted/70 sticky top-0">
                  <TableRow className="h-7 border-b">
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-28 font-mono">รหัสสินค้า</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px]">ชื่อสินค้า / รายการ</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-14 text-center font-mono">คลัง</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-24 text-right">ราคา/หน่วย</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingProducts ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-xs text-muted-foreground">
                        <RefreshCw className="h-4 w-4 animate-spin inline-block mr-1.5" />
                        กำลังค้นหาสินค้า...
                      </TableCell>
                    </TableRow>
                  ) : filteredProducts.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-xs text-muted-foreground">
                        ไม่พบข้อมูลสินค้า
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredProducts.map((p) => (
                      <TableRow
                        key={p.product_code}
                        className="h-8 border-b hover:bg-muted/50 cursor-pointer"
                        onClick={() => handleSelectProduct(p)}
                      >
                        <TableCell className="h-8 py-1 px-2 font-mono font-bold text-blue-700">
                          {p.product_code}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2 font-medium">
                          {p.product_name}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2 text-center font-mono text-slate-600">
                          {p.warehouse}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2 text-right font-mono text-slate-800 font-semibold">
                          {p.unit_price > 0 ? formatCurrency(p.unit_price) : "-"}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t">
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setProductLookupOpen(false)}>
              ปิดหน้าต่าง (Esc)
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
