"use client"

import React, { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ArrowLeft,
  ChevronLeft, ChevronRight, XCircle,
  ShoppingCart, Building2, Printer, AlertTriangle, Eye
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import { AS400DatePicker, parseAS400Date } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency, formatDocNo, thaiBahtText } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { formatDecimal } from "@/lib/unit-conversion"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"

interface POHeader {
  status: string
  is_cancellable?: boolean
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  order_no: number
  order_date: number
  order_date_formatted: string
  delivery_date_formatted?: string
  dept_code: string
  dept_name: string
  vendor_code: string
  vendor_name: string
  warehouse_code: string
  credit_term: number
  total_qty: number
  total_amount: number
  amount_before_vat?: number
  amount_after_vat?: number
  vat_amount?: number
  item_count: number
  po_type_name?: string
  po_type_code?: string
  vat_flag?: string
  remark?: string
  first_item_code?: string
}

interface POLineItem {
  seq_no: number
  item_code: string
  item_name?: string
  color_code?: string
  chassis_no?: string
  engine_no?: string
  qty1: number
  qty2?: number
  qr1?: number
  qr2?: number
  is_locked?: boolean
  unit_cost1: number
  unit_cost1_str?: string
  unit_cost2?: number
  unit_cost2_str?: string
  note?: string
  amount: number
  status?: string
}

interface LookupOption {
  code: string
  name: string
  [key: string]: any
}

