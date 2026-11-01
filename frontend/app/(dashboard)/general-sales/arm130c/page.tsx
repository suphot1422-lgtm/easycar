"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search,
  RefreshCw,
  Printer,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Plus,
  FileText,
  Building2,
  Eye,
  Check,
  Truck,
  Edit3,
  Trash2,
  XCircle,
  PackageCheck,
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { formatCurrency, cn, thaiBahtText } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

const PAGE_SIZE = 10

interface DeliveryLineItem {
  id: string
  order_no: number
  seq_no: number
  product_code: string
  product_name: string
  color_code: string
  warehouse: string
  order_qty: number
  max_qty: number
  shipped_qty: number
  unit_price: number
  discount_pct: number
  carton_from: number
  carton_to: number
  package_qty: number
  net_weight: number
  gross_weight: number
  note: string
}

interface PendingSalesOrderItem {
  order_no: number
  seq_no: number
  product_code: string
  product_name: string
  color_code?: string
  order_qty: number
  balance_qty: number
  unit_price: number
  discount_pct?: number
  warehouse: string
  note?: string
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

function getTodayAS400Date(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export default function ARM130CPage() {
  const router = useRouter()

  // ── View Mode: Full-Width In-Page Switching ("list" <-> "form") ──
  const [viewMode, setViewMode] = useState<"list" | "form">("list")
  const [isEditMode, setIsEditMode] = useState(false)
  const [isReadOnly, setIsReadOnly] = useState(false)

  // ── Screen 1: List & 2-Row Filter State (APM130 Gold Standard) ──
  const [invoices, setInvoices] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [departmentFilter, setDepartmentFilter] = useState("ALL")
  const [docTypeFilter, setDocTypeFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [invStatusFilter, setInvStatusFilter] = useState("ALL") // ALL, EDITABLE, PAID, CANCELLED
  const [actionModeFilter, setActionModeFilter] = useState<"EDIT_VIEW" | "REPRINT" | "CANCEL">("EDIT_VIEW")
  const [searchQuery, setSearchQuery] = useState("")
  const [departments, setDepartments] = useState<{ code: string; name: string }[]>([
    { code: "62", name: "ฝ่ายขายทั่วไป" },
    { code: "01", name: "รถยนต์" },
    { code: "02", name: "อะไหล่" },
    { code: "03", name: "บริการรถเล็ก" },
    { code: "04", name: "รถใหญ่" },
    { code: "12", name: "แผนกรถใหม่" },
    { code: "19", name: "แผนกอะไหล่" },
    { code: "00", name: "ส่วนกลาง" },
  ])

  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number>(0)

  // ── Screen 2: Full-Width Form State (SCRN04 + OM2SFL + BIKST4 + SCRN08) ──
  const [editingDocNo, setEditingDocNo] = useState<string | null>(null)
  const [nextDocNoPreview, setNextDocNoPreview] = useState<string>("")
  const [submittingInvoice, setSubmittingInvoice] = useState(false)
  const [cancellingInvoice, setCancellingInvoice] = useState(false)

  const [formDocType, setFormDocType] = useState<"175" | "112" | "115">("175")
  const [formCompanyCode, setFormCompanyCode] = useState("99")
  const [formBranchCode, setFormBranchCode] = useState("00")
  const [formDepartment, setFormDepartment] = useState("62")
  const [formInvoiceDate, setFormInvoiceDate] = useState(getTodayAS400Date)
  const [formShipDate, setFormShipDate] = useState(getTodayAS400Date)
  const [formCustomerCode, setFormCustomerCode] = useState("")
  const [formCustomerName, setFormCustomerName] = useState("")
  const [formCustomerAddress, setFormCustomerAddress] = useState("")
  const [formPaymentType, setFormPaymentType] = useState("C")
  const [formCreditDays, setFormCreditDays] = useState(30)
  const [formDeliveryMethod, setFormDeliveryMethod] = useState("L")
  const [formSalesmanCode, setFormSalesmanCode] = useState("1001")
  const [formWarehouse, setFormWarehouse] = useState("MKS")
  const [formRefOrderNo, setFormRefOrderNo] = useState<number | null>(null)
  const [formRemarks, setFormRemarks] = useState("")
  const [formVatOverride, setFormVatOverride] = useState<string>("")
  const [formItems, setFormItems] = useState<DeliveryLineItem[]>([])

  // Pending Sales Orders Modal (AS/400 OM1SFL)
  const [soLookupOpen, setSoLookupOpen] = useState(false)
  const [pendingOrders, setPendingOrders] = useState<PendingSalesOrder[]>([])
  const [loadingPendingOrders, setLoadingPendingOrders] = useState(false)
  const [soSearchText, setSoSearchText] = useState("")

  // Customer Lookup Modal (F4)
  const [customerLookupOpen, setCustomerLookupOpen] = useState(false)
  const [customerSearch, setCustomerSearch] = useState("")
  const [customerList, setCustomerList] = useState<any[]>([])
  const [loadingCustomers, setLoadingCustomers] = useState(false)

  // Print Modal (ARM130P)
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null)
  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [modalLoading, setModalLoading] = useState(false)

  useEffect(() => {
    fetch("/api/v1/general-sales/lookups/departments")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (data && data.length > 0) setDepartments(data)
      })
      .catch(() => {})
  }, [])

