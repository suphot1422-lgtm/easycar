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
  Wrench,
  CheckCircle2,
  FileText,
  Trash2,
  Building2,
  Car,
  User,
  Hash,
  Layers,
  X,
  Eye,
  Edit3,
  SlidersHorizontal,
} from "lucide-react"
import { formatCurrency, cn, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

interface AccessoryOrderItem {
  doc_no: number
  order_no: number
  booking_order_no: number
  doc_code: string
  doc_type_name: string
  customer_code: string
  customer_name: string
  company_code: string
  branch_code: string
  department_code: string
  install_date: number
  install_date_formatted: string
  invoice_no: number
  chassis_no: string
  amount: number
  balance: number
  detail: string
  status: string
  status_name: string
}

interface AccessoryLineItemForm {
  item_code: string
  item_name: string
  qty: number
  unit_cost: number
  amount: number
  vendor_code?: string
}

interface VendorLookup {
  code: string
  name: string
  address: string
  phone: string
}

interface BookingOrderLookup {
  order_no: number
  order_date_formatted: string
  customer_code: string
  customer_name: string
  model_name: string
  chassis_no: string
  color_name: string
}

const PAGE_SIZE = 10

export default function CRM250CPage() {
  const router = useRouter()

  // Main state
  const [items, setItems] = useState<AccessoryOrderItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [docTypeFilter, setDocTypeFilter] = useState("ALL") // ALL, 503, 502, 504
  const [statusFilter, setStatusFilter] = useState<"ALL" | "EDITABLE" | "APPROVED" | "CANCELLED">("ALL")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [page, setPage] = useState(1)

  // Selection
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [activeRow, setActiveRow] = useState<AccessoryOrderItem | null>(null)

  // Entry Modal State (SCRN01 - SCRN04)
  const [openEntryModal, setOpenEntryModal] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [entryForm, setEntryForm] = useState({
    company_code: "99",
    branch_code: "00",
    issue_type: "1", // 1=P.O. (503), 2=Installation (502), 3=TIS (504)
    booking_order_no: "",
    customer_code: "",
    customer_name: "",
    model_name: "",
    color_name: "",
    chassis_no: "",
    engine_no: "",
    install_date: "",
    vendor_code: "70001",
    vendor_name: "ไทยรุ่งยูเนี่ยนคาร์ บมจ.",
    vendor_address: "28/6 ถ.เพชรเกษม 81 แขวงหนองค้างพลู กทม.",
    has_vat: "Y",
    remarks: "",
  })
  const [entryItems, setEntryItems] = useState<AccessoryLineItemForm[]>([
    {
      item_code: "ACC-01",
      item_name: "ฟิล์มกรองแสงรอบคัน + บานหน้าเต็ม",
      qty: 1,
      unit_cost: 3500,
      amount: 3500,
    },
    {
      item_code: "ACC-02",
      item_name: "พื้นปูกระบะท้าย",
      qty: 1,
      unit_cost: 4500,
      amount: 4500,
    },
  ])

  // Lookups Modals
  const [openBookingLookupModal, setOpenBookingLookupModal] = useState(false)
  const [bookingOrders, setBookingOrders] = useState<BookingOrderLookup[]>([])
  const [bookingSearch, setBookingSearch] = useState("")
  const [loadingBookingOrders, setLoadingBookingOrders] = useState(false)

  const [openVendorLookupModal, setOpenVendorLookupModal] = useState(false)
  const [vendors, setVendors] = useState<VendorLookup[]>([])
  const [vendorSearch, setVendorSearch] = useState("")
  const [loadingVendors, setLoadingVendors] = useState(false)

  // Print Preview Modal (CRM251P)
  const [openPrintModal, setOpenPrintModal] = useState(false)
  const [printDoc, setPrintDoc] = useState<any>(null)
  const [loadingPrintDoc, setLoadingPrintDoc] = useState(false)
  const printableAreaRef = useRef<HTMLDivElement>(null)

  // Fetch list
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (search.trim()) q.set("search", search.trim())
      if (docTypeFilter !== "ALL") q.set("doc_type", docTypeFilter)
      if (fromDate.trim()) q.set("from_date", fromDate.trim())
      if (toDate.trim()) q.set("to_date", toDate.trim())
      q.set("limit", "500")

      const res = await fetch(`/api/v1/car/accessories?${q.toString()}`)
      if (!res.ok) throw new Error("HTTP " + res.status)
      const data = await res.json()
      setItems(data.items || [])
      setSelectedIds(new Set())
      setActiveRow(null)
    } catch (err) {
      console.error("Failed to load car accessories:", err)
    } finally {
      setLoading(false)
    }
  }, [search, docTypeFilter, fromDate, toDate])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Filter & Pagination calculations
  const filteredItems = useMemo(() => {
    if (statusFilter === "EDITABLE") {
      return items.filter((i) => i.status !== "P" && i.status !== "C")
    }
    if (statusFilter === "APPROVED") {
      return items.filter((i) => i.status === "P")
    }
    if (statusFilter === "CANCELLED") {
      return items.filter((i) => i.status === "C")
    }
    return items
  }, [items, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  const grandTotalAmount = useMemo(() => {
    return filteredItems.reduce((sum, item) => sum + (item.amount || 0), 0)
  }, [filteredItems])

  // Counts by Type
  const countsByType = useMemo(() => {
    let poCount = 0
    let instCount = 0
    let tisCount = 0
    items.forEach((i) => {
      const dcd = (i.doc_code || "").trim()
      if (dcd === "503") poCount++
      else if (dcd === "502") instCount++
      else if (dcd === "504") tisCount++
    })
    return {
      all: items.length,
      po: poCount,
      inst: instCount,
      tis: tisCount,
    }
  }, [items])

  // Checkbox helpers
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      const allIds = new Set(paginatedItems.map((i) => i.doc_no))
      setSelectedIds(allIds)
    } else {
      setSelectedIds(new Set())
    }
  }

  const [isEditMode, setIsEditMode] = useState(false)
  const [editingDocNo, setEditingDocNo] = useState<number | null>(null)
  const [editingStatus, setEditingStatus] = useState<string>("A")
  const isReadOnly = isEditMode && (editingStatus === "P" || editingStatus === "C")

  const handleToggleSelect = (docNo: number) => {
    const next = new Set(selectedIds)
    if (next.has(docNo)) next.delete(docNo)
    else next.add(docNo)
    setSelectedIds(next)
  }

  // Keyboard navigation & F-keys
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/car-sales")
      } else if (e.key === "F2") {
        e.preventDefault()
        if (activeRow) handleOpenEdit(activeRow.doc_no, activeRow.status)
        else if (items.length > 0) handleOpenEdit(items[0].doc_no, items[0].status)
      } else if (e.key === "F1" || e.key === "F6") {
        e.preventDefault()
        handleOpenCreate()
      } else if (e.key === "F8") {
        e.preventDefault()
        if (activeRow) handleOpenPrintPreview(activeRow.doc_no)
        else if (items.length > 0) handleOpenPrintPreview(items[0].doc_no)
      } else if (e.key === "F12") {
        e.preventDefault()
        fetchData()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, activeRow, items, fetchData])

  // Open Create Modal
  const handleOpenCreate = () => {
    setIsEditMode(false)
    setEditingDocNo(null)
    setEditingStatus("A")
    const today = new Date()
    const dd = String(today.getDate()).padStart(2, "0")
    const mm = String(today.getMonth() + 1).padStart(2, "0")
    const yy = String(today.getFullYear()).slice(-2)
    const formattedDate = `${dd}/${mm}/${yy}`

    setEntryForm({
      company_code: "99",
      branch_code: "00",
      issue_type: "1",
      booking_order_no: "",
      customer_code: "",
      customer_name: "",
      model_name: "",
      color_name: "",
      chassis_no: "",
      engine_no: "",
      install_date: formattedDate,
      vendor_code: "70001",
      vendor_name: "ไทยรุ่งยูเนี่ยนคาร์ บมจ.",
      vendor_address: "28/6 ถ.เพชรเกษม 81 แขวงหนองค้างพลู กทม.",
      has_vat: "Y",
      remarks: "",
    })

    setEntryItems([
      {
        item_code: "ACC-01",
        item_name: "ฟิล์มกรองแสงรอบคัน + บานหน้าเต็ม",
        qty: 1,
        unit_cost: 3500,
        amount: 3500,
      },
      {
        item_code: "ACC-02",
        item_name: "พื้นปูกระบะท้าย",
        qty: 1,
        unit_cost: 4500,
        amount: 4500,
      },
    ])

    setOpenEntryModal(true)
  }

  // Open Edit Modal (View & Edit existing order)
  const handleOpenEdit = async (docNo: number, rowStatus?: string) => {
    try {
      const res = await fetch(`/api/v1/car/accessories/${docNo}`)
      if (!res.ok) throw new Error("HTTP " + res.status)
      const data = await res.json()

      setIsEditMode(true)
      setEditingDocNo(docNo)
      setEditingStatus(data.status || rowStatus || "A")

      let it = "1"
      if (data.doc_code === "502") it = "2"
      else if (data.doc_code === "504") it = "3"

      setEntryForm({
        company_code: data.company_code || "99",
        branch_code: data.branch_code || "00",
        issue_type: it,
        booking_order_no: data.booking_order_no ? String(data.booking_order_no) : "",
        customer_code: data.customer_code || "",
        customer_name: data.customer_name || "",
        model_name: data.model_name || "",
        color_name: data.color_name || "",
        chassis_no: data.chassis_no || "",
        engine_no: data.engine_no || "",
        install_date: data.install_date_formatted || "",
        vendor_code: data.vendor_code || "70001",
        vendor_name: data.vendor_name || "ไทยรุ่งยูเนี่ยนคาร์ บมจ.",
        vendor_address: data.vendor_address || "",
        has_vat: Number(data.vat_amount) > 0 ? "Y" : "N",
        remarks: data.detail || "",
      })

      if (data.items && data.items.length > 0) {
        setEntryItems(
          data.items.map((item: any) => ({
            item_code: item.item_code || "",
            item_name: item.item_name || "",
            qty: Number(item.qty) || 1,
            unit_cost: Number(item.unit_cost) || 0,
            amount: Number(item.line_amount) || 0,
            vendor_code: item.vendor_code || data.vendor_code || "",
          }))
        )
      } else {
        setEntryItems([
          {
            item_code: "ACC-01",
            item_name: data.detail || "อุปกรณ์ตกแต่ง",
            qty: 1,
            unit_cost: Number(data.amount) || 0,
            amount: Number(data.amount) || 0,
            vendor_code: data.vendor_code || "70001",
          },
        ])
      }

      setOpenEntryModal(true)
    } catch (err: any) {
      alert("ไม่สามารถดึงข้อมูลเอกสารสำหรับแก้ไขได้: " + err.message)
    }
  }

  // Lookup Booking Orders (F4)
  const handleOpenBookingLookup = async () => {
    setOpenBookingLookupModal(true)
    setLoadingBookingOrders(true)
    try {
      const res = await fetch("/api/v1/car/orders?limit=50")
      if (res.ok) {
        const data = await res.json()
        setBookingOrders(data.items || [])
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingBookingOrders(false)
    }
  }

  const handleSelectBookingOrder = (order: BookingOrderLookup) => {
    setEntryForm((prev) => ({
      ...prev,
      booking_order_no: String(order.order_no),
      customer_code: order.customer_code,
      customer_name: order.customer_name,
      model_name: order.model_name,
      color_name: order.color_name,
      chassis_no: order.chassis_no,
    }))
    setOpenBookingLookupModal(false)
  }

  // Auto-fill car details on booking order blur/enter
  const handleBookingOrderBlur = async (orderNoStr: string) => {
    if (!orderNoStr.trim()) return
    try {
      const res = await fetch(`/api/v1/car/orders/${orderNoStr.trim()}`)
      if (res.ok) {
        const data = await res.json()
        setEntryForm((prev) => ({
          ...prev,
          customer_code: data.customer_code || prev.customer_code,
          customer_name: data.customer_name || prev.customer_name,
          model_name: data.model_name || prev.model_name,
          color_name: data.color_name || prev.color_name,
          chassis_no: data.chassis_no || prev.chassis_no,
          engine_no: data.engine_no || prev.engine_no,
        }))

        // Pull existing accessories from booking if available
        if (data.accessories && data.accessories.length > 0) {
          const mappedItems: AccessoryLineItemForm[] = data.accessories.map(
            (acc: any, idx: number) => ({
              item_code: acc.product_code || `ACC-0${idx + 1}`,
              item_name: acc.product_name || "อุปกรณ์ตกแต่ง",
              qty: acc.qty || 1,
              unit_cost: acc.unit_price || 0,
              amount: (acc.qty || 1) * (acc.unit_price || 0),
            })
          )
          setEntryItems(mappedItems)
        }
      }
    } catch (err) {
      console.error("Failed to fetch order details:", err)
    }
  }

  // Lookup Vendors (F4)
  const handleOpenVendorLookup = async () => {
    setOpenVendorLookupModal(true)
    setLoadingVendors(true)
    try {
      const res = await fetch("/api/v1/car/lookups/vendors?limit=50")
      if (res.ok) {
        const data = await res.json()
        setVendors(data || [])
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingVendors(false)
    }
  }

  const handleSelectVendor = (vendor: VendorLookup) => {
    setEntryForm((prev) => ({
      ...prev,
      vendor_code: vendor.code,
      vendor_name: vendor.name,
      vendor_address: vendor.address,
    }))
    setOpenVendorLookupModal(false)
  }

  // Items manipulation
  const handleAddItem = () => {
    setEntryItems((prev) => [
      ...prev,
      {
        item_code: `ACC-0${prev.length + 1}`,
        item_name: "",
        qty: 1,
        unit_cost: 0,
        amount: 0,
      },
    ])
  }

  const handleRemoveItem = (index: number) => {
    setEntryItems((prev) => prev.filter((_, i) => i !== index))
  }

  const handleItemChange = (
    index: number,
    field: keyof AccessoryLineItemForm,
    val: any
  ) => {
    setEntryItems((prev) => {
      const next = [...prev]
      const target = { ...next[index], [field]: val }
      if (field === "qty" || field === "unit_cost") {
        target.amount = (target.qty || 0) * (target.unit_cost || 0)
      }
      next[index] = target
      return next
    })
  }

  const entrySubtotal = useMemo(() => {
    return entryItems.reduce((sum, it) => sum + (it.amount || 0), 0)
  }, [entryItems])

  const entryVat = useMemo(() => {
    return entryForm.has_vat === "Y" ? round2(entrySubtotal * 0.07) : 0
  }, [entrySubtotal, entryForm.has_vat])

  const entryGrandTotal = useMemo(() => {
    return entrySubtotal + entryVat
  }, [entrySubtotal, entryVat])

  // Submit new entry
  const handleSubmitEntry = async () => {
    if (!entryForm.booking_order_no) {
      alert("กรุณาระบุเลขที่ใบขอซื้อรถยนต์")
      return
    }

    setIsSubmitting(true)
    try {
      const payload = {
        company_code: entryForm.company_code,
        branch_code: entryForm.branch_code,
        issue_type: entryForm.issue_type,
        booking_order_no: parseInt(entryForm.booking_order_no),
        install_date: entryForm.install_date,
        vendor_code: entryForm.vendor_code,
        cost_amount_1: entrySubtotal,
        cost_amount_2: 0,
        has_vat: entryForm.has_vat,
        vat_amount: entryVat,
        total_amount: entryGrandTotal,
        remarks: entryForm.remarks,
        items: entryItems,
      }

      const endpoint =
        isEditMode && editingDocNo
          ? `/api/v1/car/accessories/${editingDocNo}`
          : "/api/v1/car/accessories"
      const method = isEditMode && editingDocNo ? "PUT" : "POST"

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const errData = await res.json()
        throw new Error(errData.detail || "บันทึกข้อมูลไม่สำเร็จ")
      }

      const resData = await res.json()
      alert(
        resData.message ||
          (isEditMode ? "แก้ไขใบสั่งซื้อ/ติดตั้งเรียบร้อยแล้ว" : "บันทึกใบสั่งซื้อ/ติดตั้งเรียบร้อยแล้ว")
      )
      setOpenEntryModal(false)
      fetchData()

      // Automatically open print preview for newly created/edited voucher
      const targetDocNo = resData.doc_no || editingDocNo
      if (targetDocNo) {
        handleOpenPrintPreview(targetDocNo)
      }
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการบันทึกข้อมูล")
    } finally {
      setIsSubmitting(false)
    }
  }

  // Print Preview Modal (CRM251P)
  const handleOpenPrintPreview = async (docNo: number) => {
    setOpenPrintModal(true)
    setLoadingPrintDoc(true)
    try {
      const res = await fetch(`/api/v1/car/accessories/${docNo}`)
      if (res.ok) {
        const data = await res.json()
        setPrintDoc(data)
      } else {
        throw new Error("HTTP " + res.status)
      }
    } catch (e) {
      console.error(e)
      alert("ไม่สามารถดึงข้อมูลสำหรับพิมพ์เอกสารได้")
      setOpenPrintModal(false)
    } finally {
      setLoadingPrintDoc(false)
    }
  }

  // Robust isolated iframe printing for Voucher (zero blank pages)
  const handleExecutePrint = () => {
    const printableArea = document.getElementById("printable-area")
    if (!printableArea) {
      alert("ไม่พบส่วนเอกสารสำหรับพิมพ์")
      return
    }

    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.left = "-9999px"
    iframe.style.top = "-9999px"
    iframe.style.width = "794px" // A4 portrait width
    iframe.style.height = "1123px" // A4 portrait height
    iframe.style.border = "0"
    document.body.appendChild(iframe)

    const doc = iframe.contentWindow?.document
    if (!doc) {
      alert("ไม่สามารถเปิดระบบพิมพ์แยกส่วนได้")
      document.body.removeChild(iframe)
      return
    }

    // Collect all stylesheets from parent document for high-fidelity styling
    const styles = Array.from(document.querySelectorAll("style, link[rel='stylesheet']"))
      .map((el) => el.outerHTML)
      .join("\n")

    doc.open()
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${printDoc?.doc_type_name || "ใบสั่งติดตั้งอุปกรณ์ตกแต่ง (CRM251P)"} - #${printDoc?.doc_no || ""}</title>
          <meta charset="utf-8" />
          ${styles}
          <style>
            @page {
              size: A4 portrait;
              margin: 8mm 10mm;
            }
            * {
              box-sizing: border-box;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
              color: #0f172a;
              background: #ffffff;
              margin: 0;
              padding: 10px;
            }
            table {
              border-collapse: collapse;
              width: 100%;
            }
            .grid { display: grid; }
            .grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            .grid-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
            .flex { display: flex; }
            .justify-between { justify-content: space-between; }
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            .text-left { text-align: left; }
            .font-mono { font-family: monospace; }
            .font-bold { font-weight: bold; }
            .border { border: 1px solid #cbd5e1; }
            .border-b { border-bottom: 1px solid #cbd5e1; }
            .border-b-2 { border-bottom: 2px solid #0f172a; }
            .border-t { border-top: 1px solid #cbd5e1; }
            .rounded { border-radius: 4px; }
            .bg-slate-50 { background-color: #f8fafc; }
            .bg-slate-100 { background-color: #f1f5f9; }
            .text-red-700 { color: #b91c1c; }
            .text-blue-800 { color: #1e40af; }
            .text-blue-900 { color: #1e3a8a; }
          </style>
        </head>
        <body>
          ${printableArea.innerHTML}
        </body>
      </html>
    `)
    doc.close()

    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe)
        }
      }, 1500)
    }, 300)
  }

  // Print Summary Report Table (CRM250 Report via Isolated Iframe)
  const handlePrintReport = () => {
    if (items.length === 0) {
      alert("ไม่มีข้อมูลสำหรับพิมพ์รายงาน")
      return
    }

    const rowsHtml = items
      .map(
        (it, idx) => `
      <tr>
        <td style="text-align: center; font-family: monospace;">${idx + 1}</td>
        <td style="text-align: center; font-family: monospace; font-weight: bold;">${it.doc_no}</td>
        <td style="text-align: center; font-family: monospace;">${it.install_date_formatted || "-"}</td>
        <td style="text-align: left;">${it.doc_type_name || "-"}</td>
        <td style="text-align: center; font-family: monospace;">${it.booking_order_no || "-"}</td>
        <td style="text-align: center; font-family: monospace; color: #b91c1c; font-weight: bold;">${it.customer_code || "-"}</td>
        <td style="text-align: left;">${it.customer_name || "-"}</td>
        <td style="text-align: left; font-family: monospace;">${it.chassis_no || "-"}</td>
        <td style="text-align: left;">${it.detail || "-"}</td>
        <td style="text-align: right; font-family: monospace; font-weight: bold;">${formatCurrency(it.amount || 0)}</td>
        <td style="text-align: center;">${it.status_name || "-"}</td>
      </tr>
    `
      )
      .join("")

    const html = `
      <div style="text-align: center; margin-bottom: 14px;">
        <h2 style="font-size: 16px; font-weight: bold; margin: 0; color: #000;">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</h2>
        <h3 style="font-size: 13px; font-weight: 600; margin: 3px 0; color: #1e293b;">รายงานใบติดตั้งและใบสั่งซื้ออุปกรณ์ตกแต่ง (CRM250)</h3>
        <div style="font-size: 11px; color: #64748b;">
          <span>วันที่พิมพ์: ${new Date().toLocaleDateString("th-TH")}</span>
          <span style="margin-left: 20px;">จำนวนรวม: ${items.length} รายการ</span>
          <span style="margin-left: 20px; font-weight: bold; color: #b91c1c;">ยอดรวมทั้งสิ้น: ฿${formatCurrency(grandTotalAmount)}</span>
        </div>
      </div>
      <table style="width: 100%; border-collapse: collapse; font-size: 10px;">
        <thead>
          <tr style="background-color: #f1f5f9;">
            <th style="border: 1px solid #475569; padding: 4px; text-align: center; width: 30px;">#</th>
            <th style="border: 1px solid #475569; padding: 4px; text-align: center; width: 60px;">เลขที่เอกสาร</th>
            <th style="border: 1px solid #475569; padding: 4px; text-align: center; width: 65px;">วันที่ติดตั้ง</th>
            <th style="border: 1px solid #475569; padding: 4px; text-align: left; width: 85px;">ประเภทใบสั่ง</th>
            <th style="border: 1px solid #475569; padding: 4px; text-align: center; width: 65px;">ใบขอซื้อ</th>
            <th style="border: 1px solid #475569; padding: 4px; text-align: center; width: 65px;">รหัสลูกค้า</th>
            <th style="border: 1px solid #475569; padding: 4px; text-align: left; width: 140px;">ชื่อลูกค้า</th>
            <th style="border: 1px solid #475569; padding: 4px; text-align: left; width: 110px;">เลขคัสซี</th>
            <th style="border: 1px solid #475569; padding: 4px; text-align: left;">รายการอุปกรณ์</th>
            <th style="border: 1px solid #475569; padding: 4px; text-align: right; width: 80px;">มูลค่า (บาท)</th>
            <th style="border: 1px solid #475569; padding: 4px; text-align: center; width: 55px;">สถานะ</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
        <tfoot>
          <tr style="background-color: #f8fafc; font-weight: bold;">
            <td colspan="9" style="border: 1px solid #475569; padding: 5px; text-align: right;">ยอดรวมสุทธิทั้งสิ้น:</td>
            <td style="border: 1px solid #475569; padding: 5px; text-align: right; font-family: monospace; color: #b91c1c;">฿${formatCurrency(grandTotalAmount)}</td>
            <td style="border: 1px solid #475569; padding: 5px; text-align: center;">-</td>
          </tr>
        </tfoot>
      </table>
      <div style="margin-top: 30px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; text-align: center; font-size: 10.5px; page-break-inside: avoid;">
        <div><div style="border-bottom: 1px solid #475569; height: 35px; margin-bottom: 5px;"></div><p>ผู้จัดทำรายงาน</p></div>
        <div><div style="border-bottom: 1px solid #475569; height: 35px; margin-bottom: 5px;"></div><p>ผู้ตรวจสอบ</p></div>
        <div><div style="border-bottom: 1px solid #475569; height: 35px; margin-bottom: 5px;"></div><p>สมุห์บัญชี</p></div>
        <div><div style="border-bottom: 1px solid #475569; height: 35px; margin-bottom: 5px;"></div><p>ผู้จัดการฝ่ายขาย</p></div>
      </div>
    `

    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.left = "-9999px"
    iframe.style.top = "-9999px"
    iframe.style.width = "1123px"
    iframe.style.height = "794px"
    iframe.style.border = "0"
    document.body.appendChild(iframe)

    const doc = iframe.contentWindow?.document
    if (!doc) return
    doc.open()
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>CRM250C - รายงานใบติดตั้งและใบสั่งซื้ออุปกรณ์ตกแต่ง</title>
          <meta charset="utf-8" />
          <style>
            @page { size: A4 landscape; margin: 8mm 10mm; }
            * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; }
            table { width: 100%; border-collapse: collapse; page-break-inside: auto; }
            tr { page-break-inside: avoid; page-break-after: auto; }
            thead { display: table-header-group; }
            tfoot { display: table-footer-group; }
            th, td { border: 1px solid #94a3b8; padding: 4px 5px; }
          </style>
        </head>
        <body>
          ${html}
        </body>
      </html>
    `)
    doc.close()

    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe)
        }
      }, 1500)
    }, 300)
  }

  // Export to Excel
  const handleExportExcel = () => {
    if (items.length === 0) return
    exportReportToExcel({
      reportCode: "CRM250C",
      reportTitle: "รายงานใบติดตั้งและใบสั่งซื้ออุปกรณ์ตกแต่ง (CRM250)",
      params: { "บริษัท": "99 (บ.ระยองอีซูซุเซลส์ จก.)", "สาขา": "00 (สำนักงานใหญ่)" },
      headers: [
        "ลำดับ",
        "เลขที่เอกสาร",
        "วันที่เอกสาร",
        "ประเภทเอกสาร",
        "เลขที่ใบขอซื้อ",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "เลขตัวถัง (คัสซี)",
        "รายการอุปกรณ์",
        "มูลค่า (บาท)",
        "สถานะ",
      ],
      rows: items.map((item, idx) => [
        idx + 1,
        item.doc_no,
        item.install_date_formatted,
        item.doc_type_name,
        item.booking_order_no,
        item.customer_code,
        item.customer_name,
        item.chassis_no,
        item.detail,
        item.amount,
        item.status_name,
      ]),
      summary: { "ยอดเงินรวมทั้งสิ้น": formatCurrency(grandTotalAmount) + " บาท" },
    })
  }


  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] bg-slate-50 dark:bg-slate-950">
      {/* ─── 1. Header Card (Zero-Action Clean Top Header) ─── */}
      <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-3.5 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
              CRM250C — ใบติดตั้ง/ใบสั่งซื้อ อุปกรณ์ตกแต่ง
            </h1>
          </div>
        </div>
      </div>

      {/* ─── 2. Filter Toolbar ─── */}
      <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Search and Date Range */}
          <div className="flex items-center gap-3 flex-1 min-w-[320px] flex-wrap">
            <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 shrink-0">
              <span className="font-medium">บริษัท:</span>
              <select
                defaultValue="99"
                className="h-8 text-xs px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-medium"
              >
                <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 shrink-0">
              <span className="font-medium">สาขา:</span>
              <select
                defaultValue="00"
                className="h-8 text-xs px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-medium"
              >
                <option value="00">00 — สำนักงานใหญ่</option>
              </select>
            </div>

            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                className="h-8 pl-8 text-xs bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 w-full"
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 shrink-0">
              <span>วันที่:</span>
              <AS400DatePicker
                value={fromDate}
                onChange={(val) => {
                  setFromDate(val)
                  setPage(1)
                }}
                className="w-28 h-8 text-xs"
              />
              <span>ถึง</span>
              <AS400DatePicker
                value={toDate}
                onChange={(val) => {
                  setToDate(val)
                  setPage(1)
                }}
                className="w-28 h-8 text-xs"
              />
            </div>

            {/* Editability / Status Filter */}
            <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 shrink-0">
              <span>สถานะ:</span>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as any)
                  setPage(1)
                }}
                className="h-8 text-xs px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-medium"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="EDITABLE">ค้างอนุมัติ / แก้ไขได้</option>
                <option value="APPROVED">อนุมัติแล้ว</option>
                <option value="CANCELLED">ยกเลิก</option>
              </select>
            </div>
          </div>

          {/* Issue Type Filter Tabs (AS/400 TYP#) */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-xs shrink-0">
            <button
              onClick={() => {
                setDocTypeFilter("ALL")
                setPage(1)
              }}
              className={cn(
                "px-3 py-1 rounded-md font-medium transition-colors",
                docTypeFilter === "ALL"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              )}
            >
              ทั้งหมด ({countsByType.all})
            </button>
            <button
              onClick={() => {
                setDocTypeFilter("503")
                setPage(1)
              }}
              className={cn(
                "px-3 py-1 rounded-md font-medium transition-colors",
                docTypeFilter === "503"
                  ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              )}
            >
              ใบสั่งซื้อ (P.O. 503) ({countsByType.po})
            </button>
            <button
              onClick={() => {
                setDocTypeFilter("502")
                setPage(1)
              }}
              className={cn(
                "px-3 py-1 rounded-md font-medium transition-colors",
                docTypeFilter === "502"
                  ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              )}
            >
              ใบสั่งติดตั้ง (502) ({countsByType.inst})
            </button>
            <button
              onClick={() => {
                setDocTypeFilter("504")
                setPage(1)
              }}
              className={cn(
                "px-3 py-1 rounded-md font-medium transition-colors",
                docTypeFilter === "504"
                  ? "bg-white dark:bg-slate-900 text-purple-700 dark:text-purple-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              )}
            >
              ของแถม TIS (504) ({countsByType.tis})
            </button>
          </div>
        </div>
      </div>

      {/* ─── 3. Main Data Table ─── */}
      <div className="flex-1 overflow-auto p-4">
        <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-50 dark:bg-slate-800/60 sticky top-0 z-10 border-b border-slate-200 dark:border-slate-800">
              <TableRow className="h-9 hover:bg-transparent">
                <TableHead className="w-10 text-center py-2 px-2">
                  <input
                    type="checkbox"
                    checked={
                      paginatedItems.length > 0 &&
                      paginatedItems.every((i) => selectedIds.has(i.doc_no))
                    }
                    onChange={(e) => handleSelectAll(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-3.5 w-3.5"
                  />
                </TableHead>
                <TableHead className="w-10 text-center py-2 px-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  #
                </TableHead>
                <TableHead className="w-20 text-center py-2 px-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  สถานะ
                </TableHead>
                <TableHead className="w-24 text-center py-2 px-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  เลขที่เอกสาร
                </TableHead>
                <TableHead className="w-24 text-center py-2 px-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  วันที่ติดตั้ง
                </TableHead>
                <TableHead className="w-28 text-center py-2 px-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  ประเภท
                </TableHead>
                <TableHead className="w-24 text-center py-2 px-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  ใบขอซื้อรถ
                </TableHead>
                <TableHead className="w-24 text-center py-2 px-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  รหัสลูกค้า
                </TableHead>
                <TableHead className="w-52 py-2 px-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  ชื่อลูกค้า
                </TableHead>
                <TableHead className="w-44 py-2 px-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  เลขตัวถัง (คัสซี)
                </TableHead>
                <TableHead className="min-w-[200px] py-2 px-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  รายการอุปกรณ์ตกแต่ง
                </TableHead>
                <TableHead className="w-28 text-right py-2 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  มูลค่า (บาท)
                </TableHead>
                <TableHead className="w-28 text-center py-2 px-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  สถานะอนุมัติ
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell
                    colSpan={13}
                    className="text-center py-12 text-xs text-slate-500 dark:text-slate-400"
                  >
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-blue-600" />
                    กำลังโหลดข้อมูลใบสั่งซื้อ/ติดตั้งอุปกรณ์ตกแต่ง...
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={13}
                    className="text-center py-12 text-xs text-slate-500 dark:text-slate-400"
                  >
                    ไม่พบข้อมูลที่ตรงกับเงื่อนไข
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((item, idx) => {
                  const globalIdx = (page - 1) * PAGE_SIZE + idx + 1
                  const isChecked = selectedIds.has(item.doc_no)
                  const isSelected = activeRow?.doc_no === item.doc_no

                  return (
                    <TableRow
                      key={item.doc_no}
                      onClick={() => setActiveRow(item)}
                      onDoubleClick={() => handleOpenEdit(item.doc_no, item.status)}
                      className={cn(
                        "h-8 border-b border-slate-100 dark:border-slate-800 text-xs transition-colors cursor-pointer",
                        isChecked && "bg-blue-50/70 dark:bg-blue-950/30",
                        isSelected && !isChecked && "bg-blue-50/40 dark:bg-blue-950/20",
                        !isChecked && !isSelected && idx % 2 === 1 && "bg-slate-50/50 dark:bg-slate-900/40",
                        "hover:bg-blue-50/50 dark:hover:bg-blue-950/40"
                      )}
                      title="ดับเบิลคลิกเพื่อดูและแก้ไขใบสั่งซื้อ/ติดตั้งอุปกรณ์ตกแต่ง (Enter / F2)"
                    >
                      <TableCell
                        className="py-1 px-2 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleSelect(item.doc_no)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-3.5 w-3.5"
                        />
                      </TableCell>
                      <TableCell className="py-1 px-2 text-center font-mono text-[11px] text-slate-500">
                        {globalIdx}
                      </TableCell>
                      <TableCell className="py-1 px-2 text-center">
                        {item.status === "C" ? (
                          <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                            ยกเลิก
                          </span>
                        ) : (
                          <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                            ปกติ
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="py-1 px-2 text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                        #{item.doc_no}
                      </TableCell>
                      <TableCell className="py-1 px-2 text-center font-mono text-slate-700 dark:text-slate-300">
                        {item.install_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="py-1 px-2 text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] px-1.5 py-0 font-medium",
                            item.doc_code === "503" &&
                              "border-blue-300 text-blue-700 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-400",
                            item.doc_code === "502" &&
                              "border-emerald-300 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-400",
                            item.doc_code === "504" &&
                              "border-purple-300 text-purple-700 bg-purple-50 dark:bg-purple-950/40 dark:text-purple-400"
                          )}
                        >
                          {item.doc_type_name}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-1 px-2 text-center font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {item.booking_order_no > 0 ? `#${item.booking_order_no}` : "-"}
                      </TableCell>
                      <TableCell className="py-1 px-2 text-center font-mono font-bold text-red-700 dark:text-red-400">
                        {item.customer_code}
                      </TableCell>
                      <TableCell className="py-1 px-2 font-medium text-slate-900 dark:text-slate-100 truncate max-w-[200px]">
                        {item.customer_name}
                      </TableCell>
                      <TableCell className="py-1 px-2 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate max-w-[170px]">
                        {item.chassis_no || "-"}
                      </TableCell>
                      <TableCell className="py-1 px-2 text-slate-700 dark:text-slate-300 truncate max-w-[240px]">
                        {item.detail || "อุปกรณ์ตกแต่งตามใบสั่งซื้อ"}
                      </TableCell>
                      <TableCell className="py-1 px-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(item.amount)}
                      </TableCell>
                      <TableCell className="py-1 px-2 text-center">
                        <Badge
                          variant="secondary"
                          className="text-[10px] px-1.5 py-0 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                        >
                          {item.status_name}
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

      {/* ─── 4. Modal: บันทึกสร้างใบสั่งซื้อ/ติดตั้งอุปกรณ์ตกแต่ง ─── */}
      <Dialog open={openEntryModal} onOpenChange={setOpenEntryModal}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto p-0 [&>button]:hidden">
          <DialogHeader className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 sticky top-0 z-10">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 flex items-center justify-center">
                  <Wrench className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <DialogTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {isEditMode
                        ? `ดูและแก้ไข ใบติดตั้ง/ใบสั่งซื้อ อุปกรณ์ตกแต่ง`
                        : `บันทึกสร้าง ใบสั่งซื้อ/ใบสั่งติดตั้ง อุปกรณ์ตกแต่ง`}
                    </DialogTitle>
                    {isEditMode && editingDocNo && (
                      <Badge className="bg-red-100 text-red-700 dark:bg-red-900/60 dark:text-red-400 font-mono font-bold">
                        เลขที่เอกสาร #{editingDocNo}
                      </Badge>
                    )}
                    {isReadOnly && (
                      <Badge className="bg-red-100 text-red-700 border-red-300 dark:bg-red-950/60 dark:text-red-400 font-bold">
                        {editingStatus === "C"
                          ? "ยกเลิกแล้ว / แก้ไขไม่ได้"
                          : "อนุมัติแล้ว / แก้ไขไม่ได้"}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {isEditMode
                      ? `แก้ไขรายการอุปกรณ์ตกแต่งและเงื่อนไขเอกสาร`
                      : `ระบบบันทึกอุปกรณ์ตกแต่งและของแถมตามใบขอซื้อรถยนต์`}
                  </p>
                </div>
              </div>
            </div>
          </DialogHeader>

          <div className="p-6 space-y-6">
            {/* Step 1: หัวเอกสาร */}
            <div className="bg-slate-50 dark:bg-slate-900/50 p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-blue-600" />
                  ข้อมูลหัวเอกสาร & อ้างอิงใบขอซื้อรถยนต์
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                {/* เลขที่เอกสาร (แสดงเฉพาะโหมดแก้ไข ด้วยสีแดงเข้มตัวหนา) */}
                {isEditMode && editingDocNo && (
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 mb-1">
                      เลขที่เอกสาร
                    </label>
                    <Input
                      value={String(editingDocNo)}
                      disabled
                      className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-100 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                )}

                {/* Company & Branch (Rule 5: full Thai names, locked) */}
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">
                    บริษัท
                  </label>
                  <Input
                    value="99 — บ.ระยองอีซูซุเซลส์ จก."
                    disabled
                    className={cn(
                      "h-8 text-xs bg-slate-100 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                      isReadOnly
                        ? "text-slate-900 dark:text-slate-100 font-medium"
                        : "font-bold text-red-700 dark:text-red-400"
                    )}
                  />
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">
                    สาขา
                  </label>
                  <Input
                    value="00 — สำนักงานใหญ่"
                    disabled
                    className={cn(
                      "h-8 text-xs bg-slate-100 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                      isReadOnly
                        ? "text-slate-900 dark:text-slate-100 font-medium"
                        : "font-bold text-red-700 dark:text-red-400"
                    )}
                  />
                </div>

                {/* Issue Type (AS/400 TYP#) */}
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1 font-semibold">
                    ประเภทเอกสาร
                  </label>
                  <select
                    value={entryForm.issue_type}
                    disabled={isReadOnly}
                    onChange={(e) =>
                      setEntryForm((prev) => ({ ...prev, issue_type: e.target.value }))
                    }
                    className="w-full h-8 text-xs px-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium"
                  >
                    <option value="1">1 — ใบสั่งซื้ออุปกรณ์ตกแต่ง</option>
                    <option value="2">2 — ใบสั่งติดตั้งอุปกรณ์ตกแต่ง</option>
                    <option value="3">3 — ใบเบิกของแถมแคมเปญ</option>
                  </select>
                </div>

                {/* Driver Key: Booking Order No. */}
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1 flex items-center justify-between">
                    <span>เลขที่ใบขอซื้อรถยนต์ *</span>
                    {!isEditMode && (
                      <button
                        type="button"
                        onClick={handleOpenBookingLookup}
                        className="text-[11px] text-blue-600 hover:underline flex items-center gap-0.5"
                      >
                        <Search className="h-3 w-3" /> F4 ค้นหาใบจอง
                      </button>
                    )}
                  </label>
                  <div className="flex gap-1.5">
                    <Input
                      value={entryForm.booking_order_no}
                      disabled={isEditMode}
                      onChange={(e) =>
                        setEntryForm((prev) => ({
                          ...prev,
                          booking_order_no: e.target.value,
                        }))
                      }
                      onBlur={(e) => handleBookingOrderBlur(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault()
                          handleBookingOrderBlur(entryForm.booking_order_no)
                        }
                      }}
                      maxLength={6}
                      className={cn(
                        "h-8 text-xs font-mono font-bold",
                        isReadOnly
                          ? "text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                          : isEditMode &&
                              "text-red-700 dark:text-red-400 bg-slate-100 dark:bg-slate-800 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      )}
                    />
                    {!isEditMode && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleOpenBookingLookup}
                        className="h-8 px-2 text-xs border-slate-300"
                      >
                        <Search className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                {/* Install Date */}
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">
                    วันที่ติดตั้ง / วันที่เอกสาร
                  </label>
                  <AS400DatePicker
                    value={entryForm.install_date}
                    disabled={isReadOnly}
                    onChange={(val) =>
                      setEntryForm((prev) => ({ ...prev, install_date: val }))
                    }
                    className="w-full h-8 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>

                {/* Locked Chassis No */}
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">
                    เลขตัวถัง (คัสซี)
                  </label>
                  <Input
                    value={entryForm.chassis_no || "-"}
                    disabled
                    className={cn(
                      "h-8 text-xs font-mono bg-slate-100 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                      isReadOnly
                        ? "text-slate-900 dark:text-slate-100 font-medium"
                        : "font-bold text-red-700 dark:text-red-400"
                    )}
                  />
                </div>

                {/* Locked Customer Code & Name */}
                <div className="md:col-span-2">
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">
                    ลูกค้า
                  </label>
                  <div className="flex gap-2">
                    <Input
                      value={entryForm.customer_code || "-"}
                      disabled
                      className={cn(
                        "w-28 h-8 text-xs font-mono bg-slate-100 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                        isReadOnly
                          ? "text-slate-900 dark:text-slate-100 font-medium"
                          : "font-bold text-red-700 dark:text-red-400"
                      )}
                    />
                    <Input
                      value={entryForm.customer_name || "-"}
                      disabled
                      className="flex-1 h-8 text-xs font-medium text-slate-900 bg-slate-100 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                </div>

                {/* Locked Model / Color */}
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">
                    รุ่นรถยนต์ / สี
                  </label>
                  <Input
                    value={
                      entryForm.model_name
                        ? `${entryForm.model_name} (${entryForm.color_name || "มาตรฐาน"})`
                        : "-"
                    }
                    disabled
                    className="h-8 text-xs text-slate-900 bg-slate-100 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
              </div>
            </div>

            {/* Step 2: รายการอุปกรณ์ตกแต่ง */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-blue-600" />
                  รายการอุปกรณ์ตกแต่ง & ของแถมที่ต้องติดตั้ง
                </span>
                {!isReadOnly && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddItem}
                    className="h-7 text-xs px-2.5 gap-1 border-blue-300 text-blue-700 hover:bg-blue-50"
                  >
                    <Plus className="h-3 w-3" /> เพิ่มรายการ
                  </Button>
                )}
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <Table>
                  <TableHeader className="bg-slate-100 dark:bg-slate-800 text-xs">
                    <TableRow className="h-8">
                      <TableHead className="w-10 text-center py-1">#</TableHead>
                      <TableHead className="w-28 py-1">รหัสอุปกรณ์</TableHead>
                      <TableHead className="py-1">รายละเอียดรายการอุปกรณ์</TableHead>
                      <TableHead className="w-20 text-center py-1">จำนวน</TableHead>
                      <TableHead className="w-28 text-right py-1">ราคา/หน่วย</TableHead>
                      <TableHead className="w-28 text-right py-1">มูลค่า (บาท)</TableHead>
                      <TableHead className="w-12 text-center py-1"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-xs">
                    {entryItems.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-6 text-slate-400">
                          ยังไม่มีรายการอุปกรณ์ตกแต่ง กรุณากดปุ่ม "+ เพิ่มรายการ"
                        </TableCell>
                      </TableRow>
                    ) : (
                      entryItems.map((item, idx) => (
                        <TableRow
                          key={idx}
                          className={cn(
                            "h-9",
                            isReadOnly
                              ? "text-red-700 font-bold bg-red-50/20 hover:bg-red-50/30"
                              : "hover:bg-slate-50/50"
                          )}
                        >
                          <TableCell
                            className={cn(
                              "text-center font-mono py-1",
                              isReadOnly ? "text-red-700 font-bold" : "text-slate-500"
                            )}
                          >
                            {idx + 1}
                          </TableCell>
                          <TableCell className="py-1">
                            <Input
                              value={item.item_code}
                              disabled={isReadOnly}
                              onChange={(e) =>
                                handleItemChange(idx, "item_code", e.target.value)
                              }
                              maxLength={20}
                              className={cn(
                                "h-7 text-xs font-mono",
                                isReadOnly &&
                                  "text-red-700 font-bold bg-red-50/20 border-red-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                              )}
                            />
                          </TableCell>
                          <TableCell className="py-1">
                            <Input
                              value={item.item_name}
                              disabled={isReadOnly}
                              onChange={(e) =>
                                handleItemChange(idx, "item_name", e.target.value)
                              }
                              maxLength={60}
                              className={cn(
                                "h-7 text-xs font-medium",
                                isReadOnly &&
                                  "text-red-700 font-bold bg-red-50/20 border-red-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                              )}
                            />
                          </TableCell>
                          <TableCell className="py-1">
                            <Input
                              type="number"
                              value={item.qty}
                              disabled={isReadOnly}
                              onChange={(e) =>
                                handleItemChange(
                                  idx,
                                  "qty",
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              onFocus={(e) => e.target.select()}
                              className={cn(
                                "h-7 text-xs text-center font-mono",
                                isReadOnly &&
                                  "text-red-700 font-bold bg-red-50/20 border-red-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                              )}
                            />
                          </TableCell>
                          <TableCell className="py-1">
                            <Input
                              type="number"
                              value={item.unit_cost}
                              disabled={isReadOnly}
                              onChange={(e) =>
                                handleItemChange(
                                  idx,
                                  "unit_cost",
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              onFocus={(e) => e.target.select()}
                              className={cn(
                                "h-7 text-xs text-right font-mono",
                                isReadOnly &&
                                  "text-red-700 font-bold bg-red-50/20 border-red-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                              )}
                            />
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-mono font-bold py-1 px-3",
                              isReadOnly ? "text-red-700" : "text-slate-900"
                            )}
                          >
                            {formatCurrency(item.amount)}
                          </TableCell>
                          <TableCell className="text-center py-1">
                            {!isReadOnly && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRemoveItem(idx)}
                                className="h-6 w-6 p-0 text-slate-400 hover:text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* Step 3: ข้อมูลผู้จำหน่าย/ผู้รับเหมา & สรุปต้นทุน */}
            <div className="bg-slate-50 dark:bg-slate-900/50 p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-blue-600" />
                  ผู้จำหน่าย / ผู้รับเหมาติดตั้ง & สรุปยอดเงิน
                </span>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={handleOpenVendorLookup}
                    className="text-[11px] text-blue-600 hover:underline flex items-center gap-0.5"
                  >
                    <Search className="h-3 w-3" /> F4 ค้นหาผู้รับเหมา
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                {/* Vendor Code */}
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">
                    รหัสผู้จำหน่าย/ผู้รับเหมา
                  </label>
                  <div className="flex gap-1.5">
                    <Input
                      value={entryForm.vendor_code}
                      disabled={isReadOnly}
                      onChange={(e) =>
                        setEntryForm((prev) => ({ ...prev, vendor_code: e.target.value }))
                      }
                      maxLength={5}
                      className="h-8 text-xs font-mono font-bold text-slate-900 dark:text-slate-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                    {!isReadOnly && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleOpenVendorLookup}
                        className="h-8 px-2 border-slate-300"
                      >
                        <Search className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                {/* Vendor Name */}
                <div className="md:col-span-2">
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">
                    ชื่อผู้จำหน่าย/ผู้รับเหมาติดตั้ง
                  </label>
                  <Input
                    value={entryForm.vendor_name}
                    disabled={isReadOnly}
                    onChange={(e) =>
                      setEntryForm((prev) => ({ ...prev, vendor_name: e.target.value }))
                    }
                    className="h-8 text-xs font-medium text-slate-900 dark:text-slate-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                {/* Remarks */}
                <div className="md:col-span-2">
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">
                    หมายเหตุเพิ่มเติม
                  </label>
                  <Input
                    value={entryForm.remarks}
                    disabled={isReadOnly}
                    onChange={(e) =>
                      setEntryForm((prev) => ({ ...prev, remarks: e.target.value }))
                    }
                    maxLength={100}
                    className="h-8 text-xs text-slate-900 dark:text-slate-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                {/* VAT Toggle */}
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1 font-semibold">
                    คิดภาษีมูลค่าเพิ่ม (VAT 7%)
                  </label>
                  <select
                    value={entryForm.has_vat}
                    disabled={isReadOnly}
                    onChange={(e) =>
                      setEntryForm((prev) => ({ ...prev, has_vat: e.target.value }))
                    }
                    className="w-full h-8 text-xs px-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white text-slate-900 font-medium"
                  >
                    <option value="Y">คิด VAT 7%</option>
                    <option value="N">ไม่คิด VAT</option>
                  </select>
                </div>
              </div>

              {/* Totals Summary */}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-3 flex flex-col items-end gap-1 text-xs">
                <div className="flex justify-between w-64 text-slate-600">
                  <span>มูลค่ารวมก่อนภาษี:</span>
                  <span className="font-mono font-medium">{formatCurrency(entrySubtotal)} บาท</span>
                </div>
                <div className="flex justify-between w-64 text-slate-600">
                  <span>ภาษีมูลค่าเพิ่ม (7%):</span>
                  <span className="font-mono font-medium">{formatCurrency(entryVat)} บาท</span>
                </div>
                <div className="flex justify-between w-64 text-slate-900 dark:text-slate-100 font-bold text-sm border-t border-slate-200 pt-1">
                  <span>ยอดสุทธิทั้งสิ้น:</span>
                  <span className="font-mono text-emerald-700 dark:text-emerald-400">
                    ฿{formatCurrency(entryGrandTotal)} บาท
                  </span>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="px-6 py-3.5 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between sticky bottom-0 z-10">
            <span className="text-xs text-slate-500 font-mono">
              {isReadOnly
                ? "[ESC] ปิดหน้าต่าง (เอกสารอนุมัติหรือยกเลิกแล้ว แก้ไขไม่ได้)"
                : "[Enter] บันทึกข้อมูล | [ESC] ยกเลิก"}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setOpenEntryModal(false)}
                className="h-8 text-xs px-3 border-slate-300"
              >
                ปิดหน้าต่าง (ESC)
              </Button>
              {!isReadOnly && (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSubmitEntry}
                  disabled={isSubmitting}
                  className="h-8 text-xs px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium gap-1.5 shadow-sm"
                >
                  {isSubmitting ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  {isEditMode ? "บันทึกแก้ไขเอกสาร (Enter)" : "บันทึกสร้างใบสั่งซื้อ/ติดตั้ง (F6)"}
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── 5. Modal: ค้นหาใบขอซื้อรถยนต์ ─── */}
      <Dialog open={openBookingLookupModal} onOpenChange={setOpenBookingLookupModal}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto [&>button]:hidden">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Search className="h-4 w-4 text-blue-600" />
              ค้นหาใบขอซื้อรถยนต์
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={bookingSearch}
                onChange={(e) => setBookingSearch(e.target.value)}
                className="h-8 pl-8 text-xs"
              />
            </div>

            <div className="border border-slate-200 rounded-md overflow-hidden max-h-96 overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-50 text-xs">
                  <TableRow className="h-8">
                    <TableHead className="w-24 py-1">เลขที่ใบจอง</TableHead>
                    <TableHead className="w-24 py-1">วันที่</TableHead>
                    <TableHead className="w-24 py-1">รหัสลูกค้า</TableHead>
                    <TableHead className="py-1">ชื่อลูกค้า</TableHead>
                    <TableHead className="py-1">รุ่นรถ</TableHead>
                    <TableHead className="w-40 py-1">เลขตัวถัง (คัสซี)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs">
                  {loadingBookingOrders ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-6 text-slate-500">
                        กำลังค้นหา...
                      </TableCell>
                    </TableRow>
                  ) : bookingOrders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-6 text-slate-500">
                        ไม่พบข้อมูลใบขอซื้อรถยนต์
                      </TableCell>
                    </TableRow>
                  ) : (
                    bookingOrders
                      .filter(
                        (b) =>
                          !bookingSearch ||
                          String(b.order_no).includes(bookingSearch) ||
                          b.customer_name?.toLowerCase().includes(bookingSearch.toLowerCase()) ||
                          b.chassis_no?.toLowerCase().includes(bookingSearch.toLowerCase())
                      )
                      .map((order) => (
                        <TableRow
                          key={order.order_no}
                          onClick={() => handleSelectBookingOrder(order)}
                          className="h-8 cursor-pointer hover:bg-blue-50 transition-colors"
                        >
                          <TableCell className="font-mono font-bold text-blue-700 py-1">
                            #{order.order_no}
                          </TableCell>
                          <TableCell className="font-mono py-1">
                            {order.order_date_formatted}
                          </TableCell>
                          <TableCell className="font-mono text-red-700 font-bold py-1">
                            {order.customer_code}
                          </TableCell>
                          <TableCell className="font-medium py-1">
                            {order.customer_name}
                          </TableCell>
                          <TableCell className="py-1 text-slate-600">
                            {order.model_name}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] py-1">
                            {order.chassis_no || "-"}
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

      {/* ─── 6. Modal: ค้นหาผู้จำหน่าย/ผู้รับเหมา ─── */}
      <Dialog open={openVendorLookupModal} onOpenChange={setOpenVendorLookupModal}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto [&>button]:hidden">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Search className="h-4 w-4 text-blue-600" />
              ค้นหาผู้จำหน่าย / ผู้รับเหมาติดตั้ง
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={vendorSearch}
                onChange={(e) => setVendorSearch(e.target.value)}
                className="h-8 pl-8 text-xs"
              />
            </div>

            <div className="border border-slate-200 rounded-md overflow-hidden max-h-96 overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-50 text-xs">
                  <TableRow className="h-8">
                    <TableHead className="w-24 py-1">รหัส</TableHead>
                    <TableHead className="py-1">ชื่อผู้จำหน่าย / ผู้รับเหมา</TableHead>
                    <TableHead className="py-1">ที่อยู่</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs">
                  {loadingVendors ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-6 text-slate-500">
                        กำลังค้นหา...
                      </TableCell>
                    </TableRow>
                  ) : vendors.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-6 text-slate-500">
                        ไม่พบข้อมูลผู้จำหน่าย
                      </TableCell>
                    </TableRow>
                  ) : (
                    vendors
                      .filter(
                        (v) =>
                          !vendorSearch ||
                          v.code.includes(vendorSearch) ||
                          v.name.toLowerCase().includes(vendorSearch.toLowerCase())
                      )
                      .map((vendor) => (
                        <TableRow
                          key={vendor.code}
                          onClick={() => handleSelectVendor(vendor)}
                          className="h-8 cursor-pointer hover:bg-blue-50 transition-colors"
                        >
                          <TableCell className="font-mono font-bold text-blue-700 py-1">
                            {vendor.code}
                          </TableCell>
                          <TableCell className="font-medium py-1">{vendor.name}</TableCell>
                          <TableCell className="text-slate-500 py-1 truncate max-w-[200px]">
                            {vendor.address}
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

      {/* ─── 7. Print Preview Modal ─── */}
      <Dialog open={openPrintModal} onOpenChange={setOpenPrintModal}>
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto p-0 [&>button]:hidden">
          <DialogHeader className="px-6 py-3.5 border-b border-slate-200 bg-slate-50 sticky top-0 z-10">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Printer className="h-4 w-4 text-blue-600" />
                <DialogTitle className="text-sm font-bold text-slate-900">
                  ตัวอย่างพิมพ์: {printDoc?.doc_type_name || "ใบสั่งซื้อ/ติดตั้งอุปกรณ์ตกแต่ง"}
                </DialogTitle>
              </div>
              <Badge variant="outline" className="font-mono text-xs">
                เลขที่ #{printDoc?.doc_no}
              </Badge>
            </div>
          </DialogHeader>

          {loadingPrintDoc ? (
            <div className="py-20 text-center text-xs text-slate-500">
              <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-blue-600" />
              กำลังจัดเตรียมแบบฟอร์มเอกสาร...
            </div>
          ) : printDoc ? (
            <div className="p-8 bg-slate-100 dark:bg-slate-950 flex justify-center">
              {/* Paper representation (A4 Portrait) */}
              <div
                id="printable-area"
                ref={printableAreaRef}
                className="bg-white text-slate-900 w-[720px] min-h-[920px] p-8 shadow-md border border-slate-200 rounded-sm text-xs space-y-4"
              >
                {/* Official Company Header */}
                <div className="text-center border-b-2 border-slate-900 pb-3">
                  <h2 className="text-base font-bold tracking-wide">
                    บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)
                  </h2>
                  <p className="text-[11px] text-slate-600">
                    54/3 หมู่ 3 ต.เชิงเนิน อ.เมือง จ.ระยอง 21000 | โทร. 038-611394
                  </p>
                  <h3 className="text-sm font-bold mt-2 uppercase tracking-wider text-blue-900">
                    {printDoc.doc_type_name}
                  </h3>
                </div>

                {/* Voucher Meta Grid */}
                <div className="grid grid-cols-2 gap-x-6 gap-y-2 border border-slate-300 rounded p-3 bg-slate-50/60 text-[11px]">
                  <div>
                    <span className="text-slate-600">เลขที่ใบสั่ง: </span>
                    <strong className="font-mono text-sm text-blue-800">#{printDoc.doc_no}</strong>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-600">วันที่ติดตั้ง: </span>
                    <strong className="font-mono">{printDoc.install_date_formatted || "-"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-600">อ้างอิงใบขอซื้อรถยนต์: </span>
                    <strong className="font-mono">#{printDoc.booking_order_no}</strong>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-600">รหัสลูกค้า: </span>
                    <strong className="font-mono text-red-700">{printDoc.customer_code}</strong>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-600">ชื่อลูกค้า: </span>
                    <strong>{printDoc.customer_name}</strong>
                  </div>
                  <div className="col-span-2 border-t border-slate-200 pt-1.5 flex justify-between">
                    <div>
                      <span className="text-slate-600">เลขตัวถัง (คัสซี): </span>
                      <strong className="font-mono text-[11px]">{printDoc.chassis_no || "-"}</strong>
                    </div>
                    <div>
                      <span className="text-slate-600">รุ่น / สี: </span>
                      <strong>
                        {printDoc.model_name} ({printDoc.color_name || "-"})
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Vendor Section */}
                <div className="border border-slate-300 rounded p-3 text-[11px]">
                  <div className="flex justify-between">
                    <div>
                      <span className="text-slate-600">ผู้รับเหมา / ผู้จำหน่าย: </span>
                      <strong className="font-mono text-blue-700">[{printDoc.vendor_code}]</strong>{" "}
                      <strong>{printDoc.vendor_name}</strong>
                    </div>
                  </div>
                  <div className="text-slate-600 mt-0.5">
                    ที่อยู่: {printDoc.vendor_address || "-"}
                  </div>
                </div>

                {/* Items Table */}
                <div className="border border-slate-300 rounded overflow-hidden">
                  <table className="w-full text-[11px]">
                    <thead className="bg-slate-100 border-b border-slate-300 text-slate-700 font-semibold">
                      <tr>
                        <th className="py-1.5 px-2 text-center w-8">#</th>
                        <th className="py-1.5 px-2 text-left w-24">รหัสสินค้า</th>
                        <th className="py-1.5 px-2 text-left">รายการอุปกรณ์ตกแต่ง / งานติดตั้ง</th>
                        <th className="py-1.5 px-2 text-center w-14">จำนวน</th>
                        <th className="py-1.5 px-2 text-right w-24">ราคา/หน่วย</th>
                        <th className="py-1.5 px-2 text-right w-24">จำนวนเงิน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {printDoc.items && printDoc.items.length > 0 ? (
                        printDoc.items.map((it: any, i: number) => (
                          <tr key={i} className="h-7">
                            <td className="text-center font-mono py-1 px-2">{i + 1}</td>
                            <td className="font-mono py-1 px-2 text-slate-700">{it.item_code}</td>
                            <td className="py-1 px-2 font-medium">{it.item_name}</td>
                            <td className="text-center font-mono py-1 px-2">{it.qty}</td>
                            <td className="text-right font-mono py-1 px-2">{formatCurrency(it.unit_cost)}</td>
                            <td className="text-right font-mono font-bold py-1 px-2">
                              {formatCurrency(it.line_amount)}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr className="h-7">
                          <td className="text-center font-mono py-1 px-2">1</td>
                          <td className="font-mono py-1 px-2 text-slate-700">ACC-01</td>
                          <td className="py-1 px-2 font-medium">{printDoc.detail || "อุปกรณ์ตกแต่ง"}</td>
                          <td className="text-center font-mono py-1 px-2">1</td>
                          <td className="text-right font-mono py-1 px-2">{formatCurrency(printDoc.amount)}</td>
                          <td className="text-right font-mono font-bold py-1 px-2">
                            {formatCurrency(printDoc.amount)}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Financial Summary */}
                <div className="flex justify-between items-start pt-1 text-[11px]">
                  <div className="flex-1 pr-6">
                    <div className="border border-slate-200 rounded p-2 bg-slate-50 text-[10px] text-slate-600 space-y-0.5">
                      <p>
                        <strong>เงื่อนไข:</strong> 1. งานติดตั้งต้องเป็นไปตามมาตรฐาน ISUZU
                      </p>
                      <p>2. การเบิกจ่ายเงินต้องแนบใบสั่งนี้พร้อมใบส่งมอบงาน</p>
                    </div>
                    <p className="mt-2 text-slate-700 font-medium">
                      ({thaiBahtText(printDoc.grand_total || printDoc.amount)})
                    </p>
                  </div>

                  <div className="w-56 space-y-1 text-right border-l border-slate-200 pl-4">
                    <div className="flex justify-between text-slate-600">
                      <span>รวมมูลค่า:</span>
                      <span className="font-mono font-medium">
                        {formatCurrency(printDoc.subtotal || printDoc.amount)} บาท
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>ภาษีมูลค่าเพิ่ม (7%):</span>
                      <span className="font-mono font-medium">
                        {formatCurrency(printDoc.vat_amount || 0)} บาท
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-900 font-bold text-xs border-t border-slate-300 pt-1">
                      <span>ยอดสุทธิทั้งสิ้น:</span>
                      <span className="font-mono text-blue-900">
                        ฿{formatCurrency(printDoc.grand_total || printDoc.amount)} บาท
                      </span>
                    </div>
                  </div>
                </div>

                {/* Signatures */}
                <div className="grid grid-cols-4 gap-4 pt-10 text-center text-[10px]">
                  <div className="border-t border-slate-400 pt-1">
                    <p className="font-medium text-slate-800">ผู้จัดทำเอกสาร</p>
                    <p className="text-slate-400 text-[9px] mt-0.5">วันที่ ...../...../.....</p>
                  </div>
                  <div className="border-t border-slate-400 pt-1">
                    <p className="font-medium text-slate-800">ผู้ตรวจสอบ</p>
                    <p className="text-slate-400 text-[9px] mt-0.5">วันที่ ...../...../.....</p>
                  </div>
                  <div className="border-t border-slate-400 pt-1">
                    <p className="font-medium text-slate-800">ผู้อนุมัติ (ผู้จัดการ)</p>
                    <p className="text-slate-400 text-[9px] mt-0.5">วันที่ ...../...../.....</p>
                  </div>
                  <div className="border-t border-slate-400 pt-1">
                    <p className="font-medium text-slate-800">ผู้รับเหมาติดตั้ง</p>
                    <p className="text-slate-400 text-[9px] mt-0.5">วันที่ ...../...../.....</p>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          <DialogFooter className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between sticky bottom-0 z-10">
            <span className="text-xs text-slate-500">
              กดปุ่มพิมพ์เพื่อสั่งพิมพ์ใบสั่งติดตั้ง
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handlePrintReport}
                className="h-8 text-xs border-slate-300 text-slate-700"
              >
                <Printer className="h-3.5 w-3.5 mr-1 text-slate-600" />
                พิมพ์รายงานสรุปทั้งหมด
              </Button>
              <Button
                size="sm"
                onClick={handleExecutePrint}
                className="h-8 text-xs px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium gap-1.5 shadow-sm"
              >
                <Printer className="h-3.5 w-3.5" />
                พิมพ์ใบสั่งนี้
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setOpenPrintModal(false)}
                className="h-8 text-xs border-slate-300"
              >
                ปิดหน้าต่าง (ESC)
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── 8. Sticky Bottom Summary Footer (APM110 Standard) ─── */}
      <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_-2px_10px_rgba(0,0,0,0.05)] px-6 py-2.5 flex items-center justify-between text-xs gap-4 z-20">
        {/* Left: Summary Metrics & Hint */}
        <div className="flex items-center gap-4">
          <span className="text-slate-500 dark:text-slate-400">
            (ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล)
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            รวมทั้งหมด:{" "}
            <strong className="text-slate-900 dark:text-slate-100 font-mono">
              {filteredItems.length}
            </strong>{" "}
            รายการ
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            มูลค่ารวม:{" "}
            <strong className="text-red-700 dark:text-red-400 font-mono font-bold">
              ฿{formatCurrency(grandTotalAmount)}
            </strong>{" "}
            บาท
          </span>
          {selectedIds.size > 0 && (
            <span className="text-blue-700 dark:text-blue-400 font-medium">
              (เลือกแล้ว: {selectedIds.size} รายการ)
            </span>
          )}
        </div>

        {/* Center-Right: Pagination */}
        <div className="flex items-center gap-2">
          <span className="text-slate-500 dark:text-slate-400 text-[11px]">
            แสดงหน้าละ 10 แถว
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="h-7 w-7 p-0 border-slate-200 dark:border-slate-700"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="text-slate-600 dark:text-slate-400 text-[11px] font-mono px-1">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="h-7 w-7 p-0 border-slate-200 dark:border-slate-700"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Right: Action Buttons in APM110 Standard Order */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (activeRow) handleOpenPrintPreview(activeRow.doc_no)
              else if (items.length > 0) handleOpenPrintPreview(items[0].doc_no)
              else alert("ไม่มีรายการสำหรับดูรายละเอียด/สั่งพิมพ์")
            }}
            className="h-8 text-xs px-3 border-slate-300 hover:bg-slate-50 text-slate-700 gap-1.5"
          >
            <Printer className="h-3.5 w-3.5 text-slate-600" />
            <span>ดูรายละเอียด/สั่งพิมพ์</span>
          </Button>

          <Button
            size="sm"
            onClick={handleOpenCreate}
            className="h-8 text-xs px-3 bg-blue-600 hover:bg-blue-700 text-white font-medium gap-1.5 shadow-sm"
          >
            <span>+ เพิ่มใบสั่งซื้อ/ติดตั้ง (F1)</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/car-sales")}
            className="h-8 text-xs px-3 border-slate-300 hover:bg-slate-100 text-slate-700 font-medium gap-1"
          >
            <span>← ออก (F3)</span>
          </Button>
        </div>
      </div>
    </div>
  )
}

function round2(num: number): number {
  return Math.round(num * 100) / 100
}