const formatCost = (val: number | string | undefined): string => {
  if (val === undefined || val === null || val === "") return "0.00"
  const num = typeof val === "string" ? parseFloat(val.replace(/,/g, "")) : val
  if (isNaN(num)) return "0.00"
  return num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export default function APM120Page() {
  const router = useRouter()

  // ── View Mode: "list" (Screen 1) or "detail" (Screen 2) ──
  const [viewMode, setViewMode] = useState<"list" | "detail">("list")

  // ── Screen 1: Filter & Listing State ──
  const [orders, setOrders] = useState<POHeader[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmountSum, setTotalAmountSum] = useState(0)
  const [selectedOrderNo, setSelectedOrderNo] = useState<number | null>(null)
  const [selectedDocCode, setSelectedDocCode] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const pageSize = 10

  // Filter Bar controls (Screen 1)
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterDept, setFilterDept] = useState("ALL")
  const [filterStatus, setFilterStatus] = useState("ALL") // ALL, A, I
  const [filterDocCode, setFilterDocCode] = useState("ALL")
  const [filterDateFrom, setFilterDateFrom] = useState(() => {
    const today = new Date()
    const m = String(today.getMonth() + 1).padStart(2, "0")
    const y = String(today.getFullYear()).slice(-2)
    return `01/${m}/${y}`
  })
  const [filterDateTo, setFilterDateTo] = useState(() => {
    const today = new Date()
    const d = String(today.getDate()).padStart(2, "0")
    const m = String(today.getMonth() + 1).padStart(2, "0")
    const y = String(today.getFullYear()).slice(-2)
    return `${d}/${m}/${y}`
  })
  const [filterSearch, setFilterSearch] = useState("")
  const [filterAction, setFilterAction] = useState<"REPRINT" | "CANCEL">("REPRINT")
  const [actionTargetMode, setActionTargetMode] = useState<"reprint" | "cancel">("reprint")

  // ── Lookups ──
  const [companies, setCompanies] = useState<LookupOption[]>([])
  const [branches, setBranches] = useState<LookupOption[]>([])
  const [departments, setDepartments] = useState<LookupOption[]>([])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])
  const [docTypes, setDocTypes] = useState<LookupOption[]>([])

  // Filtered branches based on selected company
  const filterBranches = useMemo(() => {
    if (!filterCompany || filterCompany === "ALL") return branches
    return branches.filter((b: any) => !b.company_code || b.company_code === filterCompany)
  }, [branches, filterCompany])

  // ── Screen 2: Order Detail State (Unified Layout matching APM110 Form Mode) ──
  const [orderNo, setOrderNo] = useState("")
  const [poType, setPoType] = useState<"Y" | "N">("Y") // Y = Car, N = Other
  const [docCode, setDocCode] = useState("501")
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [deptCode, setDeptCode] = useState("01")
  const [poDate, setPoDate] = useState("12/10/26")
  const [orderStatus, setOrderStatus] = useState("A")
  const [txnMonth, setTxnMonth] = useState("10/26")

  // Vendor & Commercial Terms
  const [vendorCode, setVendorCode] = useState("")
  const [vendorName, setVendorName] = useState("")
  const [vendorAddress1, setVendorAddress1] = useState("")
  const [vendorAddress2, setVendorAddress2] = useState("")
  const [taxBranchLine, setTaxBranchLine] = useState("")
  const [contactPerson, setContactPerson] = useState("")
  const [creditTerm, setCreditTerm] = useState(30)
  const [deliveryDueDate, setDeliveryDueDate] = useState("")
  const [vatType, setVatType] = useState<"I" | "E" | "N">("I")
  const [warehouse, setWarehouse] = useState("GD1")
  const [shipToBranch, setShipToBranch] = useState("00")
  const [reqNo, setReqNo] = useState("")
  const [noteDesc, setNoteDesc] = useState("")
  const [lineItems, setLineItems] = useState<POLineItem[]>([])

  // Search filter in Items Table
  const [itemSearchText, setItemSearchText] = useState("")

  // ── Modals State ──
  const [cancelModalOpen, setCancelModalOpen] = useState(false)
  const [targetCancelOrder, setTargetCancelOrder] = useState<POHeader | null>(null)
  const [cancelling, setCancelling] = useState(false)

  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [printPOData, setPrintPOData] = useState<any>(null)

  // ── Initial Load of Lookups from apm110/lookups ──
  useEffect(() => {
    const fetchLookups = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/purchasing/apm110/lookups`)
        if (res.ok) {
          const data = await res.json()
          setCompanies(data.companies || [])
          setBranches(data.branches || [])
          setDepartments(data.departments || [])
          setWarehouses(data.warehouses || [])
          if (data.doc_types) setDocTypes(data.doc_types)
        }
      } catch (e) {
        console.error("Failed to load lookups", e)
      }
    }
    fetchLookups()
  }, [])

  // ── Fetch Orders List (Screen 1) ──
  const fetchOrders = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (filterCompany && filterCompany !== "ALL") params.append("company_code", filterCompany)
      if (filterBranch && filterBranch !== "ALL") params.append("branch_code", filterBranch)
      if (filterDept && filterDept !== "ALL") params.append("dept_code", filterDept)
      if (filterDocCode && filterDocCode !== "ALL") params.append("doc_code", filterDocCode)
      if (filterStatus && filterStatus !== "ALL") params.append("status", filterStatus)
      if (filterDateFrom) params.append("date_from", filterDateFrom)
      if (filterDateTo) params.append("date_to", filterDateTo)
      if (filterSearch) params.append("search", filterSearch)
      if (filterAction) params.append("action_mode", filterAction)
      params.append("limit", String(pageSize))
      params.append("offset", String((page - 1) * pageSize))

      const res = await fetch(`${API_BASE}/api/purchasing/apm120/orders?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setOrders(data.items || [])
        setTotalCount(data.total || 0)
        setTotalAmountSum(data.total_amount_sum || 0)
        if (data.items && data.items.length > 0) {
          setSelectedOrderNo(data.items[0].order_no)
          setSelectedDocCode(data.items[0].doc_code || null)
        } else {
          setSelectedOrderNo(null)
          setSelectedDocCode(null)
        }
      }
    } catch (e) {
      console.error("Failed to fetch orders", e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchOrders()
  }, [page, filterCompany, filterBranch, filterDept, filterDocCode, filterStatus, filterDateFrom, filterDateTo, filterAction])

  // ── Open Screen 2 to View/Reprint/Cancel Detail ──
  const handleOpenOrderDetail = async (targetOrderNo: number | string, mode?: "reprint" | "cancel", targetDocCode?: string) => {
    if (!targetOrderNo || targetOrderNo === "undefined") return
    if (mode) {
      setActionTargetMode(mode)
    } else {
      setActionTargetMode(filterAction === "CANCEL" ? "cancel" : "reprint")
    }
    setLoading(true)
    try {
      const q = new URLSearchParams()
      const dcd = targetDocCode || selectedDocCode || (filterDocCode !== "ALL" ? filterDocCode : "")
      if (dcd) q.append("doc_code", dcd)
      if (filterCompany && filterCompany !== "ALL") q.append("company_code", filterCompany)
      if (filterBranch && filterBranch !== "ALL") q.append("branch_code", filterBranch)
      const qs = q.toString() ? `?${q.toString()}` : ""
      const res = await fetch(`${API_BASE}/api/purchasing/apm120/orders/${targetOrderNo}${qs}`)
      if (res.ok) {
        const data = await res.json()
        const h = data.header || {}
        setOrderNo(String(h.order_no || targetOrderNo))
        setPoDate(h.order_date_formatted || "12/10/26")
        setCompanyCode(h.company_code || "99")
        setBranchCode(h.branch_code || "00")
        setDeptCode(h.dept_code || "01")
        setWarehouse(h.warehouse_code || "GD1")
        setCreditTerm(Number(h.credit_term || 30))
        setDocCode(h.doc_code || "501")
        setPoType(h.doc_code === "501" ? "Y" : "N")

        const rawVat = (h.vat_flag || "Y").toUpperCase()
        if (rawVat === "N") {
          setVatType("N")
        } else if (rawVat === "E") {
          setVatType("E")
        } else {
          setVatType("I")
        }

        setReqNo(h.req_no || "")
        setShipToBranch(h.ship_to_branch || "00")
        setOrderStatus(h.status || h.STSOT3 || "A")
        setContactPerson(h.customer_name || h.customer_code || "")
        setDeliveryDueDate(h.delivery_date_formatted || h.order_date_formatted || "")

        const parts = parseAS400Date(h.order_date_formatted || "")
        if (parts) {
          setTxnMonth(`${String(parts.month).padStart(2, "0")}/${String(parts.year).slice(-2)}`)
        } else {
          setTxnMonth("10/26")
        }

        setNoteDesc([h.desc1, h.desc2, h.desc3].filter(Boolean).join(" "))

        // Vendor details
        setVendorCode(h.vendor_code || "")
        setVendorName(h.vendor_name || "")
        setVendorAddress1(h.vendor_address1 || "")
        setVendorAddress2(h.vendor_address2 || "")
        setTaxBranchLine(h.full_tax_branch_line || "สำนักงานใหญ่")

        // Lines (AS/400 format)
        const rawLines = data.lines || []
        const lines: POLineItem[] = rawLines.map((l: any, idx: number) => {
          const q1 = Number(l.qty1 !== undefined ? l.qty1 : (l.order_qty ?? 0))
          const q2 = Number(l.qty2 || 0)
          const qr1 = Number(l.qr1 !== undefined ? l.qr1 : q1)
          const qr2 = Number(l.qr2 !== undefined ? l.qr2 : q2)
          const u1 = Number(l.unit_cost1 !== undefined ? l.unit_cost1 : (l.unit_price || 0))
          const u2 = Number(l.unit_cost2 || 0)
          const amt = (q1 * u1 + q2 * u2 > 0) ? Math.round(((q1 * u1) + (q2 * u2)) * 100) / 100 : Number(l.amount || 0)
          const iCode = (l.item_code || l.product_code || "").trim()
          const iName = (l.item_name || l.product_name || iCode).trim()
          const noteVal = (l.note || "").trim()
          return {
            seq_no: Number(l.seq_no || idx + 1),
            item_code: iCode,
            item_name: iName,
            color_code: (l.color_code || "").trim(),
            chassis_no: (l.frame_no || l.chassis_no || "").trim(),
            engine_no: (l.engine_no || "").trim(),
            qty1: q1,
            qty2: q2,
            qr1: qr1,
            qr2: qr2,
            is_locked: l.is_locked,
            unit_cost1: u1,
            unit_cost1_str: formatCost(u1),
            unit_cost2: u2,
            unit_cost2_str: formatDecimal(u2, 3),
            note: noteVal,
            amount: amt,
            status: l.status || "A",
          }
        })
        setLineItems(lines)

        setViewMode("detail")
      } else {
        alert("ไม่สามารถดึงข้อมูลใบสั่งซื้อนี้ได้")
      }
    } catch (e) {
      console.error("Failed to load order detail", e)
      alert("เกิดข้อผิดพลาดในการโหลดข้อมูลใบสั่งซื้อ")
    } finally {
      setLoading(false)
    }
  }

  // ── Calculation of Totals (Active items only) ──
  const activeLineItems = useMemo(() => {
    return orderStatus === "I" ? [] : lineItems.filter(item => (item.status || "A") !== "I")
  }, [lineItems, orderStatus])

  const subTotal = useMemo(() => {
    return activeLineItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
  }, [activeLineItems])

  const totalDiscount = 0.00

  const { netBeforeVat, vatAmount, grandTotal } = useMemo(() => {
    const gross = subTotal - totalDiscount
    if (gross <= 0) {
      return { netBeforeVat: 0.00, vatAmount: 0.00, grandTotal: 0.00 }
    }
    if (vatType === "I") {
      // รวมใน (Include): gross คือยอดรวมสุทธิ -> ถอดภาษี 7/107
      const vat = Math.round((gross * 7 / 107) * 100) / 100
      const net = Math.round((gross - vat) * 100) / 100
      return { netBeforeVat: net, vatAmount: vat, grandTotal: gross }
    } else if (vatType === "E") {
      // แยกนอก (Exclude): gross คือยอดก่อนภาษี -> คิด VAT 7% เพิ่ม
      const vat = Math.round((gross * 0.07) * 100) / 100
      const total = Math.round((gross + vat) * 100) / 100
      return { netBeforeVat: gross, vatAmount: vat, grandTotal: total }
    } else {
      // ไม่มีภาษี (No VAT)
      return { netBeforeVat: gross, vatAmount: 0.00, grandTotal: gross }
    }
  }, [subTotal, totalDiscount, vatType])

  // ── Handle Action: Reprint PO (Enter) ──
  const handleReprintOrder = (targetPO?: POHeader) => {
    if (viewMode === "list") {
      const poToPrint = targetPO || orders.find(o => o.order_no === selectedOrderNo && (!selectedDocCode || o.doc_code === selectedDocCode))
      if (!poToPrint) {
        alert("กรุณาเลือกใบสั่งซื้อที่ต้องการพิมพ์ซ้ำ")
        return
      }
      const q = new URLSearchParams()
      if (poToPrint.doc_code) q.append("doc_code", poToPrint.doc_code)
      if (poToPrint.company_code) q.append("company_code", poToPrint.company_code)
      if (poToPrint.branch_code) q.append("branch_code", poToPrint.branch_code)
      const qs = q.toString() ? `?${q.toString()}` : ""
      fetch(`${API_BASE}/api/purchasing/apm120/orders/${poToPrint.order_no}${qs}`)
        .then(r => r.json())
        .then(data => {
          const rawLines = data.lines || []
          const isHdrCancelled = (data.header?.status || data.header?.STSOT3 || poToPrint.status) === "I"
          const activeRawLines = isHdrCancelled
            ? []
            : rawLines.filter((l: any) => (l.status || "A") !== "I")

          const lines = activeRawLines.map((l: any, idx: number) => {
            const q1 = Number(l.qty1 !== undefined ? l.qty1 : 0)
            const q2 = Number(l.qty2 !== undefined ? l.qty2 : 0)
            const u1 = Number(l.unit_cost1 !== undefined ? l.unit_cost1 : 0)
            const u2 = Number(l.unit_cost2 !== undefined ? l.unit_cost2 : 0)
            const amt = Number(l.amount || (q1 * u1 + q2 * u2) || 0)
            return {
              seq_no: idx + 1,
              item_code: (l.item_code || "").trim(),
              item_name: (l.item_name || l.note || "สินค้าทั่วไป").trim(),
              note: (l.note || "").trim(),
              qty1: q1,
              qty2: q2,
              unit_cost1: u1,
              unit_cost2: u2,
              amount: amt,
              chassis_no: (l.frame_no || l.chassis_no || "").trim(),
              engine_no: (l.engine_no || "").trim(),
              color_code: (l.color_code || "").trim()
            }
          })
          const sTot = lines.reduce((sum: number, it: any) => sum + it.amount, 0)
          const vType = (data.header?.vat_flag || "Y").toUpperCase()
          let net = sTot
          let vat = 0
          let gTot = sTot

          if (vType === "I") {
            vat = Math.round((sTot * 7 / 107) * 100) / 100
            net = Math.round((sTot - vat) * 100) / 100
            gTot = sTot
          } else if (vType === "E") {
            vat = Math.round((sTot * 0.07) * 100) / 100
            gTot = Math.round((sTot + vat) * 100) / 100
          }

          const noteText = [data.header?.desc1, data.header?.desc2, data.header?.desc3].filter(Boolean).join("\n")

          setPrintPOData({
            order_no: data.header?.order_no || poToPrint.order_no,
            order_date: data.header?.order_date_formatted || poToPrint.order_date_formatted,
            vendor_code: (data.header?.vendor_code || poToPrint.vendor_code || "").trim(),
            vendor_name: (data.header?.vendor_name || poToPrint.vendor_name || "").trim(),
            tax_branch: data.header?.full_tax_branch_line || "สำนักงานใหญ่ / 0105517012921",
            address: `${data.header?.vendor_address1 || ""} ${data.header?.vendor_address2 || ""}`.trim() || "-",
            dept_name: data.header?.dept_name || poToPrint.dept_name || `แผนก ${data.header?.dept_code || "01"}`,
            credit_term: data.header?.credit_term || poToPrint.credit_term || 30,
            items: lines,
            note_desc: noteText,
            subtotal: vType === "I" ? net : sTot,
            discount: 0,
            vat: vat,
            grand_total: gTot,
            th_baht: thaiBahtText(gTot)
          })
          setPrintModalOpen(true)
        })
        .catch(e => {
          console.error("Print error", e)
          alert("เกิดข้อผิดพลาดในการโหลดข้อมูลพิมพ์ใบสั่งซื้อ")
        })
    } else {
      // Screen 2
      const activeItems = orderStatus === "I" ? [] : lineItems.filter((it: any) => (it.status || "A") !== "I")
      const noteText = noteDesc

      setPrintPOData({
        order_no: Number(orderNo),
        order_date: poDate,
        vendor_code: vendorCode,
        vendor_name: vendorName,
        tax_branch: taxBranchLine,
        address: `${vendorAddress1} ${vendorAddress2}`.trim() || "-",
        dept_name: departments.find(d => d.code === deptCode)?.name || `แผนก ${deptCode}`,
        credit_term: creditTerm,
        items: activeItems,
        note_desc: noteText,
        subtotal: vatType === "I" ? netBeforeVat : subTotal,
        discount: totalDiscount,
        vat: vatAmount,
        grand_total: grandTotal,
        th_baht: thaiBahtText(grandTotal)
      })
      setPrintModalOpen(true)
    }
  }

  // ── Condition Check for Cancellation (AS/400 APM120: Every item QO1=QR1 and QO2=QR2) ──
  const isOrderCancellable = useMemo(() => {
    if (orderStatus === "I") return false
    if (lineItems.length === 0) return true
    return lineItems.every(l => Number(l.qty1) === Number(l.qr1) && Number(l.qty2) === Number(l.qr2))
  }, [orderStatus, lineItems])

  // ── Handle Action: Cancel Order (F4) ──
  const handleOpenCancelDialog = (targetPO?: POHeader) => {
    if (viewMode === "list") {
      const poToCancel = targetPO || orders.find(o => o.order_no === selectedOrderNo && (!selectedDocCode || o.doc_code === selectedDocCode))
      if (!poToCancel) {
        alert("กรุณาเลือกใบสั่งซื้อที่ต้องการยกเลิก")
        return
      }
      if (poToCancel.status === "I") {
        alert(`ใบสั่งซื้อ #${formatDocNo(poToCancel.order_no)} ได้ถูกยกเลิกไปแล้ว`)
        return
      }
      if (poToCancel.is_cancellable === false) {
        alert(`ไม่สามารถยกเลิกใบสั่งซื้อ #${formatDocNo(poToCancel.order_no)} ได้ เนื่องจากมีการรับสินค้าไปแล้วบางส่วนหรือทั้งหมด (เงื่อนไขการยกเลิกคือทุกรายการต้อง QO1=QR1 และ QO2=QR2)`)
        return
      }
      setTargetCancelOrder(poToCancel)
      setCancelModalOpen(true)
    } else {
      // Screen 2
      if (orderStatus === "I") {
        alert(`ใบสั่งซื้อ #${formatDocNo(orderNo)} ได้ถูกยกเลิกไปแล้ว`)
        return
      }
      if (!isOrderCancellable) {
        alert(`ไม่สามารถยกเลิกใบสั่งซื้อ #${formatDocNo(orderNo)} ได้ เนื่องจากมีการรับสินค้าไปแล้วบางส่วนหรือทั้งหมด (เงื่อนไขการยกเลิกคือทุกรายการต้อง QO1=QR1 และ QO2=QR2)`)
        return
      }
      setTargetCancelOrder({
        order_no: Number(orderNo),
        doc_code: docCode,
        company_code: companyCode,
        branch_code: branchCode,
        order_date_formatted: poDate,
        vendor_name: vendorName,
        total_amount: grandTotal,
        status: orderStatus
      } as POHeader)
      setCancelModalOpen(true)
    }
  }

  const handleConfirmCancelOrder = async () => {
    if (!targetCancelOrder) return
    setCancelling(true)
    try {
      const q = new URLSearchParams()
      if (targetCancelOrder.doc_code) q.append("doc_code", targetCancelOrder.doc_code)
      if (targetCancelOrder.company_code) q.append("company_code", targetCancelOrder.company_code)
      if (targetCancelOrder.branch_code) q.append("branch_code", targetCancelOrder.branch_code)
      const qs = q.toString() ? `?${q.toString()}` : ""
      const res = await fetch(`${API_BASE}/api/purchasing/apm120/orders/${targetCancelOrder.order_no}/cancel${qs}`, {
        method: "POST"
      })
      if (res.ok) {
        const result = await res.json()
        alert(result.message || `ยกเลิกใบสั่งซื้อ #${formatDocNo(targetCancelOrder.order_no)} เรียบร้อยแล้ว`)
        setCancelModalOpen(false)
        setTargetCancelOrder(null)
        if (viewMode === "detail") {
          setOrderStatus("I")
        }
        fetchOrders()
      } else {
        const err = await res.json()
        alert(`เกิดข้อผิดพลาดในการยกเลิก: ${err.detail || "ไม่สามารถยกเลิกได้"}`)
      }
    } catch (e) {
      console.error("Cancel error", e)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setCancelling(false)
    }
  }

  // ── Global Keyboard Shortcuts (F3, F12, F4, Enter) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // F3: Exit to /purchasing or back to list
      if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "detail") {
          setViewMode("list")
        } else {
          router.push("/purchasing")
        }
      }
      // F12: Return to list or refresh
      if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "detail") {
          setViewMode("list")
        } else {
          fetchOrders()
        }
      }
      // F4: Cancel selected PO
      if (e.key === "F4") {
        if (viewMode === "detail" && actionTargetMode === "reprint") {
          return
        }
        e.preventDefault()
        handleOpenCancelDialog()
      }
      // Enter in list view: Open detail
      if (e.key === "Enter" && viewMode === "list" && selectedOrderNo && !cancelModalOpen && !printModalOpen) {
        e.preventDefault()
        handleOpenOrderDetail(selectedOrderNo, filterAction === "CANCEL" ? "cancel" : "reprint", selectedDocCode || undefined)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [viewMode, selectedOrderNo, selectedDocCode, router, cancelModalOpen, printModalOpen, orderStatus, orderNo, filterAction, actionTargetMode])

  // Filtered line items by search box in Items Table
  const displayedLineItems = useMemo(() => {
    if (!itemSearchText.trim()) return lineItems
    const t = itemSearchText.trim().toLowerCase()
    return lineItems.filter(it =>
      it.item_code.toLowerCase().includes(t) ||
      (it.item_name || "").toLowerCase().includes(t) ||
      (it.note || "").toLowerCase().includes(t) ||
      (it.chassis_no || "").toLowerCase().includes(t) ||
      (it.engine_no || "").toLowerCase().includes(t) ||
      (it.color_code || "").toLowerCase().includes(t)
    )
  }, [lineItems, itemSearchText])

  const totalPages = Math.ceil(totalCount / pageSize) || 1

  return (
    <div className={`flex flex-col ${viewMode === "list" ? "h-full overflow-hidden" : "min-h-[calc(100vh-4rem)]"} bg-background text-slate-800 dark:text-slate-200`}>

      {/* ========================================================================= */}
      {/* SCREEN 1: ผังงาน-ยกเลิกหรือพิมพ์ใบสั่งซื้อ (APM120 List View - Fixed Footer)  */}
      {/* ========================================================================= */}
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">

          {/* Top Title / Breadcrumb (shrink-0) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-blue-600/10 text-blue-600 rounded">
                <ShoppingCart className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground tracking-tight">
                    ผังงาน-ยกเลิกหรือพิมพ์ใบสั่งซื้อ (APM120 — Reprint / Cancel PO Workflow)
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] text-blue-600 bg-blue-500/10 border-blue-500/30">
                    APM120
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{totalCount}</strong> รายการ · ยอดรวมสะสม <strong className="font-mono text-foreground">{formatCurrency(totalAmountSum)}</strong> บาท
                </div>
              </div>
            </div>

            {/* Zero-Action Clean Top Right */}
            <div className="flex items-center gap-2" />
          </div>

          {/* Filter Panel (shrink-0 - Fixed Dropdown Options from apm110/lookups) */}
          <div className="bg-card border-b border-border p-2.5 text-xs shrink-0">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 mb-2">
              {/* บริษัท */}
              <div className="flex items-center gap-2">
                <span className="w-16 font-medium text-muted-foreground text-right shrink-0">บริษัท:</span>
                <select
                  value={filterCompany}
                  onChange={(e) => { setFilterCompany(e.target.value); setPage(1); }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">ทุกบริษัท (ALL)</option>
                  {companies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* สาขา */}
              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">สาขา:</span>
                <select
                  value={filterBranch}
                  onChange={(e) => { setFilterBranch(e.target.value); setPage(1); }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">ทุกสาขา (ALL)</option>
                  {filterBranches.map((b) => {
                    const code = b.code || b.branch_code
                    return (
                      <option key={code} value={code}>
                        {code} — {b.name}
                      </option>
                    )
                  })}
                </select>
              </div>

              {/* แผนก */}
              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">แผนก:</span>
                <select
                  value={filterDept}
                  onChange={(e) => { setFilterDept(e.target.value); setPage(1); }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">ทุกแผนก (ALL)</option>
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* ประเภทใบสั่งซื้อ */}
              <div className="flex items-center gap-2">
                <span className="w-24 font-medium text-muted-foreground text-right shrink-0">ประเภทใบสั่งซื้อ:</span>
                <select
                  value={filterDocCode}
                  onChange={(e) => { setFilterDocCode(e.target.value); setPage(1); }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">ทั้งหมด (501 - 504)</option>
                  {docTypes.length > 0 ? (
                    docTypes.map((dt) => (
                      <option key={dt.code} value={dt.code}>
                        {dt.code} {dt.name}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="501">501 เอกสารใบสั่งซื้อ (รถยนต์)</option>
                      <option value="502">502 เอกสารใบสั่งซื้อ(ทั่วไป)</option>
                      <option value="503">503 การติดตั้งของแถม</option>
                      <option value="504">504 แคมเปญ TIS</option>
                    </>
                  )}
                </select>
              </div>
            </div>

            {/* Row 2: สถานะเอกสาร, ช่วงระหว่างวันที่ และ ค้นหาเลขที่/ผู้ขาย */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-border items-center">
              {/* สถานะเอกสาร */}
              <div className="md:col-span-3 flex items-center gap-2">
                <span className="w-20 font-medium text-muted-foreground text-right shrink-0">สถานะเอกสาร:</span>
                <select
                  value={filterStatus}
                  onChange={(e) => { setFilterStatus(e.target.value); setPage(1); }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="A">ปกติ</option>
                  <option value="I">ยกเลิก</option>
                </select>
              </div>

              {/* ช่วงระหว่างวันที่ */}
              <div className="md:col-span-5 flex items-center gap-2">
                <span className="w-20 font-medium text-muted-foreground text-right shrink-0">จากวันที่:</span>
                <div className="w-32">
                  <AS400DatePicker
                    value={filterDateFrom}
                    onChange={(val) => { setFilterDateFrom(val); setPage(1); }}
                    className="w-full text-xs"
                  />
                </div>
                <span className="text-muted-foreground shrink-0">ถึง:</span>
                <div className="w-32">
                  <AS400DatePicker
                    value={filterDateTo}
                    onChange={(val) => { setFilterDateTo(val); setPage(1); }}
                    className="w-full text-xs"
                  />
                </div>
              </div>

              {/* การจัดการ (Action Mode Dropdown) */}
              <div className="md:col-span-4 flex items-center justify-end gap-2">
                <span className="font-medium text-muted-foreground shrink-0">การจัดการ:</span>
                <select
                  value={filterAction}
                  onChange={(e) => {
                    setFilterAction(e.target.value as "REPRINT" | "CANCEL")
                    setPage(1)
                  }}
                  className="w-48 bg-background border border-border rounded px-2.5 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium h-7"
                >
                  <option value="REPRINT">พิมพ์ซ้ำ</option>
                  <option value="CANCEL">ยกเลิก</option>
                </select>
              </div>
            </div>
          </div>

          {/* Main Table (flex-1 overflow-auto border-b border-border bg-card shadow-inner) */}
          <div className="flex-1 overflow-auto border-b border-border bg-card shadow-inner">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border">
                <TableRow className="h-7 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">ลำดับ</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px]">สถานะ</TableHead>
                  {/* ประเภทใบสั่งซื้อ อยู่หลังสถานะ ตามคำขอ */}
                  <TableHead className="w-28 text-center font-semibold text-[11px]">ประเภทใบสั่งซื้อ</TableHead>
                  <TableHead className="w-24 text-center font-semibold text-[11px] font-mono">เลขที่ใบสั่งซื้อ</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px] font-mono">วันที่</TableHead>
                  <TableHead className="w-28 font-semibold text-[11px]">แผนก</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px] font-mono">รหัสผู้ขาย</TableHead>
                  <TableHead className="min-w-[180px] font-semibold text-[11px]">ชื่อผู้แทนจำหน่าย</TableHead>
                  <TableHead className="w-16 text-center font-semibold text-[11px]">คลัง</TableHead>
                  <TableHead className="w-24 text-right font-semibold text-[11px] font-mono">ก่อนภาษี</TableHead>
                  <TableHead className="w-24 text-right font-semibold text-[11px] font-mono">หลังภาษี</TableHead>
                  <TableHead className="w-36 text-center font-semibold text-[11px]">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-64 text-center text-xs text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin text-blue-600" />
                        <span>กำลังดึงข้อมูลใบสั่งซื้อ...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : orders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-64 text-center text-xs text-muted-foreground">
                      ไม่พบข้อมูลใบสั่งซื้อตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  orders.map((po, index) => {
                    const isSelected = selectedOrderNo === po.order_no && (!selectedDocCode || selectedDocCode === po.doc_code)
                    const isCancelled = po.status === "I"
                    const isCar = po.po_type_code === "Y" || po.doc_code === "501"
                    return (
                      <TableRow
                        key={`${po.doc_code}-${po.order_no}`}
                        onClick={() => {
                          setSelectedOrderNo(po.order_no)
                          setSelectedDocCode(po.doc_code || null)
                        }}
                        onDoubleClick={() => handleOpenOrderDetail(po.order_no, filterAction === "CANCEL" ? "cancel" : "reprint", po.doc_code)}
                        className={cn(
                          "h-8 py-1 px-2.5 cursor-pointer text-xs transition-colors border-b border-border/50",
                          isSelected
                            ? "bg-blue-500/10 hover:bg-blue-500/15 font-medium"
                            : "hover:bg-muted/40",
                          index % 2 === 1 && !isSelected && "bg-muted/15",
                          isCancelled && "opacity-75"
                        )}
                        title={filterAction === "CANCEL" ? "ดับเบิลคลิกเพื่อดูรายละเอียด / ขอยกเลิก (Enter)" : "ดับเบิลคลิกเพื่อดูรายละเอียด / พิมพ์ซ้ำ (Enter)"}
                      >
                        <TableCell className="font-mono text-center text-muted-foreground text-[10px] py-1 px-2">
                          {(page - 1) * pageSize + index + 1}
                        </TableCell>

                        {/* สถานะ */}
                        <TableCell className="text-center">
                          {isCancelled ? (
                            <Badge variant="destructive" className="text-[10px] px-2 py-0.5 bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-100 font-medium">
                              ยกเลิก
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] px-2 py-0.5 bg-emerald-50 text-emerald-700 border-emerald-300 font-medium">
                              ปกติ
                            </Badge>
                          )}
                        </TableCell>

                        {/* ประเภทใบสั่งซื้อ (อยู่หลังสถานะ) */}
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={`text-[10px] px-1.5 py-0 font-normal ${isCar
                              ? "border-purple-400 bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300"
                              : po.doc_code === "503"
                                ? "border-emerald-400 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                                : po.doc_code === "504"
                                  ? "border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                                  : "border-blue-400 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                              }`}
                          >
                            {po.po_type_name || (isCar ? "ใบสั่งซื้อ (รถยนต์)" : "ใบสั่งซื้อ (ทั่วไป)")}
                          </Badge>
                        </TableCell>

                        <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                          {formatDocNo(po.order_no)}
                        </TableCell>

                        <TableCell className="text-center font-mono">
                          {po.order_date_formatted || "-"}
                        </TableCell>

                        <TableCell className="truncate max-w-[130px]" title={po.dept_name}>
                          {po.dept_name}
                        </TableCell>

                        <TableCell className="text-center font-mono text-muted-foreground">
                          {po.vendor_code}
                        </TableCell>

                        <TableCell className="truncate max-w-[200px] font-medium" title={po.vendor_name}>
                          {po.vendor_name}
                        </TableCell>

                        <TableCell className="text-center font-mono text-muted-foreground">
                          {po.warehouse_code}
                        </TableCell>

                        <TableCell className="text-right font-mono font-medium text-foreground">
                          {formatCurrency(
                            po.amount_before_vat !== undefined
                              ? po.amount_before_vat
                              : (po.vat_flag === "I"
                                ? Math.round((po.total_amount - (po.total_amount * 7 / 107)) * 100) / 100
                                : po.total_amount)
                          )}
                        </TableCell>

                        <TableCell className="text-right font-mono font-bold text-foreground">
                          {formatCurrency(
                            po.amount_after_vat !== undefined
                              ? po.amount_after_vat
                              : (po.vat_flag === "N"
                                ? po.total_amount
                                : po.vat_flag === "I"
                                  ? po.total_amount
                                  : Math.round((po.total_amount * 1.07) * 100) / 100)
                          )}
                        </TableCell>

                        {/* Action Buttons */}
                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center">
                            {filterAction === "REPRINT" ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                title="พิมพ์ซ้ำ (Reprint)"
                                onClick={() => handleOpenOrderDetail(po.order_no, "reprint", po.doc_code)}
                                className="h-6 px-2 text-[11px] text-blue-600 border-blue-200 hover:bg-blue-50 flex items-center gap-1 font-medium"
                              >
                                <Printer className="w-3 h-3" />
                                <span>พิมพ์ซ้ำ</span>
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                title="ยกเลิก (Cancel)"
                                disabled={isCancelled}
                                onClick={() => {
                                  if (isCancelled) {
                                    alert(`ใบสั่งซื้อ #${formatDocNo(po.order_no)} ได้ถูกยกเลิกไปแล้ว`)
                                    return
                                  }
                                  handleOpenOrderDetail(po.order_no, "cancel", po.doc_code)
                                }}
                                className={cn(
                                  "h-6 px-2 text-[11px] flex items-center gap-1 font-medium",
                                  isCancelled
                                    ? "text-slate-400 border-slate-200 cursor-not-allowed"
                                    : "text-rose-600 border-rose-200 hover:bg-rose-50"
                                )}
                              >
                                <XCircle className="w-3 h-3" />
                                <span>ยกเลิก</span>
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Footer — Pinned Action Bar & Pagination (shrink-0 exactly matching Image 2) */}
          <div className="border-t bg-muted/5 shrink-0">
            {/* Pagination Row */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">
                  ทั้งหมด: <strong className="text-foreground font-mono">{totalCount.toLocaleString()}</strong> รายการ (แสดงหน้าละ {pageSize} แถว)
                  {totalAmountSum > 0 && (
                    <span className="ml-2 text-slate-500 font-mono">
                      · ยอดรวมสะสม <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(totalAmountSum)}</strong> บาท
                    </span>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-muted-foreground font-mono">
                  หน้า {page} / {totalPages}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    className="h-6 w-6 p-0"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    className="h-6 w-6 p-0"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Function Keys Row (เหลือ ออก F3 ปุ่มเดียว) */}
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-[11px] text-muted-foreground">
                {filterAction === "CANCEL"
                  ? "(ดับเบิลคลิกแถวในตารางเพื่อดูข้อมูลหรือขอยกเลิก)"
                  : "(ดับเบิลคลิกแถวในตารางเพื่อดูข้อมูลหรือพิมพ์ซ้ำ)"}
              </span>

              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => router.push("/purchasing")}
              >
                <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
              </Button>
            </div>
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* SCREEN 2: หน้ารายละเอียดใบสั่งซื้อ (Unified Layout matching Image 4 APM110)  */}
      {/* ========================================================================= */}
      {viewMode === "detail" && (
        <div className="p-4 flex flex-col gap-3 max-w-[1600px] mx-auto w-full">

          {/* Form Header Navigation */}
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 border-slate-300"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>กลับหน้าเดิม</span>
              </Button>
              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  รายละเอียดใบสั่งซื้อ #{orderNo}
                </span>
                {orderStatus === "I" ? (
                  <Badge variant="destructive" className="text-[10px] px-2 py-0.5 bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-100 font-medium">
                    ยกเลิก
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] px-2 py-0.5 bg-emerald-50 text-emerald-700 border-emerald-300 font-medium">
                    ปกติ
                  </Badge>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {actionTargetMode === "reprint" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleReprintOrder()}
                  className="text-xs h-8 px-3 flex items-center gap-1.5 border-blue-400 text-blue-700 hover:bg-blue-50 font-medium"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์เอกสาร</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={orderStatus === "I" || !isOrderCancellable}
                  title={!isOrderCancellable ? "ไม่สามารถยกเลิกได้ เนื่องจากมีการรับสินค้าไปแล้วบางส่วนหรือทั้งหมด (เงื่อนไขการยกเลิกคือทุกรายการต้อง QO1=QR1 และ QO2=QR2)" : "ขอยกเลิก (F4)"}
                  onClick={() => handleOpenCancelDialog()}
                  className={cn(
                    "text-xs h-8 px-4 flex items-center gap-1.5 font-medium",
                    orderStatus === "I" || !isOrderCancellable
                      ? "text-slate-400 border-slate-200 cursor-not-allowed"
                      : "text-rose-600 border-rose-300 hover:bg-rose-50"
                  )}
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>ขอยกเลิก (F4)</span>
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="text-xs h-8 px-3 border-slate-300 text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                ออก (F3)
              </Button>
            </div>
          </div>

          {/* Section 1: ข้อมูลหัวเอกสารและเงื่อนไขการสั่งซื้อ (Inline Horizontal Standard matching ARM110C) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm px-3 py-2 space-y-1.5 text-xs shrink-0">
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-200 dark:border-slate-800">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-600" />
                <span>1. ข้อมูลหัวเอกสารและเงื่อนไขการสั่งซื้อ</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-[11px] font-mono text-blue-600 border-blue-300 bg-blue-50/50">
                  {docCode === "501" ? "501 — ใบสั่งซื้อรถยนต์" : `${docCode} — ${docTypes.find(d => d.code === docCode)?.name || "ใบสั่งซื้อทั่วไป"}`}
                </Badge>
                <Badge variant="outline" className="text-[11px] font-mono text-slate-600 border-slate-300">
                  งวดบัญชี {txnMonth || "-"}
                </Badge>
              </div>
            </div>

            {/* Row 1 */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
              <div className="md:col-span-2 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ประเภท</label>
                <select
                  disabled
                  value={poType}
                  className="h-7 flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
                >
                  <option value="Y">501 — รถยนต์</option>
                  <option value="N">502 — ทั่วไป</option>
                </select>
              </div>
              <div className="md:col-span-3 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">บริษัท</label>
                <Input
                  disabled
                  value={`${companyCode} — ${companies.find(c => c.code === companyCode)?.name || "บ.ระยองอีซูซุเซลส์ จก."}`}
                  className="h-7 flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 border-slate-300 text-xs truncate [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>
              <div className="md:col-span-2 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สาขา</label>
                <Input
                  disabled
                  value={`${branchCode} — ${branches.find(b => (b.code === branchCode || b.branch_code === branchCode))?.name || "สำนักงานใหญ่"}`}
                  className="h-7 flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 border-slate-300 text-xs truncate [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>
              <div className="md:col-span-2 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">แผนก</label>
                <Input
                  disabled
                  value={`${deptCode} — ${departments.find(d => d.code === deptCode)?.name || "รถยนต์"}`}
                  className="h-7 flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 border-slate-300 text-xs truncate [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>
              <div className="md:col-span-1 flex items-center gap-1">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">เลขที่</label>
                <Input
                  disabled
                  value={orderNo}
                  className="text-xs h-7 flex-1 min-w-0 px-1.5 font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 border-slate-300 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>
              <div className="md:col-span-2 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">วันที่</label>
                <div className="flex-1 min-w-0">
                  <AS400DatePicker value={poDate} onChange={setPoDate} className="text-xs" />
                </div>
              </div>
            </div>

            {/* Row 2 */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
              <div className="md:col-span-5 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                  ผู้จำหน่าย/เจ้าหนี้ <span className="text-rose-500">*</span>
                </label>
                <Input
                  value={vendorCode}
                  disabled
                  className="text-xs h-7 w-20 shrink-0 font-mono font-bold bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
                <Input
                  value={vendorName}
                  disabled
                  className="text-xs h-7 flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>
              <div className="md:col-span-2 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ผู้ติดต่อ</label>
                <Input value={contactPerson} disabled className="text-xs h-7 flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]" />
              </div>
              <div className="md:col-span-1 flex items-center gap-1">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">เครดิต</label>
                <Input type="number" value={creditTerm} disabled className="text-xs h-7 flex-1 min-w-0 px-1.5 font-mono text-right bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]" />
              </div>
              <div className="md:col-span-2 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">กำหนดส่ง</label>
                <div className="flex-1 min-w-0">
                  <AS400DatePicker value={deliveryDueDate} onChange={setDeliveryDueDate} className="text-xs" />
                </div>
              </div>
              <div className="md:col-span-2 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ภาษี</label>
                <select
                  disabled
                  value={vatType}
                  className="h-7 flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs font-medium text-slate-900 dark:text-slate-100"
                >
                  <option value="I">รวม VAT 7%</option>
                  <option value="E">แยก VAT 7%</option>
                  <option value="N">ไม่คิด VAT</option>
                </select>
              </div>
            </div>

            {/* Row 3 */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
              <div className="md:col-span-3 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">คลังสินค้า</label>
                <Input
                  disabled
                  value={`${warehouse} — ${warehouses.find(w => w.code === warehouse)?.name || "คลังสินค้าทั่วไป GD"}`}
                  className="h-7 flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 border-slate-300 text-xs truncate [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>
              <div className="md:col-span-2 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ส่งไปสาขา</label>
                <Input
                  disabled
                  value={`${shipToBranch} — ${branches.find(b => (b.code === shipToBranch || b.branch_code === shipToBranch))?.name || "สำนักงานใหญ่"}`}
                  className="h-7 flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 border-slate-300 text-xs truncate [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>
              <div className="md:col-span-1 flex items-center gap-1">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">งวด</label>
                <Input value={txnMonth} disabled className="text-xs h-7 flex-1 min-w-0 px-1.5 font-mono bg-slate-50 dark:bg-slate-800 text-center [&:disabled]:[-webkit-text-fill-color:currentColor]" />
              </div>
              <div className="md:col-span-2 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ใบขอซื้อ</label>
                <Input value={reqNo} disabled className="text-xs h-7 flex-1 min-w-0 font-mono bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]" />
              </div>
              <div className="md:col-span-4 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">หมายเหตุ</label>
                <Input value={noteDesc} disabled className="text-xs h-7 flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]" />
              </div>
            </div>
          </div>

          {/* Section 2: รายการสินค้าในใบสั่งซื้อ */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm overflow-hidden flex flex-col">
            {/* Header above Table */}
            <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-blue-600" />
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  2. รายการสินค้าในใบสั่งซื้อ
                </span>
                <Badge variant="outline" className="font-mono text-xs">
                  {lineItems.length} รายการ
                </Badge>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-600 dark:text-slate-400">ค้นหา:</span>
                  <Input
                    value={itemSearchText}
                    onChange={(e) => setItemSearchText(e.target.value)}
                    className="h-7 text-xs w-48 bg-white dark:bg-slate-900 border-slate-300"
                  />
                </div>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="overflow-x-auto">
              <Table className="w-full">
                <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                  <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider border-b border-slate-200 dark:border-slate-700">
                    <TableHead rowSpan={2} className="w-8 h-auto text-center align-middle px-0.5 py-1 text-[11px]">ลำดับ</TableHead>
                    <TableHead rowSpan={2} className="w-20 h-auto text-center align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">รหัสสินค้า</TableHead>
                    <TableHead rowSpan={2} className="w-28 h-auto text-left align-middle px-1.5 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">ชื่อสินค้า</TableHead>
                    <TableHead rowSpan={2} className="w-12 h-auto text-center align-middle px-0.5 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">รหัสสี</TableHead>
                    <TableHead rowSpan={2} className="w-40 h-auto text-center align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">คัสซี / เลขตัวถัง</TableHead>
                    <TableHead rowSpan={2} className="w-24 h-auto text-center align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">เลขเครื่อง</TableHead>
                    <TableHead colSpan={2} className="h-auto text-center px-0.5 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">ปริมาณ</TableHead>
                    <TableHead colSpan={2} className="h-auto text-center px-0.5 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">ราคา/หน่วย</TableHead>
                    <TableHead rowSpan={2} className="w-24 h-auto text-right align-middle px-1.5 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">จำนวนเงิน</TableHead>
                    <TableHead rowSpan={2} className="w-28 h-auto text-left align-middle px-1.5 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">คำอธิบายรายการ</TableHead>
                    <TableHead rowSpan={2} className="w-20 h-auto text-center align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">สถานะ</TableHead>
                  </TableRow>
                  <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold">
                    <TableHead className="w-14 h-auto text-center px-0.5 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">#1</TableHead>
                    <TableHead className="w-12 h-auto text-center px-0.5 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">#2</TableHead>
                    <TableHead className="w-24 h-auto text-center px-1 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">#1</TableHead>
                    <TableHead className="w-14 h-auto text-center px-0.5 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">#2</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                  {displayedLineItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={13} className="text-center py-10 text-slate-500">
                        ไม่พบรายการสินค้าในใบสั่งซื้อนี้
                      </TableCell>
                    </TableRow>
                  ) : (
                    displayedLineItems.map((item, index) => {
                      return (
                        <TableRow key={index} className="divide-x divide-slate-100 dark:divide-slate-800/60 hover:bg-slate-50/50 bg-red-50/30 dark:bg-red-950/10">
                          {/* 1. ลำดับ */}
                          <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400 px-0.5 py-1 text-[11px]">
                            {item.seq_no}
                          </TableCell>

                          {/* 2. รหัสสินค้า */}
                          <TableCell className="text-center px-1 py-1">
                            <Input
                              value={item.item_code}
                              disabled
                              className="h-7 text-xs font-mono font-bold text-center px-1 w-full bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            />
                          </TableCell>

                          {/* 3. ชื่อสินค้า (Readonly สีแดงเข้ม) */}
                          <TableCell className="text-left px-1 py-1">
                            <Input
                              disabled
                              value={item.item_name || ""}
                              title={item.item_name || ""}
                              className="h-7 text-xs font-bold px-1.5 w-full bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 truncate [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            />
                          </TableCell>

                          {/* 4. รหัสสี */}
                          <TableCell className="text-center px-0.5 py-1">
                            <Input
                              value={item.color_code || ""}
                              disabled
                              className="h-7 text-xs font-mono font-bold text-center px-0.5 w-full bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            />
                          </TableCell>

                          {/* 5. คัสซี / เลขตัวถัง */}
                          <TableCell className="text-center px-1 py-1">
                            <Input
                              value={item.engine_no || ""}
                              disabled
                              className="h-7 text-xs font-mono font-bold text-center px-1 w-full bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            />
                          </TableCell>

                          {/* 6. เลขเครื่อง */}
                          <TableCell className="text-center px-1 py-1">
                            <Input
                              value={item.chassis_no || ""}
                              disabled
                              className="h-7 text-xs font-mono font-bold text-center px-1 w-full bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            />
                          </TableCell>

                          {/* 7. จำนวนสั่งซื้อ (#1) */}
                          <TableCell className="text-right px-0.5 py-1">
                            <Input
                              type="text"
                              value={formatDecimal(item.qty1, 0)}
                              disabled
                              className="h-7 text-xs text-right font-mono font-bold px-1 w-full bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            />
                          </TableCell>

                          {/* 8. จำนวนสั่งซื้อ (#2) */}
                          <TableCell className="text-right px-0.5 py-1">
                            <Input
                              type="text"
                              value={formatDecimal(item.qty2 || 0, 0)}
                              disabled
                              className="h-7 text-xs text-right font-mono font-bold px-1 w-full bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            />
                          </TableCell>

                          {/* 9. ราคาต่อหน่วย (#1) */}
                          <TableCell className="text-right px-1 py-1">
                            <Input
                              type="text"
                              value={item.unit_cost1_str ?? formatCost(item.unit_cost1)}
                              disabled
                              className="h-7 text-xs text-right font-mono font-bold px-1.5 w-full bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            />
                          </TableCell>

                          {/* 10. ราคาต่อหน่วย (#2) */}
                          <TableCell className="text-right px-0.5 py-1">
                            <Input
                              type="text"
                              value={formatDecimal(item.unit_cost2 || 0, 3)}
                              disabled
                              className="h-7 text-xs text-right font-mono font-bold px-1 w-full bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            />
                          </TableCell>

                          {/* 11. จำนวนเงิน (บาท) */}
                          <TableCell className="text-right font-mono font-bold text-red-700 dark:text-red-400 px-1.5 py-1 whitespace-nowrap text-xs">
                            {formatCurrency(item.amount)}
                          </TableCell>

                          {/* 12. คำอธิบายรายการ */}
                          <TableCell className="text-left px-1 py-1 font-medium">
                            <Input
                              value={item.note || ""}
                              disabled
                              className="h-7 text-xs px-1.5 w-full bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            />
                          </TableCell>

                          {/* 13. สถานะ */}
                          <TableCell className="text-center px-1 py-1">
                            {item.status === "I" ? (
                              <Badge variant="destructive" className="text-[10px] px-2 py-0.5 bg-rose-100 text-rose-800 border-rose-300 font-bold">
                                ยกเลิก
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] px-2 py-0.5 bg-red-50 text-red-700 border-red-300 dark:bg-red-950/40 dark:text-red-400 font-bold">
                                ปกติ
                              </Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Order Totals Summary Card (Below Table - exactly matching Image 4) */}
            <div className="bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 p-4">
              <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                {/* Thai Baht text on Left */}
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-600 dark:text-slate-400 text-xs">จำนวนเงินตัวอักษร:</span>
                  <span className="font-bold text-blue-700 dark:text-blue-300 text-xs sm:text-sm">
                    ( {thaiBahtText(grandTotal)} )
                  </span>
                </div>

                {/* 4 Summary Boxes on Right */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full md:w-auto text-xs">
                  <div className="flex flex-col gap-0.5 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                    <span className="text-[10px] text-slate-500">
                      {vatType === "I" ? "มูลค่าสินค้าก่อนภาษี" : "รวมยอดเงินก่อนลด"}
                    </span>
                    <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                      {formatCurrency(vatType === "I" ? netBeforeVat : subTotal)}
                    </span>
                  </div>

                  <div className="flex flex-col gap-0.5 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                    <span className="text-[10px] text-slate-500">ส่วนลด</span>
                    <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                      {formatCurrency(totalDiscount)}
                    </span>
                  </div>

                  <div className="flex flex-col gap-0.5 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                    <span className="text-[10px] text-slate-500">ภาษีมูลค่าเพิ่ม (7%)</span>
                    <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                      {formatCurrency(vatAmount)}
                    </span>
                  </div>

                  <div className="flex flex-col gap-0.5 p-2 rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-right">
                    <span className="text-[10px] font-bold text-blue-800 dark:text-blue-300">รวมเงินทั้งสิ้น</span>
                    <span className="font-mono font-black text-sm text-blue-700 dark:text-blue-300">
                      {formatCurrency(grandTotal)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* Section 3: Sticky Bottom Bar (matching Image 4) */}
          <div className="sticky bottom-0 z-20 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-md px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setViewMode("list")}
              className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 border-slate-300 font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>กลับหน้าเดิม</span>
            </Button>

            <div className="text-[11px] text-slate-500 font-mono">
              Entry User : Admin : {poDate} | Status : {orderStatus === "I" ? "ยกเลิก (Inactive)" : "ปกติ (Active)"}
            </div>

            <div className="flex items-center gap-2">
              {actionTargetMode === "reprint" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleReprintOrder()}
                  className="text-xs h-8 px-3 flex items-center gap-1.5 border-blue-400 text-blue-700 hover:bg-blue-50 font-medium"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์เอกสาร</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={orderStatus === "I" || !isOrderCancellable}
                  title={!isOrderCancellable ? "ไม่สามารถยกเลิกได้ เนื่องจากมีการรับสินค้าไปแล้วบางส่วนหรือทั้งหมด (เงื่อนไขการยกเลิกคือทุกรายการต้อง QO1=QR1 และ QO2=QR2)" : "ขอยกเลิก (F4)"}
                  onClick={() => handleOpenCancelDialog()}
                  className={cn(
                    "text-xs h-8 px-4 flex items-center gap-1.5 font-bold",
                    orderStatus === "I" || !isOrderCancellable
                      ? "text-slate-400 border-slate-200 cursor-not-allowed"
                      : "text-rose-600 border-rose-300 hover:bg-rose-50"
                  )}
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>ขอยกเลิก (F4)</span>
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="border-slate-300 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium h-8 px-4 text-xs"
              >
                ออก (F3)
              </Button>
            </div>
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* DIALOG 1: ยืนยันการยกเลิกใบสั่งซื้อ (AS/400 Cancel PO Modal)              */}
      {/* ========================================================================= */}
      <Dialog open={cancelModalOpen} onOpenChange={setCancelModalOpen}>
        <DialogContent className="max-w-md bg-white dark:bg-slate-900 border-slate-300">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-600 font-bold text-base">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
              <span>ยืนยันการยกเลิกใบสั่งซื้อ (F4)</span>
            </DialogTitle>
          </DialogHeader>

          {targetCancelOrder && (
            <div className="flex flex-col gap-3 text-xs py-2 text-slate-700 dark:text-slate-300">
              <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded flex flex-col gap-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขที่ใบสั่งซื้อ:</span>
                  <span className="font-mono font-bold text-rose-700 dark:text-rose-400 text-sm">
                    #{formatDocNo(targetCancelOrder.order_no)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">วันที่เอกสาร:</span>
                  <span className="font-mono">{targetCancelOrder.order_date_formatted}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ผู้แทนจำหน่าย:</span>
                  <span className="font-medium truncate max-w-[220px]">{targetCancelOrder.vendor_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ยอดเงินรวม:</span>
                  <span className="font-mono font-bold">{formatCurrency(targetCancelOrder.total_amount)} บาท</span>
                </div>
              </div>

              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                ท่านต้องการ <strong className="text-rose-600 font-bold">ขอยกเลิกใบสั่งซื้อนี้</strong> ใช่หรือไม่? ระบบจะทำการเปลี่ยนสถานะเอกสารเป็น <strong className="text-slate-900 dark:text-slate-100">Inactive (&apos;I&apos;)</strong> ในระบบ
              </p>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCancelModalOpen(false)}
              className="text-xs border-slate-300"
            >
              ไม่ยกเลิก
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleConfirmCancelOrder}
              disabled={cancelling}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs"
            >
              {cancelling ? "กำลังยกเลิก..." : "ยืนยันยกเลิกใบสั่งซื้อ"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG 2: หน้าต่างพิมพ์ใบสั่งซื้อ (Reprint PO Modal)                      */}
      {/* ========================================================================= */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent className="max-w-5xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Printer className="w-5 h-5 text-blue-600" />
              <span>พิมพ์เอกสารใบสั่งซื้อ #{formatDocNo(printPOData?.order_no)}</span>
            </DialogTitle>
          </DialogHeader>

          {printPOData && (
            <div id="printable-po-voucher" className="border border-slate-300 dark:border-slate-700 p-5 rounded bg-white text-slate-900 font-sans text-xs flex flex-col gap-3">
              <div className="flex justify-between items-start border-b pb-2">
                <div>
                  <h3 className="font-bold text-base text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด</h3>
                  <p className="text-xs text-slate-600">สำนักงานใหญ่ / 0105517012921</p>
                </div>
                <div className="text-right">
                  <span className="text-lg font-bold text-red-700">ใบสั่งซื้อ (Purchasing Order)</span>
                  <p className="font-mono text-xs font-bold">เลขที่: {formatDocNo(printPOData.order_no)}</p>
                  <p className="font-mono text-xs">วันที่: {printPOData.order_date}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 border-b pb-2 text-[11px]">
                <div>
                  <p><span className="font-semibold">ผู้ขาย:</span> {printPOData.vendor_code} {printPOData.vendor_name}</p>
                  <p><span className="font-semibold">สาขา/เลขผู้เสียภาษี:</span> {printPOData.tax_branch || "-"}</p>
                  <p><span className="font-semibold">ที่อยู่:</span> {printPOData.address || "-"}</p>
                </div>
                <div className="text-right">
                  <p><span className="font-semibold">แผนก:</span> {printPOData.dept_name || "-"}</p>
                  <p><span className="font-semibold">เงื่อนไขชำระเงิน:</span> {printPOData.credit_term || 0} วัน</p>
                </div>
              </div>

              {/* Items Table */}
              <div className="my-1 border border-slate-300 rounded overflow-x-auto">
                <table className="w-full text-[11px] border-collapse min-w-[760px]">
                  <thead className="bg-slate-100 font-bold border-b border-slate-300 text-slate-800">
                    <tr className="border-b border-slate-200">
                      <th rowSpan={2} className="py-1.5 px-2 text-center w-24 border-r border-slate-200">รหัสสินค้า</th>
                      <th rowSpan={2} className="py-1.5 px-2 text-left border-r border-slate-200">ชื่อสินค้า</th>
                      <th rowSpan={2} className="py-1.5 px-1 text-center w-14 border-r border-slate-200">รหัสสี</th>
                      <th rowSpan={2} className="py-1.5 px-2 text-center w-32 border-r border-slate-200">คัสซี / เลขตัวถัง</th>
                      <th rowSpan={2} className="py-1.5 px-2 text-center w-28 border-r border-slate-200">เลขเครื่อง</th>
                      <th colSpan={2} className="py-1 px-1.5 text-center border-r border-slate-200">ปริมาณ</th>
                      <th colSpan={2} className="py-1 px-2 text-center border-r border-slate-200">ราคา/หน่วย</th>
                      <th rowSpan={2} className="py-1.5 px-2 text-right w-28">จำนวนเงิน</th>
                    </tr>
                    <tr>
                      <th className="py-1 px-1.5 text-center w-16 border-r border-slate-200">#1</th>
                      <th className="py-1 px-1.5 text-center w-16 border-r border-slate-200">#2</th>
                      <th className="py-1 px-2 text-center w-28 border-r border-slate-200">#1</th>
                      <th className="py-1 px-2 text-center w-24 border-r border-slate-200">#2</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {(printPOData.items || []).map((it: any, idx: number) => {
                      const displayChassis = it.engine_no || it.frame_no || "-"
                      const displayEngine = it.chassis_no || "-"

                      return (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="py-1.5 px-2 text-center font-mono font-bold text-red-700 border-r border-slate-200">{it.item_code}</td>
                          <td className="py-1.5 px-2 font-bold text-slate-800 border-r border-slate-200">{it.item_name}</td>
                          <td className="py-1.5 px-1 text-center font-mono border-r border-slate-200">{it.color_code || "-"}</td>
                          <td className="py-1.5 px-2 text-center font-mono border-r border-slate-200">{displayChassis}</td>
                          <td className="py-1.5 px-2 text-center font-mono border-r border-slate-200">{displayEngine}</td>
                          <td className="py-1.5 px-1.5 text-right font-mono font-bold border-r border-slate-200">{formatDecimal(it.qty1 ?? 0, 0)}</td>
                          <td className="py-1.5 px-1.5 text-right font-mono border-r border-slate-200">{formatDecimal(it.qty2 ?? 0, 0)}</td>
                          <td className="py-1.5 px-2 text-right font-mono font-bold border-r border-slate-200">{formatCurrency(it.unit_cost1 ?? 0)}</td>
                          <td className="py-1.5 px-2 text-right font-mono border-r border-slate-200">{formatDecimal(it.unit_cost2 ?? 0, 3)}</td>
                          <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900">{formatCurrency(it.amount ?? 0)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Lower Section: Left = หมายเหตุ, Right = Summary Totals */}
              <div className="pt-2 border-t flex flex-col sm:flex-row gap-4 justify-between items-start">
                <div className="flex-1 w-full border border-slate-300 rounded p-2.5 bg-slate-50 text-[11px] flex flex-col gap-1 min-h-[90px]">
                  <div className="font-bold text-slate-800 border-b border-slate-200 pb-1">
                    หมายเหตุ (Note Description):
                  </div>
                  {printPOData.note_desc ? (
                    <div className="font-mono text-slate-700 whitespace-pre-wrap leading-relaxed">
                      {printPOData.note_desc}
                    </div>
                  ) : (
                    <div className="text-slate-400 italic py-1">
                      - ไม่มีข้อความหมายเหตุ -
                    </div>
                  )}
                </div>

                <div className="w-full sm:w-80 text-right flex flex-col gap-1 text-xs border border-slate-300 rounded p-2.5 bg-slate-50">
                  <div className="flex justify-between items-center text-slate-700">
                    <span>มูลค่าสินค้าก่อนภาษี:</span>
                    <span className="font-mono font-bold">{formatCurrency(printPOData.subtotal)} บาท</span>
                  </div>
                  {Number(printPOData.discount || 0) > 0 && (
                    <div className="flex justify-between items-center text-emerald-700">
                      <span>ส่วนลด:</span>
                      <span className="font-mono font-bold">-{formatCurrency(printPOData.discount)} บาท</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center text-slate-700">
                    <span>ภาษีมูลค่าเพิ่ม (7%):</span>
                    <span className="font-mono font-bold">{formatCurrency(printPOData.vat)} บาท</span>
                  </div>
                  <div className="flex justify-between items-center text-sm font-bold text-blue-700 border-t border-slate-300 pt-1 mt-0.5">
                    <span>รวมเงินทั้งสิ้น:</span>
                    <span className="font-mono font-black">{formatCurrency(printPOData.grand_total)} บาท</span>
                  </div>
                  <p className="text-[11px] text-slate-600 italic pt-1 text-center bg-white/70 py-0.5 rounded border border-slate-200 mt-1">
                    ( {printPOData.th_baht} )
                  </p>
                </div>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-3 gap-6 pt-6 text-center text-[11px] mt-2 border-t">
                <div>
                  <div className="border-b border-dotted border-slate-400 h-6"></div>
                  <p className="mt-1 text-slate-600">ผู้จัดทำ</p>
                </div>
                <div>
                  <div className="border-b border-dotted border-slate-400 h-6"></div>
                  <p className="mt-1 text-slate-600">ผู้ตรวจสอบ</p>
                </div>
                <div>
                  <div className="border-b border-dotted border-slate-400 h-6"></div>
                  <p className="mt-1 text-slate-600">ผู้อนุมัติ</p>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="flex items-center justify-between sm:justify-between w-full">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setPrintModalOpen(false)
              }}
              className="text-xs"
            >
              กลับหน้ารายการ
            </Button>
            <Button
              size="sm"
              onClick={() => {
                printElement("printable-po-voucher", `ใบสั่งซื้อ_${formatDocNo(printPOData?.order_no)}`)
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>พิมพ์เอกสาร</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  )
}