  // Fetch SO-Referenced Invoices (source_mode=SO)
  const fetchInvoices = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/general-sales/invoices", window.location.origin)
      url.searchParams.set("limit", "500")
      url.searchParams.set("source_mode", "SO")
      if (filterCompany !== "ALL") url.searchParams.set("company_code", filterCompany)
      if (filterBranch !== "ALL") url.searchParams.set("branch_code", filterBranch)
      if (departmentFilter !== "ALL") url.searchParams.set("department_code", departmentFilter)
      if (docTypeFilter !== "ALL") url.searchParams.set("doc_type", docTypeFilter)
      if (invStatusFilter !== "ALL") url.searchParams.set("inv_status", invStatusFilter)
      if (searchQuery.trim()) url.searchParams.set("search", searchQuery.trim())
      if (dateFrom.trim()) url.searchParams.set("date_from", dateFrom.trim())
      if (dateTo.trim()) url.searchParams.set("date_to", dateTo.trim())

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch invoices")
      const data = await res.json()
      let list: any[] = data.items || []
      if (actionModeFilter === "CANCEL") {
        list = list.filter((it) => it.can_cancel)
      }
      setInvoices(list)
    } catch (err) {
      console.error(err)
      setInvoices([])
    } finally {
      setLoading(false)
    }
  }, [
    filterCompany,
    filterBranch,
    departmentFilter,
    docTypeFilter,
    invStatusFilter,
    actionModeFilter,
    searchQuery,
    dateFrom,
    dateTo,
  ])

  useEffect(() => {
    fetchInvoices()
  }, [fetchInvoices])

  useEffect(() => {
    setPage(1)
    setSelectedRowIndex(0)
  }, [
    filterCompany,
    filterBranch,
    departmentFilter,
    docTypeFilter,
    invStatusFilter,
    actionModeFilter,
    searchQuery,
    dateFrom,
    dateTo,
  ])

  const fetchNextDocNo = useCallback(async (cmp: string, brn: string, dcd: string, dt: string) => {
    try {
      const url = `/api/v1/general-sales/next-doc-no?company_code=${encodeURIComponent(cmp)}&branch_code=${encodeURIComponent(brn)}&doc_code=${encodeURIComponent(dcd)}&doc_date=${encodeURIComponent(dt)}`
      const res = await fetch(url)
      if (res.ok) {
        const data = await res.json()
        setNextDocNoPreview(String(data.next_doc_no || ""))
      }
    } catch {}
  }, [])

  // Pagination
  const totalPages = Math.max(1, Math.ceil(invoices.length / PAGE_SIZE))
  const paginatedInvoices = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return invoices.slice(start, start + PAGE_SIZE)
  }, [invoices, page])

  useEffect(() => {
    if (paginatedInvoices.length > 0 && selectedRowIndex >= paginatedInvoices.length) {
      setSelectedRowIndex(0)
    }
  }, [paginatedInvoices, selectedRowIndex])

  const selectedInvoiceRow = useMemo(() => {
    if (paginatedInvoices.length === 0) return null
    return paginatedInvoices[selectedRowIndex] || paginatedInvoices[0]
  }, [paginatedInvoices, selectedRowIndex])

  const totalAmountSum = useMemo(() => {
    return invoices.reduce((sum, inv) => sum + (Number(inv.total_amount) || 0), 0)
  }, [invoices])

  // Fetch Pending Sales Orders (OM1SFL)
  const handleOpenPendingSOLookup = async (custCode?: string) => {
    if (isReadOnly) return
    setSoLookupOpen(true)
    setLoadingPendingOrders(true)
    try {
      const url = new URL("/api/v1/general-sales/orders/pending-delivery", window.location.origin)
      url.searchParams.set("limit", "100")
      const targetCust = custCode !== undefined ? custCode : formCustomerCode
      if (targetCust && targetCust.trim()) {
        url.searchParams.set("customer_code", targetCust.trim())
      }
      const res = await fetch(url.toString())
      if (res.ok) {
        const data = await res.json()
        setPendingOrders(data || [])
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingPendingOrders(false)
    }
  }

  // Select a Pending Sales Order from OM1SFL to populate Form
  const handleSelectPendingOrder = (po: PendingSalesOrder) => {
    setFormCustomerCode(po.customer_code)
    setFormCustomerName(po.customer_name)
    setFormCreditDays(po.credit_days || 30)
    setFormDepartment(po.department_code || "62")
    setFormDeliveryMethod(po.delivery_method || "L")
    setFormRefOrderNo(po.order_no)

    const mappedLines: DeliveryLineItem[] = (po.items || []).map((it, idx) => ({
      id: `${po.order_no}-${it.seq_no}-${Date.now()}-${idx}`,
      order_no: po.order_no,
      seq_no: it.seq_no,
      product_code: it.product_code,
      product_name: it.product_name,
      color_code: it.color_code || "",
      warehouse: it.warehouse || "MKS",
      order_qty: Number(it.order_qty) || 1,
      max_qty: Number(it.balance_qty) || 1,
      shipped_qty: Number(it.balance_qty) || 1,
      unit_price: Number(it.unit_price) || 0,
      discount_pct: Number(it.discount_pct) || 0,
      carton_from: 1,
      carton_to: 1,
      package_qty: 1,
      net_weight: 0,
      gross_weight: 0,
      note: it.note || "",
    }))
    setFormItems(mappedLines)
    setSoLookupOpen(false)
  }

  // Open New Delivery / Tax Invoice Form (F1)
  const handleOpenNewDelivery = async () => {
    const today = getTodayAS400Date()
    setIsEditMode(false)
    setIsReadOnly(false)
    setEditingDocNo(null)
    setFormDocType("175")
    setFormCompanyCode("99")
    setFormBranchCode("00")
    setFormDepartment("62")
    setFormInvoiceDate(today)
    setFormShipDate(today)
    setFormCustomerCode("")
    setFormCustomerName("")
    setFormCustomerAddress("")
    setFormPaymentType("C")
    setFormCreditDays(30)
    setFormDeliveryMethod("L")
    setFormSalesmanCode("1001")
    setFormWarehouse("MKS")
    setFormRefOrderNo(null)
    setFormRemarks("")
    setFormVatOverride("")
    setFormItems([])
    await fetchNextDocNo("99", "00", "175", today)
    setViewMode("form")
  }

  // Open Existing Delivery / Tax Invoice Form (Double-Click or Action Button)
  const handleOpenInvoiceForm = async (docNo: string) => {
    try {
      const res = await fetch(`/api/v1/general-sales/invoices/${encodeURIComponent(docNo)}`)
      if (!res.ok) throw new Error("Failed to load invoice details")
      const data = await res.json()
      const h = data.header || {}
      const canEditDoc = Boolean(data.can_edit)

      setIsEditMode(true)
      setIsReadOnly(!canEditDoc)
      setEditingDocNo(String(h.DNOAM1 || docNo))
      setNextDocNoPreview(String(h.DNOAM1 || docNo))
      setFormDocType(((h.DCDAM1 || "175").trim() as any) || "175")
      setFormCompanyCode((h.CMPAM1 || "99").trim())
      setFormBranchCode((h.BRNAM1 || "00").trim())
      setFormDepartment((h.DEPAM1 || "62").trim())
      setFormInvoiceDate(h.doc_date_formatted || getTodayAS400Date())
      setFormShipDate(h.due_date_formatted || h.doc_date_formatted || getTodayAS400Date())
      setFormCustomerCode((h.CNOAM1 || "").trim())
      setFormCustomerName(h.customer_name || "")
      setFormCustomerAddress(
        [h.customer_address1, h.customer_address2].filter(Boolean).join(" ")
      )
      setFormCreditDays(Number(h.CRTAM1) || 30)
      setFormRefOrderNo(h.ORDAM1 ? Number(h.ORDAM1) : null)
      setFormRemarks(h.remarks || "")
      setFormVatOverride(data.vat_amount !== undefined ? String(data.vat_amount) : "")

      const loadedItems: DeliveryLineItem[] = (data.items || []).map((it: any, idx: number) => ({
        id: `item-${idx + 1}-${Date.now()}`,
        order_no: Number(it.ref_order_no || h.ORDAM1 || 0),
        seq_no: Number(it.seq_no || idx + 1),
        product_code: it.product_code || "",
        product_name: it.product_name || "",
        color_code: it.color_code || "",
        warehouse: it.warehouse || "MKS",
        order_qty: Number(it.shipped_qty) || 1,
        max_qty: Number(it.shipped_qty) || 9999,
        shipped_qty: Number(it.shipped_qty) || 1,
        unit_price: Number(it.unit_price) || 0,
        discount_pct: Number(it.discount_pct) || 0,
        carton_from: Number(it.carton_from) || 0,
        carton_to: Number(it.carton_to) || 0,
        package_qty: Number(it.package_qty) || 0,
        net_weight: Number(it.net_weight) || 0,
        gross_weight: Number(it.gross_weight) || 0,
        note: it.note || "",
      }))
      setFormItems(loadedItems)
      setSelectedInvoice(data)
      setViewMode("form")
    } catch (e: any) {
      console.error(e)
      alert(`ไม่สามารถดึงข้อมูลใบส่งของ/ใบกำกับภาษีได้: ${e.message}`)
    }
  }

  // Open Print Preview Modal (ARM130P)
  const handleOpenPrintPreview = async (docNo: string) => {
    setModalLoading(true)
    setPrintModalOpen(true)
    try {
      const res = await fetch(`/api/v1/general-sales/invoices/${encodeURIComponent(docNo)}`)
      if (res.ok) {
        const data = await res.json()
        setSelectedInvoice(data)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setModalLoading(false)
    }
  }

  // Update Line Item
  const handleUpdateLine = (id: string, field: keyof DeliveryLineItem, val: any) => {
    if (isReadOnly) return
    setFormItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it
        if (field === "shipped_qty") {
          const clamped = Math.max(0.01, Math.min(Number(val) || 0, it.max_qty || 99999))
          return { ...it, shipped_qty: clamped }
        }
        return { ...it, [field]: val }
      })
    )
  }

  const handleRemoveLine = (id: string) => {
    if (isReadOnly) return
    setFormItems((prev) => prev.filter((it) => it.id !== id))
  }

  // Totals
  const formTotals = useMemo(() => {
    let gross = 0
    let disc = 0
    formItems.forEach((it) => {
      const g = (Number(it.shipped_qty) || 0) * (Number(it.unit_price) || 0)
      const d = g * ((Number(it.discount_pct) || 0) / 100)
      gross += g
      disc += d
    })
    const beforeVat = Math.round(Math.max(0, gross - disc) * 100) / 100
    const autoVat = formDocType === "115" ? 0 : Math.round(beforeVat * 0.07 * 100) / 100
    const vat =
      formVatOverride.trim() !== "" && !isNaN(Number(formVatOverride))
        ? Math.round(Number(formVatOverride) * 100) / 100
        : autoVat
    const grandTotal = Math.round((beforeVat + vat) * 100) / 100
    return { beforeVat, disc, vat, grandTotal }
  }, [formItems, formDocType, formVatOverride])

  // Save Delivery / Tax Invoice
  const handleSaveInvoice = async () => {
    if (isReadOnly) return
    if (!formCustomerCode.trim()) {
      alert("กรุณาระบุรหัสลูกค้า หรือกดดึงใบสั่งขายค้างส่ง (F4)")
      return
    }
    if (formItems.length === 0) {
      alert("กรุณาเลือกรายการสินค้าจากใบสั่งขายค้างส่งอย่างน้อย 1 รายการ")
      return
    }

    setSubmittingInvoice(true)
    try {
      const payload = {
        doc_type: formDocType,
        company_code: formCompanyCode,
        branch_code: formBranchCode,
        customer_code: formCustomerCode.trim(),
        invoice_date: formInvoiceDate,
        ship_date: formShipDate || formInvoiceDate,
        payment_type: formPaymentType,
        credit_days: Number(formCreditDays) || 30,
        department_code: formDepartment,
        salesman_code: formSalesmanCode,
        delivery_method: formDeliveryMethod,
        warehouse: formWarehouse,
        order_no: formRefOrderNo || formItems[0]?.order_no || undefined,
        vat_status: formDocType === "115" ? "N" : "Y",
        vat_included: formDocType === "115" ? "N" : "E",
        vat_override:
          formVatOverride.trim() !== "" && !isNaN(Number(formVatOverride))
            ? Number(formVatOverride)
            : undefined,
        remarks: formRemarks.trim() || undefined,
        items: formItems.map((it, idx) => ({
          order_no: it.order_no || formRefOrderNo || undefined,
          seq_no: it.seq_no || idx + 1,
          product_code: it.product_code,
          color_code: it.color_code || undefined,
          warehouse: it.warehouse || "MKS",
          order_qty: it.order_qty,
          shipped_qty: Number(it.shipped_qty) || 1,
          unit_price: Number(it.unit_price) || 0,
          discount_pct: Number(it.discount_pct) || 0,
          carton_from: Number(it.carton_from) || 0,
          carton_to: Number(it.carton_to) || 0,
          package_qty: Number(it.package_qty) || 0,
          net_weight: Number(it.net_weight) || 0,
          gross_weight: Number(it.gross_weight) || 0,
          note: it.note || undefined,
        })),
        user_id: "Admin",
      }

      let res: Response
      if (isEditMode && editingDocNo) {
        res = await fetch(`/api/v1/general-sales/invoices/${encodeURIComponent(editingDocNo)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      } else {
        res = await fetch("/api/v1/general-sales/invoices", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || "ไม่สามารถบันทึกใบส่งของ/ใบกำกับภาษีได้")
      }

      const resData = await res.json()
      const savedDocNo = editingDocNo || resData.doc_no
      await fetchInvoices()
      setViewMode("list")
      if (savedDocNo) {
        await handleOpenPrintPreview(String(savedDocNo))
      }
    } catch (e: any) {
      alert(`เกิดข้อผิดพลาด: ${e.message}`)
    } finally {
      setSubmittingInvoice(false)
    }
  }

  // Cancel Invoice (AS/400 CHKORD 8-Table Reversal restoring BO1OM1)
  const handleCancelInvoice = async () => {
    if (!editingDocNo) return
    if (
      !confirm(
        `ยืนยันการยกเลิกใบส่งของ/ใบกำกับภาษีเลขที่ ${editingDocNo} และคืนยอดค้างส่ง (BO1OM1) กลับเข้าใบสั่งขายหรือไม่?`
      )
    )
      return

    setCancellingInvoice(true)
    try {
      const res = await fetch(
        `/api/v1/general-sales/invoices/${encodeURIComponent(editingDocNo)}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cancelled_by: "Admin",
            reason: "ยกเลิกใบส่งของและคืนยอด SO (ARM130C)",
          }),
        }
      )
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || "ไม่สามารถยกเลิกเอกสารได้")
      }
      await fetchInvoices()
      setViewMode("list")
      alert(`ยกเลิกใบส่งของ/ใบกำกับภาษีเลขที่ ${editingDocNo} และคืนยอดค้างส่งในใบสั่งขายเรียบร้อยแล้ว`)
    } catch (e: any) {
      alert(`เกิดข้อผิดพลาด: ${e.message}`)
    } finally {
      setCancellingInvoice(false)
    }
  }

  // Customer Lookup
  const handleOpenCustomerModal = async () => {
    if (isReadOnly) return
    setCustomerLookupOpen(true)
    setLoadingCustomers(true)
    try {
      const res = await fetch("/api/v1/general-sales/lookups/customers?limit=150")
      if (res.ok) {
        const data = await res.json()
        setCustomerList(data || [])
      }
    } catch {} finally {
      setLoadingCustomers(false)
    }
  }

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (soLookupOpen) setSoLookupOpen(false)
        else if (customerLookupOpen) setCustomerLookupOpen(false)
        else if (printModalOpen) setPrintModalOpen(false)
        else if (viewMode === "form") setViewMode("list")
        else router.push("/general-sales")
        return
      }
      if (e.key === "Escape") {
        if (soLookupOpen) setSoLookupOpen(false)
        else if (customerLookupOpen) setCustomerLookupOpen(false)
        else if (printModalOpen) setPrintModalOpen(false)
        else if (viewMode === "form") setViewMode("list")
        return
      }
      if (soLookupOpen || customerLookupOpen || printModalOpen) return

      if (viewMode === "form") {
        if (e.key === "F4" && !isReadOnly) {
          e.preventDefault()
          handleOpenPendingSOLookup()
        }
        return
      }

      if (e.key === "F1" || e.key === "F6") {
        e.preventDefault()
        handleOpenNewDelivery()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchInvoices()
      } else if (e.key === "ArrowDown") {
        e.preventDefault()
        setSelectedRowIndex((prev) =>
          prev < paginatedInvoices.length - 1 ? prev + 1 : prev
        )
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setSelectedRowIndex((prev) => (prev > 0 ? prev - 1 : 0))
      } else if (e.key === "Enter" && selectedInvoiceRow) {
        const tag = (e.target as HTMLElement)?.tagName
        if (tag !== "INPUT" && tag !== "SELECT") {
          e.preventDefault()
          handleOpenInvoiceForm(selectedInvoiceRow.doc_no)
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    viewMode,
    isReadOnly,
    soLookupOpen,
    customerLookupOpen,
    printModalOpen,
    paginatedInvoices,
    selectedInvoiceRow,
    fetchInvoices,
    router,
  ])

  const filteredPendingOrders = useMemo(() => {
    if (!soSearchText.trim()) return pendingOrders
    const q = soSearchText.trim().toLowerCase()
    return pendingOrders.filter(
      (po) =>
        String(po.order_no).includes(q) ||
        po.customer_code.toLowerCase().includes(q) ||
        po.customer_name.toLowerCase().includes(q)
    )
  }, [pendingOrders, soSearchText])

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-background text-slate-800 dark:text-slate-200 overflow-hidden select-none">
      {/* ========================================================================= */}
      {/* SCREEN 1: บันทึกและพิมพ์ใบส่งของ/ใบกำกับอ้างใบสั่งซื้อ (List View)            */}
      {/* ========================================================================= */}
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          {/* Top Title Banner */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-red-600/10 text-red-600 rounded">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground tracking-tight">
                    บันทึกและพิมพ์ใบส่งของ/ใบกำกับอ้างใบคำสั่งซื้อ (ARM130C — Process SO Delivery Note & Tax Invoice)
                  </span>
                  <Badge
                    variant="outline"
                    className="font-mono text-[10px] text-red-600 bg-red-500/10 border-red-500/30"
                  >
                    ARM130C
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{invoices.length}</strong> รายการ · ยอดเงินรวมทั้งสิ้น{" "}
                  <strong className="font-mono text-foreground">{formatCurrency(totalAmountSum)}</strong> บาท
                </div>
              </div>
            </div>

            {/* Quick-Filter AR Status Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: "ALL", label: "ทั้งหมด" },
                { key: "EDITABLE", label: "แก้ไข/ยกเลิกได้" },
                { key: "PAID", label: "รับชำระแล้ว (ล็อก)" },
                { key: "CANCELLED", label: "ยกเลิกแล้ว" },
              ].map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setInvStatusFilter(pill.key)}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer",
                    invStatusFilter === pill.key
                      ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                      : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-blue-50 hover:text-blue-700"
                  )}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {/* 2-Row Filter Panel (APM130 Gold Standard) */}
          <div className="bg-card border-b border-border p-2.5 text-xs shrink-0">
            {/* Row 1: บริษัท, สาขา, แผนก, ประเภทใบส่งของ */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 mb-2">
              <div className="flex items-center gap-2">
                <span className="w-16 font-medium text-muted-foreground text-right shrink-0">บริษัท</span>
                <select
                  value={filterCompany}
                  onChange={(e) => setFilterCompany(e.target.value)}
                  className="flex-1 h-7 bg-background border border-border rounded px-2 text-xs text-foreground"
                >
                  <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
                  <option value="ALL">ทุกบริษัท (ALL)</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">สาขา</span>
                <select
                  value={filterBranch}
                  onChange={(e) => setFilterBranch(e.target.value)}
                  className="flex-1 h-7 bg-background border border-border rounded px-2 text-xs text-foreground"
                >
                  <option value="00">00 — สำนักงานใหญ่</option>
                  <option value="ALL">ทุกสาขา (ALL)</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">แผนก</span>
                <select
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  className="flex-1 h-7 bg-background border border-border rounded px-2 text-xs text-foreground"
                >
                  <option value="ALL">ทุกแผนก (ALL)</option>
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="w-20 font-medium text-muted-foreground text-right shrink-0">ประเภทส่งของ</span>
                <select
                  value={docTypeFilter}
                  onChange={(e) => setDocTypeFilter(e.target.value)}
                  className="flex-1 h-7 bg-background border border-border rounded px-2 text-xs text-foreground"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="175">175 — ใบกำกับภาษี/ใบส่งของ</option>
                  <option value="112">112 — ใบส่งของอ้างใบสั่งขาย</option>
                  <option value="115">115 — ใบส่งสินค้า</option>
                </select>
              </div>
            </div>

            {/* Row 2: ช่วงวันที่ส่งของ, สถานะรับชำระ/แก้ไข (AR Status), การจัดการ (Action Mode), ค้นหาในตาราง */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 border-t border-border">
              <div className="flex items-center gap-2 shrink-0">
                <span className="w-20 font-medium text-muted-foreground text-right shrink-0">ช่วงวันที่ส่ง</span>
                <div className="w-28">
                  <AS400DatePicker value={dateFrom} onChange={setDateFrom} className="w-full text-xs h-7" />
                </div>
                <span className="text-muted-foreground shrink-0">ถึง</span>
                <div className="w-28">
                  <AS400DatePicker value={dateTo} onChange={setDateTo} className="w-full text-xs h-7" />
                </div>
              </div>

              {/* Dual Filter 1: สถานะรับชำระ/แก้ไข */}
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs">
                  สถานะรับชำระ/แก้ไข:
                </span>
                <select
                  value={invStatusFilter}
                  onChange={(e) => setInvStatusFilter(e.target.value)}
                  className="h-7 bg-white dark:bg-slate-900 border border-slate-300 rounded px-2 text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  <option value="ALL">ทั้งหมด (All)</option>
                  <option value="EDITABLE">ยังไม่รับชำระ (แก้ไข/ยกเลิกได้)</option>
                  <option value="PAID">รับชำระ/ตัดยอดแล้ว (ล็อก)</option>
                  <option value="CANCELLED">ยกเลิกแล้ว</option>
                </select>
              </div>

              {/* Dual Filter 2: การจัดการ */}
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs">การจัดการ:</span>
                <select
                  value={actionModeFilter}
                  onChange={(e) =>
                    setActionModeFilter(e.target.value as "EDIT_VIEW" | "REPRINT" | "CANCEL")
                  }
                  className="h-7 bg-white dark:bg-slate-900 border border-blue-400 rounded px-2 text-xs font-bold text-slate-900 dark:text-slate-100"
                >
                  <option value="EDIT_VIEW">แก้ไข / ดูข้อมูล</option>
                  <option value="REPRINT">พิมพ์ซ้ำ</option>
                  <option value="CANCEL">ยกเลิก (F4)</option>
                </select>
              </div>

              <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                <span className="font-medium text-muted-foreground shrink-0">ค้นหาในตาราง</span>
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-7 pl-8 text-xs bg-background"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Subfile Table Container */}
          <div className="flex-1 overflow-auto min-h-0">
            <Table className="text-xs border-collapse">
              <TableHeader className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-800/95 backdrop-blur-xs border-b">
                <TableRow className="h-8 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-semibold">#</TableHead>
                  <TableHead className="w-20 text-center font-semibold">สถานะ</TableHead>
                  <TableHead className="w-28 text-center font-semibold">ประเภทใบส่ง</TableHead>
                  <TableHead className="w-28 text-center font-semibold">เลขที่ใบส่งของ</TableHead>
                  <TableHead className="w-20 text-center font-semibold">วันที่ส่งของ</TableHead>
                  <TableHead className="w-24 text-center font-semibold">เลขที่ SO</TableHead>
                  <TableHead className="w-24 text-center font-semibold">รหัสลูกค้า</TableHead>
                  <TableHead className="font-semibold">ชื่อลูกค้า / ลูกหนี้</TableHead>
                  <TableHead className="w-32 text-center font-semibold">สถานะรับชำระ</TableHead>
                  <TableHead className="w-28 text-right font-semibold">ก่อนภาษี</TableHead>
                  <TableHead className="w-28 text-right font-semibold">หลังภาษี</TableHead>
                  <TableHead className="w-28 text-center font-semibold">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={12} className="text-center py-16 text-xs text-muted-foreground">
                      <RefreshCw className="h-4 w-4 animate-spin inline-block mr-1.5" />
                      กำลังโหลดข้อมูลใบส่งของอ้างใบคำสั่งซื้อ...
                    </TableCell>
                  </TableRow>
                ) : paginatedInvoices.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="text-center py-16 text-xs text-muted-foreground">
                      ไม่พบรายการใบส่งของอ้างใบคำสั่งซื้อตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedInvoices.map((inv, idx) => {
                    const globalIdx = (page - 1) * PAGE_SIZE + idx + 1
                    const isSelected = selectedRowIndex === idx
                    const isCancelled = inv.status === "I" || inv.status === "C"
                    const beforeVat = Number(inv.before_vat ?? inv.total_amount / 1.07) || 0
                    const afterVat = Number(inv.total_amount) || 0

                    return (
                      <TableRow
                        key={`${inv.doc_no}-${idx}`}
                        onClick={() => setSelectedRowIndex(idx)}
                        onDoubleClick={() => handleOpenInvoiceForm(inv.doc_no)}
                        title="ดับเบิลคลิกแถวเพื่อดูหรือแก้ไขข้อมูลใบส่งของ/ใบกำกับภาษี"
                        className={cn(
                          "h-10 border-b border-border/50 cursor-pointer transition-colors",
                          isSelected
                            ? "bg-blue-50/80 dark:bg-blue-950/30 font-medium"
                            : "hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                        )}
                      >
                        <TableCell className="text-center font-mono text-muted-foreground">
                          {globalIdx}
                        </TableCell>

                        {/* Column #2: สถานะ (ปกติ / ยกเลิก) */}
                        <TableCell className="text-center">
                          {isCancelled ? (
                            <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ยกเลิก
                            </span>
                          ) : (
                            <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ปกติ
                            </span>
                          )}
                        </TableCell>

                        <TableCell className="text-center">
                          <span className="px-2 py-0.5 rounded border border-purple-200 bg-purple-50 text-purple-700 text-[10px] font-medium">
                            ส่งตาม SO ({inv.doc_code || "112"})
                          </span>
                        </TableCell>

                        <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                          {inv.doc_no}
                        </TableCell>

                        <TableCell className="text-center font-mono">
                          {inv.doc_date_formatted || "-"}
                        </TableCell>

                        <TableCell className="text-center font-mono font-bold text-slate-900 dark:text-slate-100">
                          {inv.order_no || inv.ref_order_no || "-"}
                        </TableCell>

                        <TableCell className="text-center font-mono text-slate-600">
                          {inv.customer_code}
                        </TableCell>

                        <TableCell className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[240px]">
                          {inv.customer_name}
                        </TableCell>

                        <TableCell className="text-center">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded text-[10px] font-semibold border",
                              inv.can_edit
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : isCancelled
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : "bg-amber-50 text-amber-800 border-amber-300"
                            )}
                          >
                            {inv.inv_status_label || (inv.can_edit ? "แก้ไข/ยกเลิกได้" : "รับชำระ/ตัดยอดแล้ว")}
                          </span>
                        </TableCell>

                        <TableCell className="text-right font-mono text-slate-700 dark:text-slate-300">
                          {formatCurrency(beforeVat)}
                        </TableCell>

                        <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                          {formatCurrency(afterVat)}
                        </TableCell>

                        <TableCell className="text-center">
                          {actionModeFilter === "REPRINT" ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenPrintPreview(inv.doc_no)
                              }}
                              className="h-6 px-2.5 text-[11px] gap-1 border-blue-300 text-blue-700 hover:bg-blue-50"
                            >
                              <Printer className="w-3 h-3" /> พิมพ์ซ้ำ
                            </Button>
                          ) : actionModeFilter === "CANCEL" ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenInvoiceForm(inv.doc_no)
                              }}
                              className="h-6 px-2.5 text-[11px] gap-1 border-red-300 text-red-700 hover:bg-red-50"
                            >
                              <XCircle className="w-3 h-3" /> ยกเลิก
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenInvoiceForm(inv.doc_no)
                              }}
                              className={cn(
                                "h-6 px-2.5 text-[11px] gap-1",
                                inv.can_edit
                                  ? "border-blue-300 text-blue-700 hover:bg-blue-50"
                                  : "border-slate-300 text-slate-600"
                              )}
                            >
                              {inv.can_edit ? (
                                <>
                                  <Edit3 className="w-3 h-3" /> แก้ไข
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3 h-3" /> ดูข้อมูล
                                </>
                              )}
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

          {/* Bottom Bar (APM130 Gold Standard) */}
          <div className="border-t bg-muted/5 shrink-0">
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
              <span className="text-muted-foreground">
                ทั้งหมด: <strong className="text-foreground font-mono">{invoices.length}</strong> รายการ (แสดงหน้าละ{" "}
                {PAGE_SIZE} แถว) · ยอดเงินรวมทั้งสิ้น{" "}
                <strong className="text-slate-800 dark:text-slate-200 font-mono">
                  {formatCurrency(totalAmountSum)}
                </strong>{" "}
                บาท
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-muted-foreground font-mono">
                  หน้า {page} / {totalPages}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-6 w-6 p-0"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="h-6 w-6 p-0"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 px-3 py-2">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={handleOpenNewDelivery}
                  className="h-7 text-[11px] px-3 bg-blue-600 hover:bg-blue-700 text-white font-medium"
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> เพิ่มรายการ (F1)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!selectedInvoiceRow}
                  onClick={() => selectedInvoiceRow && handleOpenInvoiceForm(selectedInvoiceRow.doc_no)}
                  className="h-7 text-[11px] px-2.5 border-slate-300"
                >
                  <Eye className="mr-1 h-3.5 w-3.5" /> แก้ไข/ดูรายละเอียด (F5)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!selectedInvoiceRow}
                  onClick={() => selectedInvoiceRow && handleOpenPrintPreview(selectedInvoiceRow.doc_no)}
                  className="h-7 text-[11px] px-2.5 border-slate-300"
                >
                  <Printer className="mr-1 h-3.5 w-3.5" /> พิมพ์เอกสาร (PDF)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchInvoices}
                  className="h-7 text-[11px] px-2.5 border-slate-300"
                >
                  <RefreshCw className="mr-1 h-3.5 w-3.5" /> รีเฟรช (F5)
                </Button>
                <span className="text-[11px] text-muted-foreground hidden lg:inline">
                  (ดับเบิลคลิกแถวในตารางเพื่อดูรายละเอียด)
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push("/general-sales")}
                className="h-7 text-xs bg-slate-100 hover:bg-slate-200 border-slate-300"
              >
                <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SCREEN 2: ฟอร์มบันทึกใบส่งของ/ใบกำกับอ้างใบคำสั่งซื้อ (Full-Width Form View)   */}
      {/* ========================================================================= */}
      {viewMode === "form" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          {/* Form Title Bar */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isReadOnly
                  ? `ดูรายละเอียดใบส่งของ/ใบกำกับอ้าง SO #${editingDocNo}`
                  : isEditMode && editingDocNo
                  ? `แก้ไขใบส่งของ/ใบกำกับอ้าง SO #${editingDocNo}`
                  : "ออกใบส่งของ/ใบกำกับภาษีอ้างใบคำสั่งซื้อใหม่ (SO Delivery Entry)"}
              </span>
              <span className="text-xs text-slate-500 font-mono">[ARM130C]</span>
              {isReadOnly && (
                <Badge
                  variant="outline"
                  className="text-[11px] font-bold text-red-700 bg-red-50 border-red-300"
                >
                  รับชำระแล้ว / แก้ไขไม่ได้ (No Active)
                </Badge>
              )}
            </div>

            {!isEditMode && (
              <Button
                size="sm"
                onClick={() => handleOpenPendingSOLookup()}
                className="h-7 text-xs px-3 bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 font-semibold"
              >
                <PackageCheck className="w-3.5 h-3.5" /> ดึงใบสั่งขายค้างส่ง (OM1SFL - F4)
              </Button>
            )}
          </div>

          {/* Card 1: ข้อมูลหัวเอกสารใบส่งของ/ใบกำกับ (SCRN04) */}
          <div className="px-3 sm:px-4 pt-2 pb-1 shrink-0">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between pb-1.5 border-b border-slate-200 dark:border-slate-800">
                <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-blue-600" />
                  <span>1. ข้อมูลหัวเอกสารใบส่งของ/ใบกำกับอ้างใบสั่งซื้อ (SCRN04)</span>
                </div>
                {formRefOrderNo && (
                  <Badge className="bg-blue-600 text-white font-mono text-xs">
                    อ้างอิงใบสั่งขาย SO #{formRefOrderNo}
                  </Badge>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5">
                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">ประเภทเอกสาร</label>
                  <select
                    value={formDocType}
                    disabled={isReadOnly || isEditMode}
                    onChange={(e) => {
                      const dcd = e.target.value as "175" | "112" | "115"
                      setFormDocType(dcd)
                      if (!isEditMode) fetchNextDocNo(formCompanyCode, formBranchCode, dcd, formInvoiceDate)
                    }}
                    className="h-7 bg-white dark:bg-slate-800 border border-slate-300 rounded px-2 text-xs font-semibold"
                  >
                    <option value="175">175 — ใบกำกับภาษี/ใบส่งของ</option>
                    <option value="112">112 — ใบส่งของอ้างใบสั่งขาย</option>
                    <option value="115">115 — ใบส่งสินค้าชั่วคราว</option>
                  </select>
                </div>

                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">รหัสบริษัท</label>
                  <Input
                    disabled
                    value="99 — บ.ระยองอีซูซุเซลส์ จก."
                    className="h-7 text-xs bg-slate-50 text-slate-900 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">รหัสสาขา</label>
                  <Input
                    disabled
                    value="00 — สำนักงานใหญ่"
                    className="h-7 text-xs bg-slate-50 text-slate-900 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">แผนก</label>
                  <select
                    value={formDepartment}
                    disabled={isReadOnly}
                    onChange={(e) => setFormDepartment(e.target.value)}
                    className="h-7 bg-white dark:bg-slate-800 border border-slate-300 rounded px-2 text-xs"
                  >
                    {departments.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">เลขที่ใบส่งของ</label>
                  <Input
                    disabled
                    value={editingDocNo || nextDocNoPreview || "(รันเลขอัตโนมัติ)"}
                    className="h-7 text-xs font-mono font-bold text-red-700 bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">วันที่ส่งของ (DD/MM/YY)</label>
                  <AS400DatePicker
                    value={formInvoiceDate}
                    disabled={isReadOnly}
                    onChange={(v) => {
                      setFormInvoiceDate(v)
                      if (!isEditMode) fetchNextDocNo(formCompanyCode, formBranchCode, formDocType, v)
                    }}
                    className="text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5 items-end">
                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <div className="flex items-center justify-between">
                    <label className="font-medium text-slate-600">
                      รหัสลูกค้า / ชื่อลูกค้า <span className="text-rose-500">*</span>
                    </label>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={handleOpenCustomerModal}
                        className="text-[11px] text-blue-600 hover:underline font-semibold"
                      >
                        ค้นหาลูกค้า (F2)
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    <Input
                      maxLength={7}
                      disabled={isReadOnly}
                      value={formCustomerCode}
                      onChange={(e) => setFormCustomerCode(e.target.value.toUpperCase())}
                      className="h-7 w-28 text-xs font-mono font-bold uppercase"
                    />
                    <Input
                      disabled
                      value={formCustomerName}
                      className="h-7 flex-1 text-xs font-bold text-red-700 bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">อ้างอิงใบสั่งขาย (SO#)</label>
                  <div className="flex gap-1">
                    <Input
                      disabled
                      value={formRefOrderNo || ""}
                      className="h-7 text-xs font-mono font-bold text-red-700 bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                    {!isReadOnly && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenPendingSOLookup()}
                        className="h-7 px-2 text-xs border-indigo-300 text-indigo-700 hover:bg-indigo-50 font-semibold"
                        title="เลือกใบสั่งขายค้างส่ง (F4)"
                      >
                        F4
                      </Button>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">เครดิตเทอม (วัน)</label>
                  <Input
                    type="number"
                    disabled={isReadOnly}
                    value={formCreditDays}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setFormCreditDays(parseInt(e.target.value) || 0)}
                    className="h-7 text-xs font-mono text-right"
                  />
                </div>

                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600">หมายเหตุการจัดส่ง (RE1#4)</label>
                  <Input
                    maxLength={30}
                    disabled={isReadOnly}
                    value={formRemarks}
                    onChange={(e) => setFormRemarks(e.target.value)}
                    className="h-7 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: รายการสินค้าตัดส่งตามใบสั่งขาย & หีบห่อ (OM2SFL + BIKST4) */}
          <div className="flex-1 min-h-0 flex flex-col px-3 sm:px-4 pb-2">
            <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs overflow-hidden">
              <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800 border-b flex items-center justify-between text-xs shrink-0">
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-blue-600" />
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    2. รายการสินค้าที่ตัดส่งจากใบสั่งขาย และข้อมูลหีบห่อ (OM2SFL & BIKST4)
                  </span>
                  <Badge variant="outline" className="font-mono text-xs">
                    {formItems.length} รายการ
                  </Badge>
                </div>
                {!isReadOnly && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleOpenPendingSOLookup()}
                    className="h-7 text-xs px-3 bg-indigo-600 hover:bg-indigo-700 text-white gap-1"
                  >
                    <PackageCheck className="w-3.5 h-3.5" /> เลือกดึงรายการจากใบสั่งขายค้างส่ง (F4)
                  </Button>
                )}
              </div>

              <div className="flex-1 overflow-auto min-h-0">
                <Table className="text-xs border-collapse">
                  <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b">
                    <TableRow className="h-8 hover:bg-transparent">
                      <TableHead className="w-10 text-center font-semibold">#</TableHead>
                      <TableHead className="w-24 text-center font-semibold">เลขที่ SO</TableHead>
                      <TableHead className="w-32 font-semibold">รหัสสินค้า</TableHead>
                      <TableHead className="font-semibold">ชื่อสินค้า</TableHead>
                      <TableHead className="w-16 text-center font-semibold">คลัง</TableHead>
                      <TableHead className="w-20 text-right font-semibold">ค้างส่ง (BO)</TableHead>
                      <TableHead className="w-20 text-right font-semibold">จำนวนส่งจริง</TableHead>
                      <TableHead className="w-24 text-right font-semibold">ราคา/หน่วย</TableHead>
                      <TableHead className="w-24 text-center font-semibold">กล่องที่ (From-To)</TableHead>
                      <TableHead className="w-20 text-right font-semibold">นน.สุทธิ (กก.)</TableHead>
                      <TableHead className="w-28 text-right font-semibold">จำนวนเงิน (บาท)</TableHead>
                      {!isReadOnly && <TableHead className="w-10 text-center font-semibold">ลบ</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {formItems.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={12} className="text-center py-12 text-xs text-muted-foreground">
                          กรุณากดปุ่ม <strong>“เลือกดึงรายการจากใบสั่งขายค้างส่ง (F4)”</strong> ด้านบนเพื่อดึงรายการสินค้าจากใบคำสั่งซื้อลูกค้าที่อนุมัติแล้ว
                        </TableCell>
                      </TableRow>
                    ) : (
                      formItems.map((it, idx) => {
                        const lineAmt =
                          (Number(it.shipped_qty) || 0) *
                          (Number(it.unit_price) || 0) *
                          (1 - (Number(it.discount_pct) || 0) / 100)
                        return (
                          <TableRow key={it.id} className="h-9 border-b border-border/50">
                            <TableCell className="text-center font-mono text-muted-foreground">
                              {idx + 1}
                            </TableCell>
                            <TableCell className="text-center font-mono font-bold text-blue-700">
                              {it.order_no || formRefOrderNo || "-"}
                            </TableCell>
                            <TableCell className="font-mono font-bold text-red-700">
                              {it.product_code}
                            </TableCell>
                            <TableCell className="font-semibold text-red-700">
                              {it.product_name}
                            </TableCell>
                            <TableCell className="text-center font-mono">{it.warehouse}</TableCell>
                            <TableCell className="text-right font-mono text-amber-700 font-bold">
                              {it.max_qty}
                            </TableCell>
                            <TableCell className="px-1">
                              <Input
                                type="number"
                                min="1"
                                max={it.max_qty}
                                disabled={isReadOnly}
                                value={it.shipped_qty}
                                onFocus={(e) => e.target.select()}
                                onChange={(e) =>
                                  handleUpdateLine(
                                    it.id,
                                    "shipped_qty",
                                    parseFloat(e.target.value) || 0
                                  )
                                }
                                className="h-7 text-xs font-mono font-bold text-right"
                              />
                            </TableCell>
                            <TableCell className="text-right font-mono">
                              {formatCurrency(it.unit_price)}
                            </TableCell>
                            <TableCell className="px-1">
                              <div className="flex items-center gap-1">
                                <Input
                                  type="number"
                                  disabled={isReadOnly}
                                  value={it.carton_from}
                                  onFocus={(e) => e.target.select()}
                                  onChange={(e) =>
                                    handleUpdateLine(
                                      it.id,
                                      "carton_from",
                                      parseInt(e.target.value) || 0
                                    )
                                  }
                                  className="h-7 w-11 text-xs font-mono text-center px-1"
                                />
                                <span>-</span>
                                <Input
                                  type="number"
                                  disabled={isReadOnly}
                                  value={it.carton_to}
                                  onFocus={(e) => e.target.select()}
                                  onChange={(e) =>
                                    handleUpdateLine(
                                      it.id,
                                      "carton_to",
                                      parseInt(e.target.value) || 0
                                    )
                                  }
                                  className="h-7 w-11 text-xs font-mono text-center px-1"
                                />
                              </div>
                            </TableCell>
                            <TableCell className="px-1">
                              <Input
                                type="number"
                                step="0.1"
                                disabled={isReadOnly}
                                value={it.net_weight}
                                onFocus={(e) => e.target.select()}
                                onChange={(e) =>
                                  handleUpdateLine(
                                    it.id,
                                    "net_weight",
                                    parseFloat(e.target.value) || 0
                                  )
                                }
                                className="h-7 text-xs font-mono text-right px-1"
                              />
                            </TableCell>
                            <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                              {formatCurrency(lineAmt)}
                            </TableCell>
                            {!isReadOnly && (
                              <TableCell className="text-center">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleRemoveLine(it.id)}
                                  className="h-6 w-6 p-0 text-red-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </TableCell>
                            )}
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Totals Summary Card (SCRN08) */}
              <div className="shrink-0 bg-slate-50 dark:bg-slate-800/60 border-t px-4 py-2">
                <div className="flex flex-col md:flex-row items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-600 text-xs">จำนวนเงินตัวอักษร:</span>
                    <span className="font-bold text-blue-700 dark:text-blue-300 text-xs sm:text-sm">
                      ( {thaiBahtText(formTotals.grandTotal)} )
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full md:w-auto text-xs">
                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border text-right">
                      <span className="text-[10px] text-slate-500">มูลค่าสินค้าก่อนภาษี</span>
                      <span className="font-mono font-bold text-xs">
                        {formatCurrency(formTotals.beforeVat)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border text-right">
                      <span className="text-[10px] text-slate-500">ส่วนลด</span>
                      <span className="font-mono font-bold text-xs">
                        {formatCurrency(formTotals.disc)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border text-right">
                      <span className="text-[10px] text-slate-500">ภาษีมูลค่าเพิ่ม 7% (VAMT#8)</span>
                      <span className="font-mono font-bold text-xs">
                        {formatCurrency(formTotals.vat)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 text-right">
                      <span className="text-[10px] font-bold text-blue-800">รวมเงินทั้งสิ้น</span>
                      <span className="font-mono font-black text-sm text-blue-700">
                        {formatCurrency(formTotals.grandTotal)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Form Bottom Bar */}
          <div className="shrink-0 border-t bg-card px-4 py-2 flex items-center justify-between gap-3 text-xs">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewMode("list")}
              className="h-7 text-xs gap-1.5 border-slate-300"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าเดิม
            </Button>

            <div className="text-[11px] text-muted-foreground font-mono hidden sm:block">
              Entry User : Admin : {formInvoiceDate} | Status :{" "}
              {isReadOnly ? "รับชำระแล้ว/ล็อก (Locked)" : "ปกติ (Active)"}
            </div>

            <div className="flex items-center gap-2">
              {editingDocNo && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenPrintPreview(editingDocNo)}
                  className="h-7 text-xs gap-1 border-blue-300 text-blue-700"
                >
                  <Printer className="w-3.5 h-3.5" /> พิมพ์เอกสาร
                </Button>
              )}
              {isEditMode && !isReadOnly && editingDocNo && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={cancellingInvoice}
                  onClick={handleCancelInvoice}
                  className="h-7 text-xs gap-1 border-red-300 text-red-700 hover:bg-red-50 font-semibold"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  {cancellingInvoice ? "กำลังยกเลิก..." : "ขอยกเลิก/คืนยอด SO (F4)"}
                </Button>
              )}
              {!isReadOnly && (
                <Button
                  size="sm"
                  disabled={submittingInvoice}
                  onClick={handleSaveInvoice}
                  className="h-7 text-xs px-3 bg-blue-600 hover:bg-blue-700 text-white gap-1 font-medium"
                >
                  <Check className="w-3.5 h-3.5" />
                  {submittingInvoice ? "กำลังบันทึก..." : "บันทึก"}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push("/general-sales")}
                className="h-7 text-xs bg-slate-100 hover:bg-slate-200 border-slate-300"
              >
                ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Pending Sales Orders Lookup Dialog (AS/400 OM1SFL) ── */}
      <Dialog open={soLookupOpen} onOpenChange={setSoLookupOpen}>
        <DialogContent
          showClose={false}
          className="max-w-3xl max-h-[82vh] flex flex-col p-4 bg-background border shadow-2xl rounded-lg text-xs"
        >
          <DialogHeader className="pb-2 border-b shrink-0">
            <DialogTitle className="text-sm font-semibold flex items-center justify-between">
              <span>เลือกใบคำสั่งซื้อลูกค้าที่อนุมัติแล้วและค้างส่ง (Pending Sales Orders — OM1SFL)</span>
              <Badge className="font-mono text-xs">OM1SFL</Badge>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2 flex-1 overflow-hidden flex flex-col">
            <Input
              value={soSearchText}
              onChange={(e) => setSoSearchText(e.target.value)}
              className="h-7 text-xs"
              autoFocus
            />
            <div className="border rounded overflow-y-auto flex-1">
              <Table className="text-xs">
                <TableHeader className="bg-muted/70 sticky top-0">
                  <TableRow className="h-7 border-b">
                    <TableHead className="w-24 font-mono">เลขที่ SO</TableHead>
                    <TableHead className="w-20 text-center">วันที่สั่ง</TableHead>
                    <TableHead className="w-24 font-mono">รหัสลูกค้า</TableHead>
                    <TableHead>ชื่อลูกค้า</TableHead>
                    <TableHead className="w-28 text-center">รายการค้างส่ง</TableHead>
                    <TableHead className="w-24 text-center">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingPendingOrders ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                        กำลังโหลดใบสั่งขายค้างส่ง...
                      </TableCell>
                    </TableRow>
                  ) : filteredPendingOrders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                        ไม่พบใบคำสั่งซื้อที่อนุมัติแล้วและมีสินค้าค้างส่ง (อนุมัติแล้วและมียอดค้างส่ง)
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredPendingOrders.map((po) => (
                      <TableRow
                        key={po.order_no}
                        className="h-9 border-b hover:bg-muted/40 cursor-pointer"
                        onClick={() => handleSelectPendingOrder(po)}
                      >
                        <TableCell className="font-mono font-bold text-blue-700">
                          {po.order_no}
                        </TableCell>
                        <TableCell className="text-center font-mono">
                          {po.order_date_formatted}
                        </TableCell>
                        <TableCell className="font-mono">{po.customer_code}</TableCell>
                        <TableCell className="font-medium">{po.customer_name}</TableCell>
                        <TableCell className="text-center font-mono">
                          {po.items?.length || 0} รายการ
                        </TableCell>
                        <TableCell className="text-center">
                          <Button size="sm" className="h-6 px-2.5 text-[11px] bg-blue-600 text-white">
                            ดึงข้อมูล
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t">
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setSoLookupOpen(false)}>
              ปิดหน้าต่าง (Esc)
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Customer Lookup Dialog ── */}
      <Dialog open={customerLookupOpen} onOpenChange={setCustomerLookupOpen}>
        <DialogContent
          showClose={false}
          className="max-w-2xl max-h-[80vh] flex flex-col p-4 bg-background border shadow-2xl rounded-lg text-xs"
        >
          <DialogHeader className="pb-2 border-b">
            <DialogTitle className="text-sm font-semibold">ค้นหาเลือกลูกค้า (SFLCNO)</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2 flex-1 overflow-y-auto">
            <Input
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              className="h-7 text-xs"
            />
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="h-7">
                  <TableHead className="w-24">รหัส</TableHead>
                  <TableHead>ชื่อลูกค้า</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customerList
                  .filter(
                    (c) =>
                      !customerSearch.trim() ||
                      c.customer_code?.toLowerCase().includes(customerSearch.toLowerCase()) ||
                      c.customer_name?.toLowerCase().includes(customerSearch.toLowerCase())
                  )
                  .map((c) => (
                    <TableRow
                      key={c.customer_code}
                      className="h-8 cursor-pointer hover:bg-muted/50"
                      onClick={() => {
                        setFormCustomerCode(c.customer_code)
                        setFormCustomerName(c.customer_name)
                        setCustomerLookupOpen(false)
                      }}
                    >
                      <TableCell className="font-mono font-bold text-blue-700">
                        {c.customer_code}
                      </TableCell>
                      <TableCell>{c.customer_name}</TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Print Preview Modal (ARM130P) ── */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent
          showClose={false}
          className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-background border shadow-2xl rounded-lg"
        >
          <DialogHeader className="px-4 py-2.5 border-b bg-muted/30 shrink-0">
            <DialogTitle className="text-sm font-semibold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-600" />
                ใบส่งของ/ใบกำกับภาษีอ้างใบสั่งซื้อเลขที่:{" "}
                <strong className="font-mono text-blue-700 text-base">
                  {selectedInvoice?.header?.DNOAM1}
                </strong>
                <Badge variant="outline" className="font-mono text-[10px]">
                  ARM130P
                </Badge>
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1"
                  onClick={() =>
                    printElement(
                      "printable-area-130",
                      `ใบส่งของ_ใบกำกับภาษี_${selectedInvoice?.header?.DNOAM1}`
                    )
                  }
                >
                  <Printer className="h-3.5 w-3.5" /> สั่งพิมพ์
                </Button>
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setPrintModalOpen(false)}>
                  ปิด (Esc)
                </Button>
              </div>
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto p-4 bg-slate-100/90">
            {selectedInvoice && (
              <div
                id="printable-area-130"
                className="bg-white text-slate-900 p-8 shadow-xl rounded-sm max-w-[210mm] mx-auto text-xs font-sans border border-slate-200"
              >
                <div className="text-center border-b border-slate-400 pb-3 mb-3">
                  <div className="text-base font-bold">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</div>
                  <div className="text-sm font-bold mt-1 underline">
                    ใบส่งของ / ใบกำกับภาษีอ้างใบสั่งซื้อ (ARM130P)
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 border border-slate-300 p-3 rounded mb-3">
                  <div>
                    <div>เลขที่เอกสาร: <strong>{selectedInvoice.header?.DNOAM1}</strong></div>
                    <div>วันที่เอกสาร: {selectedInvoice.header?.doc_date_formatted}</div>
                    <div>รหัสลูกค้า: <strong>{selectedInvoice.header?.CNOAM1}</strong></div>
                    <div>ชื่อลูกค้า: <strong>{selectedInvoice.header?.customer_name}</strong></div>
                  </div>
                  <div>
                    <div>อ้างอิงใบสั่งซื้อ (SO#): <strong>{selectedInvoice.header?.ORDAM1 || "-"}</strong></div>
                    <div>เครดิตเทอม: {selectedInvoice.header?.CRTAM1 || 30} วัน</div>
                  </div>
                </div>
                <table className="w-full text-xs border border-slate-300 mb-3">
                  <thead className="bg-slate-100 border-b border-slate-300">
                    <tr className="h-7">
                      <th className="px-2 text-center">#</th>
                      <th className="px-2 text-left">รหัสสินค้า</th>
                      <th className="px-2 text-left">รายการสินค้า</th>
                      <th className="px-2 text-right">จำนวนส่ง</th>
                      <th className="px-2 text-right">ราคา/หน่วย</th>
                      <th className="px-2 text-right">จำนวนเงิน</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedInvoice.items?.map((it: any, idx: number) => (
                      <tr key={idx} className="h-7 border-b border-slate-200">
                        <td className="px-2 text-center">{it.seq_no}</td>
                        <td className="px-2 font-mono">{it.product_code}</td>
                        <td className="px-2">{it.product_name}</td>
                        <td className="px-2 text-right font-mono">{it.shipped_qty}</td>
                        <td className="px-2 text-right font-mono">{formatCurrency(it.unit_price)}</td>
                        <td className="px-2 text-right font-mono font-bold">
                          {formatCurrency(it.total_amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="flex justify-between border border-slate-300 p-3 rounded">
                  <strong>( {thaiBahtText(selectedInvoice.net_total)} )</strong>
                  <strong className="font-mono text-base">
                    รวมทั้งสิ้น: {formatCurrency(selectedInvoice.net_total)} บาท
                  </strong>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
