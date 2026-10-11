"use client"

import React, { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Plus, ArrowLeft,
  ChevronLeft, ChevronRight, Check,
  ShoppingCart, FileText, Building2, Trash2, Edit3, Printer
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
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"

interface POHeader {
  status: string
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
  unit_cost1: number
  unit_cost1_str?: string
  unit_cost2?: number
  unit_cost2_str?: string
  note?: string
  amount: number
  status?: string
}

interface VendorItem {
  vendor_code: string
  vendor_name_th: string
  vendor_name_en?: string
  address1?: string
  address2?: string
  area_code?: string
  sub_area_code?: string
  changwat_code?: string
  order_type?: string
  tax_id?: string
  branch_head_name?: string
  full_tax_branch_line?: string
  default_dept?: string
  credit_term?: number
}

interface ProductItem {
  product_code: string
  name_th: string
  name_en?: string
  item_type?: string
  item_type_name?: string
  unit1?: string
  cost1: number
  price1: number
}

interface LookupOption {
  code: string
  name: string
  [key: string]: any
}

function formatCost(val: number | undefined | null): string {
  if (val === undefined || val === null || isNaN(Number(val))) return "0.00"
  return Number(val).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function calculateDueDate(poDateStr: string, days: number): string {
  if (!poDateStr || !days) return poDateStr || ""
  const parts = parseAS400Date(poDateStr)
  if (!parts) return ""
  const d = new Date(parts.year, parts.month - 1, parts.day)
  d.setDate(d.getDate() + Number(days))
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

function getTodayAS400Date(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

function getCurrentTxnMonth(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${mm}/${yy}`
}

export default function APM110Page() {
  const router = useRouter()

  // ── View Mode: "list" (Screen 1) or "form" (Screen 2) ──
  const [viewMode, setViewMode] = useState<"list" | "form">("list")

  // ── Screen 2 Active Tab: "vendor" (Tab 1) | "items" (Tab 2) ──
  const [activeTab, setActiveTab] = useState<"vendor" | "items">("vendor")

  // ── Screen 1: Filter & Listing State ──
  const [orders, setOrders] = useState<POHeader[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmountSum, setTotalAmountSum] = useState(0)
  const [selectedOrderNo, setSelectedOrderNo] = useState<number | null>(null)
  const [page, setPage] = useState(1)
  const pageSize = 15

  // Filter Bar controls (Screen 1)
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterDept, setFilterDept] = useState("ALL")
  const [filterDateFrom, setFilterDateFrom] = useState("")
  const [filterDateTo, setFilterDateTo] = useState("")
  const [filterSearch, setFilterSearch] = useState("")
  const [filterDocCode, setFilterDocCode] = useState("ALL")

  // ── Lookups ──
  const [companies, setCompanies] = useState<LookupOption[]>([])
  const [branches, setBranches] = useState<LookupOption[]>([])
  const [departments, setDepartments] = useState<LookupOption[]>([])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])
  const [docTypes, setDocTypes] = useState<LookupOption[]>([])

  // ── Screen 2: Form & Order Detail State ──
  const [isEditMode, setIsEditMode] = useState(false)
  const [saving, setSaving] = useState(false)

  // Header State
  const [poType, setPoType] = useState<"N" | "Y">("N") // N - Other, Y - Car
  const [txnMonth, setTxnMonth] = useState("")
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [orderNo, setOrderNo] = useState("")
  const [poDate, setPoDate] = useState("")

  // Vendor & Trading Details
  const [vendorCode, setVendorCode] = useState("")
  const [vendorName, setVendorName] = useState("")
  const [vendorAddress1, setVendorAddress1] = useState("")
  const [vendorAddress2, setVendorAddress2] = useState("")
  const [taxBranchLine, setTaxBranchLine] = useState("")
  const [changwat, setChangwat] = useState("00")
  const [country, setCountry] = useState("ไทย")
  const [contactPerson, setContactPerson] = useState("")

  const [deptCode, setDeptCode] = useState("01")
  const [creditTerm, setCreditTerm] = useState(30)
  const [shipToBranch, setShipToBranch] = useState("00")
  const [warehouse, setWarehouse] = useState("W00")
  const [deliveryDueDate, setDeliveryDueDate] = useState("")
  const [vatFlag, setVatFlag] = useState<"Y" | "N">("Y")
  const [orderType, setOrderType] = useState("P") // P, T, S, L
  const [reqNo, setReqNo] = useState("")
  const [noteDesc, setNoteDesc] = useState("")

  // Line items (AS/400 structure: seq_no, item_code, item_name, qty1, unit_cost1, amount, chassis_no)
  const [lineItems, setLineItems] = useState<POLineItem[]>([])

  // Line item search in Tab 2
  const [itemSearchText, setItemSearchText] = useState("")

  // Modals
  const [vendorModalOpen, setVendorModalOpen] = useState(false)
  const [vendorSearch, setVendorSearch] = useState("")
  const [vendorList, setVendorList] = useState<VendorItem[]>([])
  const [loadingVendors, setLoadingVendors] = useState(false)

  const [productModalOpen, setProductModalOpen] = useState(false)
  const [productSearch, setProductSearch] = useState("")
  const [productList, setProductList] = useState<ProductItem[]>([])
  const [loadingProducts, setLoadingProducts] = useState(false)

  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [printPOData, setPrintPOData] = useState<any>(null)

  // ── Load Lookups & Current Date on Mount ──
  useEffect(() => {
    fetchLookups()
    const today = getTodayAS400Date()
    setPoDate(today)
    setTxnMonth(getCurrentTxnMonth())
    setDeliveryDueDate(calculateDueDate(today, 30))
  }, [])

  const fetchLookups = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/lookups`)
      if (res.ok) {
        const data = await res.json()
        setCompanies(data.companies || [])
        setBranches(data.branches || [])
        setDepartments(data.departments || [])
        setWarehouses(data.warehouses || [])
        setDocTypes(data.doc_types || [])
      }
    } catch (e) {
      console.error("Failed to load lookups", e)
    }
  }

  // ── Load Orders for Screen 1 (List) ──
  const fetchOrders = async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (filterCompany && filterCompany !== "ALL") q.append("company_code", filterCompany)
      if (filterBranch && filterBranch !== "ALL") q.append("branch_code", filterBranch)
      if (filterDept && filterDept !== "ALL") q.append("dept_code", filterDept)
      if (filterDateFrom) q.append("date_from", filterDateFrom)
      if (filterDateTo) q.append("date_to", filterDateTo)
      if (filterSearch) q.append("search", filterSearch)
      if (filterDocCode && filterDocCode !== "ALL") q.append("doc_code", filterDocCode)
      q.append("limit", "500")

      const res = await fetch(`${API_BASE}/api/purchasing/apm110/orders?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        const items: POHeader[] = data.items || []
        setOrders(items)
        setTotalCount(data.total || items.length)
        setTotalAmountSum(data.total_amount_sum || 0)
        if (items.length > 0 && !selectedOrderNo) {
          setSelectedOrderNo(items[0].order_no)
        }
      }
    } catch (e) {
      console.error("Failed to fetch orders", e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (viewMode === "list") {
      fetchOrders()
    }
  }, [viewMode, filterCompany, filterBranch, filterDept, filterDocCode])

  // ── Global Keyboard Listener for AS/400 Function Keys (F3, F1, F5, F12) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "form") {
          setViewMode("list")
        } else {
          router.push("/purchasing")
        }
      } else if (e.key === "F12") {
        if (viewMode === "form") {
          e.preventDefault()
          setViewMode("list")
        }
      } else if (e.key === "F1") {
        if (viewMode === "list") {
          e.preventDefault()
          handleOpenNewPO()
        } else if (viewMode === "form" && activeTab === "items") {
          e.preventDefault()
          handleOpenProductModal()
        }
      } else if (e.key === "F5") {
        if (viewMode === "list" && selectedOrderNo) {
          e.preventDefault()
          handleOpenEditPO(selectedOrderNo)
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [viewMode, activeTab, selectedOrderNo, router])

  const handleApplyFilter = () => {
    setPage(1)
    fetchOrders()
  }

  // ── Pagination calculations ──
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * pageSize
    return orders.slice(start, start + pageSize)
  }, [orders, page, pageSize])

  const totalPages = Math.max(1, Math.ceil(orders.length / pageSize))

  // ── Vendor Info Fetcher ──
  const handleSelectVendor = async (vno: string) => {
    if (!vno) return
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/vendor-info?vendor_code=${encodeURIComponent(vno)}&company_code=${companyCode}&dept_code=${deptCode}`)
      if (res.ok) {
        const vInfo = await res.json()
        setVendorCode(vInfo.vendor_code)
        setVendorName(vInfo.vendor_name_th)
        setVendorAddress1(vInfo.address1 || "")
        setVendorAddress2(vInfo.address2 || "")
        setTaxBranchLine(vInfo.full_tax_branch_line || "")
        setChangwat(vInfo.changwat_code || "00")
        if (vInfo.credit_term) {
          setCreditTerm(vInfo.credit_term)
          setDeliveryDueDate(calculateDueDate(poDate, vInfo.credit_term))
        }
        if (vInfo.default_dept) {
          setDeptCode(vInfo.default_dept)
        }
        setNoteDesc(`${vInfo.vendor_name_th || ""}\n${vInfo.address1 || ""}\n${vInfo.address2 || ""}`.trim())
      }
    } catch (e) {
      console.error("Error loading vendor info", e)
    }
  }

  // ── Open Screen 2 for New PO ──
  const handleOpenNewPO = async () => {
    setIsEditMode(false)
    setActiveTab("vendor")

    // กำหนดประเภทใบสั่งซื้อตามตัวกรองที่เลือกไว้ในหน้ารายการ (ถ้าเลือก 501 ให้เป็น Y - รถยนต์, นอกนั้นเป็น N - ทั่วไป)
    const isCarDoc = filterDocCode === "501"
    const currentDocCode = isCarDoc ? "501" : (filterDocCode && filterDocCode !== "ALL" ? filterDocCode : "502")
    setPoType(isCarDoc ? "Y" : "N")

    // วันที่และประจำเดือนเป็นปัจจุบันเสมอ
    const todayStr = getTodayAS400Date()
    const monthStr = getCurrentTxnMonth()
    setTxnMonth(monthStr)
    setPoDate(todayStr)
    setDeliveryDueDate(calculateDueDate(todayStr, 30))

    setCompanyCode("99")
    setBranchCode("00")
    setDeptCode("01")
    setCreditTerm(30)
    setVatFlag("Y")
    setOrderType("P")
    setReqNo("")
    setShipToBranch("00")
    setWarehouse("W00")

    // ล้างข้อมูลผู้แทนจำหน่ายและรายการสินค้าให้เป็นช่องว่างสะอาด 100% รอผู้ใช้กรอกใหม่
    setVendorCode("")
    setVendorName("")
    setVendorAddress1("")
    setVendorAddress2("")
    setTaxBranchLine("")
    setChangwat("00")
    setCountry("ไทย")
    setContactPerson("")
    setNoteDesc("")
    setLineItems([])

    // Load auto-running PO number สำหรับ doc_code ที่เลือก
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/next-po-number?doc_code=${currentDocCode}&company_code=99&branch_code=00`)
      if (res.ok) {
        const data = await res.json()
        setOrderNo(String(data.next_po_number || ""))
      } else {
        setOrderNo("")
      }
    } catch {
      setOrderNo("")
    }

    setViewMode("form")
  }

  // ── Open Screen 2 for Edit PO ──
  const handleOpenEditPO = async (targetOrderNo: number | string) => {
    if (!targetOrderNo || targetOrderNo === "undefined") return
    setLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/orders/${targetOrderNo}`)
      if (res.ok) {
        const data = await res.json()
        const h = data.header || data
        setIsEditMode(true)
        setActiveTab("vendor")
        setOrderNo(String(h.order_no || targetOrderNo))
        const dtStr = h.order_date_formatted || getTodayAS400Date()
        setPoDate(dtStr)
        const parts = parseAS400Date(dtStr)
        if (parts) {
          const mm = String(parts.month).padStart(2, "0")
          const yy = String(parts.year).slice(-2)
          setTxnMonth(`${mm}/${yy}`)
        } else {
          setTxnMonth(getCurrentTxnMonth())
        }
        setCompanyCode(h.company_code || "99")
        setBranchCode(h.branch_code || "00")
        setDeptCode(h.dept_code || "01")
        setWarehouse(h.warehouse_code || "W00")
        const term = Number(h.credit_term || 30)
        setCreditTerm(term)
        setDeliveryDueDate(calculateDueDate(dtStr, term))
        setVatFlag((h.vat_flag || "Y").toUpperCase() === "N" ? "N" : "Y")
        setOrderType(h.order_type || "P")
        setReqNo(h.req_no || "")
        setShipToBranch(h.ship_to_branch || "00")
        setChangwat(h.changwat_code || "00")
        setNoteDesc([h.desc1, h.desc2, h.desc3].filter(Boolean).join("\n"))

        // PO type based on doc_code
        if (h.doc_code === "501") {
          setPoType("Y")
        } else {
          setPoType("N")
        }

        // Lines (AS/400 format)
        const rawLines = data.lines || data.items || []
        const lines: POLineItem[] = rawLines.map((l: any, idx: number) => {
          const q1 = Number(l.qty1 !== undefined ? l.qty1 : (l.order_qty || 1))
          const q2 = Number(l.qty2 || 0)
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
            unit_cost1: u1,
            unit_cost1_str: formatCost(u1),
            unit_cost2: u2,
            unit_cost2_str: formatCost(u2),
            note: noteVal,
            amount: amt,
            status: l.status || "A",
          }
        })
        setLineItems(lines)

        // Load vendor info directly from header first
        const vCode = (h.vendor_code || "").trim()
        if (vCode) {
          setVendorCode(vCode)
          setVendorName(h.vendor_name || h.desc1 || "")
          setVendorAddress1(h.vendor_address1 || h.desc2 || "")
          setVendorAddress2(h.vendor_address2 || h.desc3 || "")
          setTaxBranchLine(h.tax_branch_line || "สำนักงานใหญ่")
          // Try to enrich from vendor master if exists
          try {
            const vRes = await fetch(`${API_BASE}/api/purchasing/apm110/vendor-info?vendor_code=${encodeURIComponent(vCode)}&company_code=${h.company_code || "99"}&dept_code=${h.dept_code || "01"}`)
            if (vRes.ok) {
              const vInfo = await vRes.json()
              if (vInfo.vendor_name_th) setVendorName(vInfo.vendor_name_th)
              if (vInfo.address1) setVendorAddress1(vInfo.address1)
              if (vInfo.address2) setVendorAddress2(vInfo.address2)
              if (vInfo.full_tax_branch_line) setTaxBranchLine(vInfo.full_tax_branch_line)
              if (vInfo.changwat_code) setChangwat(vInfo.changwat_code)
            }
          } catch (e) {
            // Ignore if vendor not in master
          }
        } else {
          setVendorCode("")
          setVendorName("")
          setVendorAddress1("")
          setVendorAddress2("")
          setTaxBranchLine("")
        }

        setViewMode("form")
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

  // ── Calculation of Totals ──
  const subTotal = useMemo(() => {
    return lineItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
  }, [lineItems])

  const totalDiscount = 0.00

  const netBeforeVat = subTotal - totalDiscount

  const vatAmount = useMemo(() => {
    return vatFlag === "Y" ? Math.round(netBeforeVat * 0.07 * 100) / 100 : 0.00
  }, [netBeforeVat, vatFlag])

  const grandTotal = netBeforeVat + vatAmount

  // ── Add Item to Subfile (AS/400 BIKPM1) ──
  const handleAddItem = (prod: ProductItem) => {
    const cost = prod.cost1 || 0
    const newItem: POLineItem = {
      seq_no: lineItems.length + 1,
      item_code: prod.product_code,
      item_name: prod.name_th || prod.name_en || prod.product_code,
      color_code: "",
      chassis_no: "",
      engine_no: "",
      qty1: 1,
      qty2: 0,
      unit_cost1: cost,
      unit_cost1_str: formatCost(cost),
      unit_cost2: 0,
      unit_cost2_str: formatCost(0),
      note: "",
      amount: cost,
      status: "A"
    }
    setLineItems([...lineItems, newItem])
    setProductModalOpen(false)
  }

  // ── Auto-lookup product details when typing item_code directly (Driver Key Auto-lookup) ──
  const handleLookupProductCode = async (index: number, code: string) => {
    const cleanCode = (code || "").trim().toUpperCase()
    if (!cleanCode) return
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/products?po_type=${poType}&search=${encodeURIComponent(cleanCode)}&limit=10`)
      if (res.ok) {
        const list: ProductItem[] = await res.json()
        const exact = list.find((p) => p.product_code.trim().toUpperCase() === cleanCode) || list[0]
        if (exact) {
          const updated = [...lineItems]
          const cur = updated[index]
          if (cur) {
            const cost = cur.unit_cost1 > 0 ? cur.unit_cost1 : (exact.cost1 || 0)
            updated[index] = {
              ...cur,
              item_code: exact.product_code,
              item_name: exact.name_th || exact.name_en || exact.product_code,
              unit_cost1: cost,
              unit_cost1_str: formatCost(cost),
              amount: Math.round(((cur.qty1 || 1) * cost) * 100) / 100
            }
            setLineItems(updated)
          }
        } else {
          alert(poType === "Y"
            ? `รหัสสินค้า "${cleanCode}" ไม่ใช่สินค้าหมวดรถยนต์ (ประเภท 1-7 ตาม AS/400)`
            : `รหัสสินค้า "${cleanCode}" เป็นสินค้าหมวดรถยนต์ ไม่สามารถสั่งซื้อในหมวดทั่วไปได้`)
        }
      }
    } catch (e) {
      console.error("Failed to lookup product code", e)
    }
  }

  const handleDeleteItem = (index: number) => {
    const updated = lineItems.filter((_, i) => i !== index).map((item, idx) => ({
      ...item,
      seq_no: idx + 1
    }))
    setLineItems(updated)
  }

  const handleUpdateItemField = (index: number, field: keyof POLineItem, value: any, displayStr?: string) => {
    const updated = [...lineItems]
    const item = { ...updated[index], [field]: value }
    if (field === "unit_cost1" && displayStr !== undefined) {
      item.unit_cost1_str = displayStr
    } else if (field === "unit_cost2" && displayStr !== undefined) {
      item.unit_cost2_str = displayStr
    }
    const q1 = Number(item.qty1 || 0)
    const q2 = Number(item.qty2 || 0)
    const u1 = Number(item.unit_cost1 || 0)
    const u2 = Number(item.unit_cost2 || 0)
    item.amount = Math.round(((q1 * u1) + (q2 * u2)) * 100) / 100
    updated[index] = item
    setLineItems(updated)
  }

  const handleUpdateItemQty = (index: number, newQty: number) => {
    handleUpdateItemField(index, "qty1", newQty)
  }

  const handleUpdateItemPrice = (index: number, newPrice: number) => {
    handleUpdateItemField(index, "unit_cost1", newPrice)
  }

  // ── Save Order ──
  const handleSaveOrder = async () => {
    if (!vendorCode) {
      alert("กรุณาระบุรหัสผู้แทนจำหน่าย")
      return
    }
    if (lineItems.length === 0) {
      alert("กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการในแท็บที่ 2")
      return
    }

    setSaving(true)
    try {
      const docCode = poType === "Y" ? "501" : "502"
      
      // AS/400 DESC1#, DESC2#, DESC3# - strictly max 30 chars each
      const rawLines = noteDesc.split("\n")
      const descLines: string[] = []
      for (const line of rawLines) {
        let remaining = line.trim()
        if (!remaining) continue
        while (remaining && descLines.length < 3) {
          descLines.push(remaining.slice(0, 30))
          remaining = remaining.slice(30).trim()
        }
        if (descLines.length >= 3) break
      }

      const parsedOrderNo = isEditMode && orderNo && orderNo !== "undefined" ? Number(orderNo) : undefined

      const payload = {
        po_type: poType,
        trans_month: txnMonth || getCurrentTxnMonth(),
        doc_code: docCode,
        company_code: companyCode,
        branch_code: branchCode,
        dept_code: deptCode,
        order_no: parsedOrderNo,
        existing_order_no: parsedOrderNo,
        vendor_code: vendorCode,
        order_date: poDate,
        credit_term: creditTerm,
        due_date: deliveryDueDate,
        order_type: orderType,
        warehouse_code: warehouse,
        ship_to_company: companyCode,
        ship_to_branch: shipToBranch,
        vat_flag: vatFlag,
        currency_code: "BHT",
        exchange_rate: 1.0,
        req_no: reqNo,
        customer_code: "",
        customer_name: "",
        invoice_no: "",
        invoice_date: "",
        area_code: "",
        sub_area_code: "",
        changwat_code: changwat,
        desc1: descLines[0] || "",
        desc2: descLines[1] || "",
        desc3: descLines[2] || "",
        is_edit: isEditMode,
        total_amount: subTotal,
        vat_amount: vatAmount,
        net_amount: grandTotal,
        items: lineItems.map((it, idx) => ({
          seq_no: it.seq_no || idx + 1,
          item_code: it.item_code,
          item_name: it.item_name || "",
          qty1: Number(it.qty1 || 0),
          qty2: Number(it.qty2 || 0),
          unit_cost1: Number(it.unit_cost1 || 0),
          unit_cost2: Number(it.unit_cost2 || 0),
          amount: Number(it.amount || 0),
          branch_code: branchCode,
          dept_code: deptCode,
          frame_no: it.chassis_no || "",
          engine_no: it.engine_no || "",
          color_code: it.color_code || "",
          note: it.note || "",
          status: "A"
        }))
      }

      const res = await fetch(`${API_BASE}/api/purchasing/apm110/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      if (res.ok) {
        const result = await res.json()
        const savedOrderNo = result.order_no || orderNo
        setOrderNo(String(savedOrderNo))
        
        // Setup print data
        setPrintPOData({
          order_no: savedOrderNo,
          order_date: poDate,
          vendor_code: vendorCode,
          vendor_name: vendorName,
          tax_branch: taxBranchLine,
          address: `${vendorAddress1} ${vendorAddress2}`,
          dept_name: departments.find(d => d.code === deptCode)?.name || `แผนก ${deptCode}`,
          credit_term: creditTerm,
          items: lineItems,
          note_desc: noteDesc,
          subtotal: subTotal,
          discount: totalDiscount,
          vat: vatAmount,
          grand_total: grandTotal,
          th_baht: thaiBahtText(grandTotal)
        })

        setPrintModalOpen(true)
      } else {
        const err = await res.json().catch(() => null)
        alert(`เกิดข้อผิดพลาดในการบันทึก: ${err?.detail || err?.message || res.statusText || "ไม่สามารถบันทึกได้"}`)
      }
    } catch (e: any) {
      console.error("Save error", e)
      alert(`เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์: ${e?.message || e}`)
    } finally {
      setSaving(false)
    }
  }

  const handleOpenPrintPreviewCurrent = () => {
    setPrintPOData({
      order_no: orderNo,
      order_date: poDate,
      vendor_code: vendorCode,
      vendor_name: vendorName,
      tax_branch: taxBranchLine,
      address: `${vendorAddress1} ${vendorAddress2}`.trim() || "-",
      dept_name: departments.find(d => d.code === deptCode)?.name || `แผนก ${deptCode}`,
      credit_term: creditTerm,
      items: lineItems,
      note_desc: noteDesc,
      subtotal: subTotal,
      discount: totalDiscount,
      vat: vatAmount,
      grand_total: grandTotal,
      th_baht: thaiBahtText(grandTotal)
    })
    setPrintModalOpen(true)
  }

  // ── Vendor Lookup Modal ──
  const handleOpenVendorModal = async () => {
    setVendorModalOpen(true)
    setLoadingVendors(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/vendors?search=${encodeURIComponent(vendorSearch)}&limit=100`)
      if (res.ok) {
        const data = await res.json()
        setVendorList(data || [])
      }
    } catch (e) {
      console.error("Failed to load vendors", e)
    } finally {
      setLoadingVendors(false)
    }
  }

  const handleSearchVendors = async () => {
    setLoadingVendors(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/vendors?search=${encodeURIComponent(vendorSearch)}&limit=100`)
      if (res.ok) {
        const data = await res.json()
        setVendorList(data || [])
      }
    } catch (e) {
      console.error("Failed to load vendors", e)
    } finally {
      setLoadingVendors(false)
    }
  }

  // ── Product Lookup Modal ──
  const handleOpenProductModal = async () => {
    setProductModalOpen(true)
    setLoadingProducts(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/products?po_type=${poType}&search=${encodeURIComponent(productSearch)}&limit=100`)
      if (res.ok) {
        const data = await res.json()
        setProductList(data || [])
      }
    } catch (e) {
      console.error("Failed to load products", e)
    } finally {
      setLoadingProducts(false)
    }
  }

  const handleSearchProducts = async () => {
    setLoadingProducts(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/products?po_type=${poType}&search=${encodeURIComponent(productSearch)}&limit=100`)
      if (res.ok) {
        const data = await res.json()
        setProductList(data || [])
      }
    } catch (e) {
      console.error("Failed to load products", e)
    } finally {
      setLoadingProducts(false)
    }
  }

  // Filtered line items by search box in Tab 2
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

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-200">

      {/* ========================================================================= */}
      {/* SCREEN 1: ผังงาน-ใบสั่งซื้อ (Purchasing Orders Workflow / List View)      */}
      {/* ========================================================================= */}
      {viewMode === "list" && (
        <div className="p-4 flex flex-col gap-3 max-w-[1600px] mx-auto w-full">

          {/* Top Title / Breadcrumb */}
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-red-700 text-white p-1.5 rounded">
                <ShoppingCart className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <span>ผังงาน-ใบสั่งซื้อ</span>
                  <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-mono">APM110</span>
                </div>
                <div className="text-xs text-slate-500">
                  ทั้งหมด {totalCount} รายการ · ยอดรวมสะสม {formatCurrency(totalAmountSum)} บาท
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={handleOpenNewPO}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>เพิ่มใบสั่งซื้อ</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchOrders}
                disabled={loading}
                className="flex items-center gap-1 text-slate-600 dark:text-slate-300"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                <span>รีเฟรช</span>
              </Button>
            </div>
          </div>

          {/* Filter Panel (Matching Image 2: ผังงาน-ใบสั่งซื้อ) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm p-3.5 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-2.5">
              {/* บริษัท */}
              <div className="flex items-center gap-2">
                <span className="w-20 font-medium text-slate-700 dark:text-slate-300 text-right">บริษัท</span>
                <select
                  value={filterCompany}
                  onChange={(e) => setFilterCompany(e.target.value)}
                  className="flex-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">ทุกบริษัท (ALL)</option>
                  {companies.map((c) => (
                    <option key={c.code} value={c.code}>{c.code} {c.name}</option>
                  ))}
                </select>
              </div>

              {/* สาขา */}
              <div className="flex items-center gap-2">
                <span className="w-16 font-medium text-slate-700 dark:text-slate-300 text-right">สาขา</span>
                <select
                  value={filterBranch}
                  onChange={(e) => setFilterBranch(e.target.value)}
                  className="flex-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">ทุกสาขา (ALL)</option>
                  {branches.map((b) => (
                    <option key={b.code} value={b.code}>{b.code} {b.name}</option>
                  ))}
                </select>
              </div>

              {/* แผนก */}
              <div className="flex items-center gap-2">
                <span className="w-16 font-medium text-slate-700 dark:text-slate-300 text-right">แผนก</span>
                <select
                  value={filterDept}
                  onChange={(e) => setFilterDept(e.target.value)}
                  className="flex-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">ทุกแผนก (ALL)</option>
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>{d.code} {d.name}</option>
                  ))}
                </select>
              </div>

              {/* ประเภทเอกสาร */}
              <div className="flex items-center gap-2">
                <span className="w-24 font-medium text-slate-700 dark:text-slate-300 text-right">ประเภทเอกสาร</span>
                <select
                  value={filterDocCode}
                  onChange={(e) => setFilterDocCode(e.target.value)}
                  className="flex-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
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

            {/* Row 2: ช่วงวันที่ และ ประเภท/เลขที่เอกสาร */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              {/* ช่วงระหว่างวันที่ */}
              <div className="md:col-span-6 flex items-center gap-2">
                <span className="w-24 font-medium text-slate-700 dark:text-slate-300 text-right shrink-0">ช่วงระหว่างวันที่</span>
                <div className="w-36">
                  <AS400DatePicker
                    value={filterDateFrom}
                    onChange={setFilterDateFrom}
                    className="w-full text-xs"
                  />
                </div>
                <span className="text-slate-500 shrink-0">ถึง</span>
                <div className="w-36">
                  <AS400DatePicker
                    value={filterDateTo}
                    onChange={setFilterDateTo}
                    className="w-full text-xs"
                  />
                </div>
              </div>

              {/* ประเภท / เลขที่เอกสาร */}
              <div className="md:col-span-6 flex items-center gap-2">
                <span className="w-32 font-medium text-slate-700 dark:text-slate-300 text-right shrink-0">ประเภท/เลขที่เอกสาร</span>
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={filterSearch}
                    onChange={(e) => setFilterSearch(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") handleApplyFilter() }}
                    className="pl-8 text-xs bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 h-8"
                  />
                </div>
                <Button
                  size="sm"
                  onClick={handleApplyFilter}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 px-4 shrink-0 font-medium"
                >
                  ค้นหา...
                </Button>
              </div>
            </div>
          </div>

          {/* Data Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm overflow-hidden flex-1 flex flex-col">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                  <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                    <TableHead className="w-28 text-center">ประเภทใบสั่งซื้อ</TableHead>
                    <TableHead className="w-28 text-center">เลขที่ใบสั่งซื้อ</TableHead>
                    <TableHead className="w-24 text-center">วันที่</TableHead>
                    <TableHead className="w-24 text-center">วันครบกำหนดส่ง</TableHead>
                    <TableHead className="w-64">รหัสสินค้า / ผู้จำหน่าย</TableHead>
                    <TableHead className="w-28 text-center">เงื่อนไขชำระเงิน</TableHead>
                    <TableHead className="w-24 text-center">ภาษีมูลค่าเพิ่ม</TableHead>
                    <TableHead className="w-32 text-right">จำนวนเงิน (บาท)</TableHead>
                    <TableHead className="min-w-[180px]">หมายเหตุ</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-12 text-slate-500">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
                          <span>กำลังดึงข้อมูลใบสั่งซื้อ...</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : paginatedOrders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-10 text-slate-500">
                        ไม่พบข้อมูลใบสั่งซื้อตามเงื่อนไขที่ระบุ
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedOrders.map((ord) => {
                      const isSelected = selectedOrderNo === ord.order_no
                      const isCar = ord.po_type_code === "Y" || ord.doc_code === "501"
                      return (
                        <TableRow
                          key={`${ord.doc_code}-${ord.order_no}`}
                          onClick={() => setSelectedOrderNo(ord.order_no)}
                          onDoubleClick={() => handleOpenEditPO(ord.order_no)}
                          className={`cursor-pointer transition-colors divide-x divide-slate-100 dark:divide-slate-800/60 ${
                            isSelected
                              ? "bg-blue-50/80 dark:bg-blue-950/40 text-blue-950 dark:text-blue-200 font-medium"
                              : "hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                          }`}
                        >
                          <TableCell className="text-center">
                            <Badge
                              variant="outline"
                              className={`text-[10px] px-1.5 py-0 font-normal ${
                                isCar
                                  ? "border-purple-400 bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300"
                                  : ord.doc_code === "503"
                                  ? "border-emerald-400 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                                  : ord.doc_code === "504"
                                  ? "border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                                  : "border-blue-400 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                              }`}
                            >
                              {ord.po_type_name || (isCar ? "ใบสั่งซื้อ (รถยนต์)" : "ใบสั่งซื้อ (ทั่วไป)")}
                            </Badge>
                          </TableCell>

                          <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400">
                            {ord.order_no}
                          </TableCell>

                          <TableCell className="text-center font-mono">
                            {ord.order_date_formatted || "-"}
                          </TableCell>

                          <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400">
                            {ord.delivery_date_formatted || ord.order_date_formatted || "-"}
                          </TableCell>

                          <TableCell>
                            <div className="flex flex-col">
                              <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                {ord.vendor_code} {ord.vendor_name}
                              </span>
                              {ord.first_item_code && (
                                <span className="text-[10px] text-slate-500 font-mono">
                                  รหัสสินค้า: {ord.first_item_code}
                                </span>
                              )}
                            </div>
                          </TableCell>

                          <TableCell className="text-center font-mono">
                            {ord.credit_term ? `${ord.credit_term} วัน` : "-"}
                          </TableCell>

                          <TableCell className="text-center">
                            {ord.vat_flag === "N" ? (
                              <span className="text-slate-400 text-xs">ยกเว้น</span>
                            ) : (
                              <span className="text-emerald-700 dark:text-emerald-400 font-medium">7%</span>
                            )}
                          </TableCell>

                          <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                            {formatCurrency(ord.total_amount)}
                          </TableCell>

                          <TableCell className="text-slate-600 dark:text-slate-400 truncate max-w-[240px]">
                            {ord.remark || ord.dept_name || "-"}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Bottom Bar: Action Buttons & Pagination */}
            <div className="sticky bottom-0 z-20 bg-slate-50 dark:bg-slate-900 border-t border-slate-300 dark:border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-md">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={handleOpenNewPO}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs px-3.5 py-1.5 flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>เพิ่มใบสั่งซื้อ (F1)</span>
                </Button>
                <span className="text-slate-500 text-[11px]">
                  (ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล)
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-slate-600 dark:text-slate-400 text-xs">
                  หน้า {page} จาก {totalPages} ({orders.length} รายการ)
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    className="h-7 w-7 p-0"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    className="h-7 w-7 p-0"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!selectedOrderNo}
                  onClick={() => selectedOrderNo && handleOpenEditPO(selectedOrderNo)}
                  className="text-xs h-8 px-3 flex items-center gap-1 border-slate-300 font-medium"
                >
                  <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                  <span>ดูรายละเอียด/แก้ไข (F5)</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!selectedOrderNo}
                  onClick={async () => {
                    const sel = orders.find(o => o.order_no === selectedOrderNo)
                    if (sel) {
                      try {
                        const res = await fetch(`${API_BASE}/api/purchasing/apm110/orders/${sel.order_no}`)
                        if (res.ok) {
                          const data = await res.json()
                          const h = data.header || data
                          const rawLines = data.lines || data.items || []
                          const lines = rawLines.map((l: any, idx: number) => {
                            const q1 = Number(l.qty1 !== undefined ? l.qty1 : 1)
                            const q2 = Number(l.qty2 !== undefined ? l.qty2 : 0)
                            const u1 = Number(l.unit_cost1 !== undefined ? l.unit_cost1 : 0)
                            const u2 = Number(l.unit_cost2 !== undefined ? l.unit_cost2 : 0)
                            const amt = Number(l.amount || (q1 * u1 + q2 * u2) || 0)
                            return {
                              seq_no: Number(l.seq_no || idx + 1),
                              item_code: (l.item_code || "").trim(),
                              item_name: (l.item_name || l.item_code || "").trim(),
                              color_code: (l.color_code || "").trim(),
                              chassis_no: (l.frame_no || l.chassis_no || "").trim(),
                              engine_no: (l.engine_no || "").trim(),
                              qty1: q1,
                              qty2: q2,
                              unit_cost1: u1,
                              unit_cost2: u2,
                              amount: amt,
                              note: (l.note || "").trim()
                            }
                          })
                          const sub = lines.reduce((acc: number, it: any) => acc + (Number(it.amount) || 0), 0) || Number(h.UC1OT3 || sel.total_amount || 0)
                          const isVat = (h.vat_flag || h.RECOT3 || "Y").toUpperCase() !== "N"
                          const vat = isVat ? Math.round(sub * 0.07 * 100) / 100 : 0
                          const grand = Math.round((sub + vat) * 100) / 100
                          const addr = `${h.vendor_address1 || h.desc2 || ""} ${h.vendor_address2 || h.desc3 || ""}`.trim() || "-"
                          const noteText = [h.desc1, h.desc2, h.desc3].filter(Boolean).join("\n")
                          
                          setPrintPOData({
                            order_no: h.order_no || sel.order_no,
                            order_date: h.order_date_formatted || sel.order_date_formatted,
                            vendor_code: (h.vendor_code || h.VNOOT3 || sel.vendor_code || "").trim(),
                            vendor_name: (h.vendor_name || h.desc1 || sel.vendor_name || "").trim(),
                            tax_branch: "สำนักงานใหญ่",
                            address: addr,
                            dept_name: h.dept_name || sel.dept_name || `แผนก ${h.dept_code || "01"}`,
                            credit_term: Number(h.credit_term || h.CRTOT3 || sel.credit_term || 0),
                            items: lines,
                            note_desc: noteText,
                            subtotal: sub,
                            discount: 0,
                            vat: vat,
                            grand_total: grand,
                            th_baht: thaiBahtText(grand)
                          })
                          setPrintModalOpen(true)
                          return
                        }
                      } catch (e) {
                        console.error("Fetch full order error", e)
                      }

                      const sub = sel.total_amount || 0
                      const isVat = sel.vat_flag !== "N"
                      const vat = isVat ? Math.round(sub * 0.07 * 100) / 100 : 0
                      const grand = Math.round((sub + vat) * 100) / 100
                      setPrintPOData({
                        order_no: sel.order_no,
                        order_date: sel.order_date_formatted,
                        vendor_code: sel.vendor_code,
                        vendor_name: sel.vendor_name,
                        tax_branch: "-",
                        address: "-",
                        dept_name: sel.dept_name,
                        credit_term: sel.credit_term,
                        items: [],
                        note_desc: "",
                        subtotal: sub,
                        discount: 0,
                        vat: vat,
                        grand_total: grand,
                        th_baht: thaiBahtText(grand)
                      })
                      setPrintModalOpen(true)
                    }
                  }}
                  className="text-xs h-8 px-3 flex items-center gap-1 border-slate-300"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-600" />
                  <span>พิมพ์</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => router.push("/purchasing")}
                  className="text-xs h-8 px-3.5 flex items-center gap-1.5 border-slate-400 text-slate-700 dark:text-slate-200 hover:bg-red-50 hover:text-red-700 hover:border-red-300 font-medium"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>ออก (F3)</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}


      {/* ========================================================================= */}
      {/* SCREEN 2: ฟอร์มบันทึก/แก้ไขข้อมูลใบสั่งซื้อ (Tabbed Architecture)         */}
      {/* ========================================================================= */}
      {viewMode === "form" && (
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
              <div>
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {isEditMode && orderNo && orderNo !== "undefined"
                    ? `แก้ไขข้อมูลใบสั่งซื้อ #${orderNo}`
                    : "บันทึกข้อมูลใบสั่งซื้อใหม่ (P.O. Entry)"}
                </span>
                <span className="text-xs text-slate-500 ml-2 font-mono">
                  [APM110]
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {isEditMode && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleOpenPrintPreviewCurrent}
                  className="text-xs h-8 px-3 flex items-center gap-1.5 border-blue-400 text-blue-700 hover:bg-blue-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์เอกสาร</span>
                </Button>
              )}
              <Button
                size="sm"
                onClick={handleSaveOrder}
                disabled={saving}
                className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs px-4 flex items-center gap-1.5 shadow-sm"
              >
                <Check className="w-4 h-4" />
                <span>{saving ? "กำลังบันทึก..." : "บันทึกข้อมูล"}</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="text-xs px-3 border-slate-300 text-slate-600"
              >
                ยกเลิก
              </Button>
            </div>
          </div>

          {/* Section 1: ส่วนหัวเอกสาร (Document Header Form - Grid 6 Items) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm p-3.5 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-6 gap-3 items-center">
              {/* ประเภทใบสั่งซื้อ */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">ประเภทใบสั่งซื้อ</label>
                <select
                  value={poType}
                  onChange={async (e) => {
                    const newType = e.target.value as "N" | "Y"
                    setPoType(newType)
                    if (!isEditMode) {
                      const newDoc = newType === "Y" ? "501" : "502"
                      try {
                        const res = await fetch(`${API_BASE}/api/purchasing/apm110/next-po-number?doc_code=${newDoc}&company_code=${companyCode}&branch_code=${branchCode}`)
                        if (res.ok) {
                          const data = await res.json()
                          setOrderNo(String(data.next_po_number || ""))
                        }
                      } catch {}
                    }
                  }}
                  className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:ring-1 focus:ring-blue-500"
                >
                  <option value="N">N - ทั่วไป (Other)</option>
                  <option value="Y">Y - รถยนต์ (Car)</option>
                </select>
              </div>

              {/* ประจำเดือน */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">ประจำเดือน (MM/YY)</label>
                <Input
                  value={txnMonth}
                  onChange={(e) => setTxnMonth(e.target.value)}
                  maxLength={5}
                  className="text-xs h-8 font-mono bg-white dark:bg-slate-800"
                  onFocus={(e) => e.target.select()}
                />
              </div>

              {/* บริษัท */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">บริษัท</label>
                <select
                  value={companyCode}
                  onChange={(e) => setCompanyCode(e.target.value)}
                  className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  {companies.map(c => (
                    <option key={c.code} value={c.code}>{c.code} {c.name}</option>
                  ))}
                </select>
              </div>

              {/* สาขา */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">สาขา</label>
                <select
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value)}
                  className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  {branches.map(b => (
                    <option key={b.code} value={b.code}>{b.code} {b.name}</option>
                  ))}
                </select>
              </div>

              {/* เลขที่เอกสาร */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">เลขที่เอกสาร</label>
                <Input
                  value={orderNo && orderNo !== "undefined" ? orderNo : "(รันเลขอัตโนมัติ)"}
                  disabled
                  className="text-xs h-8 font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 border-slate-300"
                />
              </div>

              {/* วันที่ */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">วันที่ (DD/MM/YY)</label>
                <AS400DatePicker
                  value={poDate}
                  onChange={(v) => {
                    setPoDate(v)
                    if (creditTerm) setDeliveryDueDate(calculateDueDate(v, creditTerm))
                  }}
                  className="text-xs"
                />
              </div>
            </div>
          </div>

          {/* ── TABS NAVIGATION (แท็บตรงกลาง เพื่อแก้ปัญหาจอล้น) ── */}
          <div className="flex items-center gap-2 border-b border-slate-300 dark:border-slate-700 px-1">
            <button
              type="button"
              onClick={() => setActiveTab("vendor")}
              className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-md transition-colors border-t border-x ${
                activeTab === "vendor"
                  ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 border-slate-300 dark:border-slate-700 border-b-white dark:border-b-slate-900 shadow-sm"
                  : "bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-transparent hover:bg-slate-200"
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>1. ข้อมูลผู้ขายและเงื่อนไขทางการค้า</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("items")}
              className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-md transition-colors border-t border-x ${
                activeTab === "items"
                  ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 border-slate-300 dark:border-slate-700 border-b-white dark:border-b-slate-900 shadow-sm"
                  : "bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-transparent hover:bg-slate-200"
              }`}
            >
              <ShoppingCart className="w-4 h-4" />
              <span>2. รายการสินค้าในใบสั่งซื้อ</span>
              <Badge variant="secondary" className="text-[10px] ml-1 px-1.5 py-0 font-mono">
                {lineItems.length}
              </Badge>
            </button>
          </div>

          {/* ── TAB 1 CONTENT: ข้อมูลตัวแทนจำหน่ายและเงื่อนไขทางการค้า ── */}
          {activeTab === "vendor" && (
            <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-b shadow-sm p-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5">

                {/* คอลัมน์ซ้าย (ข้อมูลตัวแทนจำหน่าย) - 5 cols */}
                <div className="md:col-span-5 flex flex-col gap-2.5 pr-2 border-r border-slate-200 dark:border-slate-800">
                  <div className="font-bold text-slate-800 dark:text-slate-200 pb-1 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span>ข้อมูลตัวแทนจำหน่าย / เจ้าหนี้</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleOpenVendorModal}
                      className="h-6 text-[11px] px-2 text-blue-600 border-blue-300 hover:bg-blue-50"
                    >
                      ค้นหาผู้ขาย (F2)
                    </Button>
                  </div>

                  {/* รหัสตัวแทนจำหน่าย */}
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="font-medium text-slate-600 dark:text-slate-400">รหัสตัวแทนจำหน่าย</span>
                    <div className="col-span-2 flex gap-1.5">
                      <Input
                        value={vendorCode}
                        onChange={(e) => setVendorCode(e.target.value)}
                        onBlur={() => handleSelectVendor(vendorCode)}
                        onKeyDown={(e) => { if (e.key === "Enter") handleSelectVendor(vendorCode) }}
                        maxLength={10}
                        className="text-xs h-7 font-mono font-bold bg-white dark:bg-slate-800"
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleSelectVendor(vendorCode)}
                        className="h-7 px-2 text-[11px]"
                      >
                        ดึงข้อมูล
                      </Button>
                    </div>
                  </div>

                  {/* ชื่อ */}
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="font-medium text-slate-600 dark:text-slate-400">ชื่อ</span>
                    <div className="col-span-2">
                      <Input
                        value={vendorName}
                        disabled
                        className="text-xs h-7 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium"
                      />
                    </div>
                  </div>

                  {/* ที่อยู่ */}
                  <div className="grid grid-cols-3 items-start gap-2">
                    <span className="font-medium text-slate-600 dark:text-slate-400 pt-1">ที่อยู่</span>
                    <div className="col-span-2 flex flex-col gap-1">
                      <Input
                        value={vendorAddress1}
                        onChange={(e) => setVendorAddress1(e.target.value)}
                        className="text-xs h-7 bg-white dark:bg-slate-800"
                      />
                      <Input
                        value={vendorAddress2}
                        onChange={(e) => setVendorAddress2(e.target.value)}
                        className="text-xs h-7 bg-white dark:bg-slate-800"
                      />
                    </div>
                  </div>

                  {/* สาขา / เลขผู้เสียภาษี */}
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="font-medium text-slate-600 dark:text-slate-400">สาขา / เลขผู้เสียภาษี</span>
                    <div className="col-span-2">
                      <Input
                        value={taxBranchLine}
                        disabled
                        className="text-xs h-7 font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>
                  </div>

                  {/* จังหวัด */}
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="font-medium text-slate-600 dark:text-slate-400">จังหวัด</span>
                    <div className="col-span-2">
                      <Input
                        value={changwat}
                        onChange={(e) => setChangwat(e.target.value)}
                        maxLength={2}
                        className="text-xs h-7 font-mono w-24 bg-white dark:bg-slate-800"
                      />
                    </div>
                  </div>

                  {/* ประเทศ */}
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="font-medium text-slate-600 dark:text-slate-400">ประเทศ</span>
                    <div className="col-span-2">
                      <Input
                        value={country}
                        onChange={(e) => setCountry(e.target.value)}
                        className="text-xs h-7 w-32 bg-white dark:bg-slate-800"
                      />
                    </div>
                  </div>

                  {/* บุคคลติดต่อ */}
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="font-medium text-slate-600 dark:text-slate-400">บุคคลติดต่อ</span>
                    <div className="col-span-2">
                      <Input
                        value={contactPerson}
                        onChange={(e) => setContactPerson(e.target.value)}
                        className="text-xs h-7 bg-white dark:bg-slate-800"
                      />
                    </div>
                  </div>
                </div>

                {/* คอลัมน์กลาง (แผนกและเงื่อนไขจัดส่ง) - 4 cols */}
                <div className="md:col-span-4 flex flex-col gap-2.5 pr-2 border-r border-slate-200 dark:border-slate-800">
                  <div className="font-bold text-slate-800 dark:text-slate-200 pb-1 border-b border-slate-200 dark:border-slate-800">
                    เงื่อนไขทางการค้าและการจัดส่ง
                  </div>

                  {/* แผนก */}
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="font-medium text-slate-600 dark:text-slate-400">แผนก</span>
                    <div className="col-span-2">
                      <select
                        value={deptCode}
                        onChange={(e) => setDeptCode(e.target.value)}
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-900 dark:text-slate-100"
                      >
                        {departments.map(d => (
                          <option key={d.code} value={d.code}>{d.code} {d.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* เงื่อนไขชำระเงิน (วัน) */}
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="font-medium text-slate-600 dark:text-slate-400">เงื่อนไขชำระเงิน (วัน)</span>
                    <div className="col-span-2">
                      <Input
                        type="number"
                        value={creditTerm}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0
                          setCreditTerm(val)
                          setDeliveryDueDate(calculateDueDate(poDate, val))
                        }}
                        onFocus={(e) => e.target.select()}
                        className="text-xs h-7 font-mono w-28 bg-white dark:bg-slate-800"
                      />
                    </div>
                  </div>

                  {/* ส่งไปยังสาขา */}
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="font-medium text-slate-600 dark:text-slate-400">ส่งไปยังสาขา</span>
                    <div className="col-span-2">
                      <select
                        value={shipToBranch}
                        onChange={(e) => setShipToBranch(e.target.value)}
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-900 dark:text-slate-100"
                      >
                        {branches.map(b => (
                          <option key={b.code} value={b.code}>{b.code} {b.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* คลังสินค้า */}
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="font-medium text-slate-600 dark:text-slate-400">คลังสินค้า</span>
                    <div className="col-span-2">
                      <select
                        value={warehouse}
                        onChange={(e) => setWarehouse(e.target.value)}
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-900 dark:text-slate-100"
                      >
                        {warehouses.map(w => (
                          <option key={w.code} value={w.code}>{w.code} {w.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* วันครบกำหนดส่ง */}
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="font-medium text-slate-600 dark:text-slate-400">วันครบกำหนดส่ง</span>
                    <div className="col-span-2">
                      <AS400DatePicker
                        value={deliveryDueDate}
                        onChange={setDeliveryDueDate}
                        className="text-xs"
                      />
                    </div>
                  </div>

                  {/* ภาษีมูลค่าเพิ่ม */}
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="font-medium text-slate-600 dark:text-slate-400">ภาษีมูลค่าเพิ่ม</span>
                    <div className="col-span-2">
                      <select
                        value={vatFlag}
                        onChange={(e) => setVatFlag(e.target.value as "Y" | "N")}
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100"
                      >
                        <option value="Y">Y - มีภาษีมูลค่าเพิ่ม (VAT 7%)</option>
                        <option value="N">N - ยกเว้นภาษีมูลค่าเพิ่ม</option>
                      </select>
                    </div>
                  </div>

                  {/* เลขที่ใบขอซื้อ (Ref) */}
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="font-medium text-slate-600 dark:text-slate-400">อ้างอิงใบขอซื้อ</span>
                    <div className="col-span-2">
                      <Input
                        value={reqNo}
                        onChange={(e) => setReqNo(e.target.value)}
                        className="text-xs h-7 font-mono bg-white dark:bg-slate-800"
                      />
                    </div>
                  </div>
                </div>

                {/* คอลัมน์ขวา (หมายเหตุ) - 3 cols */}
                <div className="md:col-span-3 flex flex-col gap-2">
                  <div className="font-bold text-slate-800 dark:text-slate-200 pb-1 border-b border-slate-200 dark:border-slate-800">
                    หมายเหตุ (Note Description)
                  </div>
                  <textarea
                    value={noteDesc}
                    onChange={(e) => setNoteDesc(e.target.value)}
                    rows={9}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded p-2 text-xs font-mono text-slate-900 dark:text-slate-100 resize-none focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <div className="pt-2 flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setActiveTab("items")}
                      className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 h-7 flex items-center gap-1"
                    >
                      <span>ไปยังแท็บรายการสินค้า</span>
                      <span>➔</span>
                    </Button>
                  </div>
                </div>

              </div>
            </div>
          )}


          {/* ── TAB 2 CONTENT: รายการสินค้าในใบสั่งซื้อ (ตาม AS/400 SCRDA01 / SCRN05) ── */}
          {activeTab === "items" && (
            <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-b shadow-sm overflow-hidden flex flex-col">
              
              {/* Action & Search Bar above Table */}
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    ตารางรายการสินค้า
                  </span>
                  <Badge variant="secondary" className="font-mono text-xs">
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
                  <Button
                    size="sm"
                    type="button"
                    onClick={handleOpenProductModal}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 px-3 flex items-center gap-1 font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ เพิ่มรายการสินค้า</span>
                  </Button>
                </div>
              </div>

              {/* Line Items Table (Compact widths to fit screen without horizontal scroll) */}
              <div className="overflow-x-auto">
                <Table className="w-full">
                  <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                    <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                      <TableHead className="w-8 text-center px-0.5 py-1.5 text-[11px]">ลำดับ</TableHead>
                      <TableHead className="w-20 text-center px-1 py-1.5 text-[11px]">รหัสสินค้า</TableHead>
                      <TableHead className="w-28 text-left px-1.5 py-1.5 text-[11px]">ชื่อสินค้า</TableHead>
                      <TableHead className="w-12 text-center px-0.5 py-1.5 text-[11px]">รหัสสี</TableHead>
                      <TableHead className="w-40 text-center px-1 py-1.5 text-[11px]">คัสซี / เลขตัวถัง</TableHead>
                      <TableHead className="w-24 text-center px-1 py-1.5 text-[11px]">เลขเครื่อง</TableHead>
                      <TableHead className="w-14 text-right px-0.5 py-1.5 text-[11px]">จำนวน (#1)</TableHead>
                      <TableHead className="w-12 text-right px-0.5 py-1.5 text-[11px]">จำนวน (#2)</TableHead>
                      <TableHead className="w-24 text-right px-1 py-1.5 text-[11px]">ราคา/หน่วย (#1)</TableHead>
                      <TableHead className="w-14 text-right px-0.5 py-1.5 text-[11px]">ราคา (#2)</TableHead>
                      <TableHead className="w-24 text-right px-1.5 py-1.5 text-[11px]">จำนวนเงิน (บาท)</TableHead>
                      <TableHead className="w-28 text-left px-1.5 py-1.5 text-[11px]">คำอธิบายรายการ</TableHead>
                      <TableHead className="w-8 text-center px-0.5 py-1.5 text-[11px]">ลบ</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {displayedLineItems.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={13} className="text-center py-10 text-slate-500">
                          <div className="flex flex-col items-center justify-center gap-2">
                            <span>ยังไม่มีรายการสินค้า</span>
                            <Button
                              type="button"
                              size="sm"
                              onClick={handleOpenProductModal}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 px-3"
                            >
                              + กดเพื่อเลือกสินค้า
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : (
                      displayedLineItems.map((item, index) => {
                        const originalIndex = lineItems.findIndex(it => it.seq_no === item.seq_no)
                        const targetIndex = originalIndex >= 0 ? originalIndex : index

                        return (
                          <TableRow key={index} className="divide-x divide-slate-100 dark:divide-slate-800/60 hover:bg-slate-50/50">
                            {/* 1. ลำดับ (SEQNO#) */}
                            <TableCell className="text-center font-mono font-medium text-slate-600 dark:text-slate-400 px-0.5 py-1 text-[11px]">
                              {item.seq_no}
                            </TableCell>

                            {/* 2. รหัสสินค้า (PRDCD#) */}
                            <TableCell className="text-center px-1 py-1">
                              <Input
                                value={item.item_code}
                                onChange={(e) => handleUpdateItemField(targetIndex, "item_code", e.target.value)}
                                onBlur={(e) => handleLookupProductCode(targetIndex, e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault()
                                    handleLookupProductCode(targetIndex, (e.target as HTMLInputElement).value)
                                  }
                                }}
                                className="h-7 text-xs font-mono font-bold text-center px-1 w-full bg-white dark:bg-slate-800 text-red-700 dark:text-red-400"
                              />
                            </TableCell>

                            {/* 3. ชื่อสินค้า (ดึงมาจาก BIKPM1 - Readonly สีแดงเข้มตาม AGENTS.md Rule 5) */}
                            <TableCell className="text-left px-1 py-1">
                              <Input
                                readOnly
                                disabled
                                tabIndex={-1}
                                value={item.item_name || ""}
                                title={item.item_name || ""}
                                className="h-7 text-xs font-bold px-1.5 w-full bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-red-700 dark:text-red-400 truncate [&:disabled]:[-webkit-text-fill-color:currentColor]"
                              />
                            </TableCell>

                            {/* 4. รหัสสี (COL#) */}
                            <TableCell className="text-center px-0.5 py-1">
                              <Input
                                value={item.color_code || ""}
                                maxLength={4}
                                onChange={(e) => handleUpdateItemField(targetIndex, "color_code", e.target.value)}
                                className="h-7 text-xs font-mono text-center px-0.5 w-full bg-white dark:bg-slate-800"
                              />
                            </TableCell>

                            {/* 5. คัสซี / เลขตัวถัง (ข้อมูลคงเดิม: item.engine_no ซึ่งเก็บ MP1... จาก AS/400 SEROM3) */}
                            <TableCell className="text-center px-1 py-1">
                              <Input
                                value={item.engine_no || ""}
                                maxLength={20}
                                onChange={(e) => handleUpdateItemField(targetIndex, "engine_no", e.target.value)}
                                className="h-7 text-xs font-mono text-center px-1 w-full bg-white dark:bg-slate-800"
                              />
                            </TableCell>

                            {/* 6. เลขเครื่อง (ข้อมูลคงเดิม: item.chassis_no ซึ่งเก็บ FKK... จาก AS/400 STYOM3) */}
                            <TableCell className="text-center px-1 py-1">
                              <Input
                                value={item.chassis_no || ""}
                                maxLength={20}
                                onChange={(e) => handleUpdateItemField(targetIndex, "chassis_no", e.target.value)}
                                className="h-7 text-xs font-mono text-center px-1 w-full bg-white dark:bg-slate-800"
                              />
                            </TableCell>

                            {/* 7. จำนวนสั่งซื้อ (#1 - QTY1#) */}
                            <TableCell className="text-right px-0.5 py-1">
                              <Input
                                type="number"
                                value={item.qty1}
                                onChange={(e) => handleUpdateItemField(targetIndex, "qty1", Number(e.target.value) || 0)}
                                onFocus={(e) => e.target.select()}
                                className="h-7 text-xs text-right font-mono font-bold px-1 w-full bg-white dark:bg-slate-800 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                              />
                            </TableCell>

                            {/* 8. จำนวนสั่งซื้อ (#2 - QTY2#) */}
                            <TableCell className="text-right px-0.5 py-1">
                              <Input
                                type="number"
                                value={item.qty2 || 0}
                                onChange={(e) => handleUpdateItemField(targetIndex, "qty2", Number(e.target.value) || 0)}
                                onFocus={(e) => e.target.select()}
                                className="h-7 text-xs text-right font-mono px-1 w-full bg-white dark:bg-slate-800 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                              />
                            </TableCell>

                            {/* 9. ราคาต่อหน่วย (#1 - UNTC1#) - Edit Code มี comma และทศนิยม 2 ตำแหน่ง */}
                            <TableCell className="text-right px-1 py-1">
                              <Input
                                type="text"
                                value={item.unit_cost1_str ?? formatCost(item.unit_cost1)}
                                onChange={(e) => {
                                  const raw = e.target.value
                                  const num = parseFloat(raw.replace(/,/g, "")) || 0
                                  handleUpdateItemField(targetIndex, "unit_cost1", num, raw)
                                }}
                                onBlur={() => {
                                  const num = Number(item.unit_cost1 || 0)
                                  handleUpdateItemField(targetIndex, "unit_cost1", num, formatCost(num))
                                }}
                                onFocus={(e) => e.target.select()}
                                className="h-7 text-xs text-right font-mono font-bold px-1.5 w-full bg-white dark:bg-slate-800"
                              />
                            </TableCell>

                            {/* 10. ราคาต่อหน่วย (#2 - UNTC2#) */}
                            <TableCell className="text-right px-0.5 py-1">
                              <Input
                                type="text"
                                value={item.unit_cost2_str ?? formatCost(item.unit_cost2 || 0)}
                                onChange={(e) => {
                                  const raw = e.target.value
                                  const num = parseFloat(raw.replace(/,/g, "")) || 0
                                  handleUpdateItemField(targetIndex, "unit_cost2", num, raw)
                                }}
                                onBlur={() => {
                                  const num = Number(item.unit_cost2 || 0)
                                  handleUpdateItemField(targetIndex, "unit_cost2", num, formatCost(num))
                                }}
                                onFocus={(e) => e.target.select()}
                                className="h-7 text-xs text-right font-mono px-1 w-full bg-white dark:bg-slate-800"
                              />
                            </TableCell>

                            {/* 11. จำนวนเงิน (AMT#) - สลับมาอยู่ก่อนคำอธิบายรายการ */}
                            <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100 px-1.5 py-1 whitespace-nowrap text-xs">
                              {formatCurrency(item.amount)}
                            </TableCell>

                            {/* 12. คำอธิบายรายการ (NTE#) - สลับไปต่อท้ายจำนวนเงิน */}
                            <TableCell className="text-left px-1 py-1 font-medium">
                              <Input
                                value={item.note || ""}
                                maxLength={25}
                                onChange={(e) => handleUpdateItemField(targetIndex, "note", e.target.value)}
                                className="h-7 text-xs px-1.5 w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                              />
                            </TableCell>

                            {/* 13. ลบ */}
                            <TableCell className="text-center px-0.5 py-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteItem(targetIndex)}
                                className="h-6 w-6 p-0 mx-auto text-red-600 hover:text-red-700 hover:bg-red-50 flex items-center justify-center"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Order Totals Summary Card (Below Table) */}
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
                      <span className="text-[10px] text-slate-500">รวมยอดเงินก่อนลด</span>
                      <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                        {formatCurrency(subTotal)}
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
          )}

          {/* Section 5: แถบสถานะและปุ่มควบคุมด้านล่าง (Footer Bar - Sticky with F3 Exit) */}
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
              Entry User : Admin : {poDate} | Edit User : - : -
            </div>

            <div className="flex items-center gap-2">
              {isEditMode && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleOpenPrintPreviewCurrent}
                  className="text-xs h-8 px-3 flex items-center gap-1.5 border-blue-400 text-blue-700 hover:bg-blue-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์เอกสาร</span>
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                onClick={handleSaveOrder}
                disabled={saving}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-5 h-8 flex items-center gap-1.5 shadow-sm"
              >
                <Check className="w-4 h-4" />
                <span>{saving ? "กำลังบันทึก..." : "บันทึก"}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="text-xs h-8 px-4 border-slate-300 text-slate-600"
              >
                ยกเลิก
              </Button>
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
      {/* MODAL: ค้นหาตัวแทนจำหน่าย / เจ้าหนี้ (Vendor Search Modal F2)             */}
      {/* ========================================================================= */}
      <Dialog open={vendorModalOpen} onOpenChange={setVendorModalOpen}>
        <DialogContent className="max-w-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Building2 className="w-5 h-5 text-blue-600" />
              <span>ค้นหาข้อมูลผู้แทนจำหน่าย / เจ้าหนี้ (BIKVM1)</span>
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-3 text-xs my-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  value={vendorSearch}
                  onChange={(e) => setVendorSearch(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleSearchVendors() }}
                  className="pl-8 text-xs h-8 bg-white dark:bg-slate-800"
                />
              </div>
              <Button
                size="sm"
                onClick={handleSearchVendors}
                className="h-8 text-xs bg-blue-600 text-white px-3"
              >
                ค้นหา
              </Button>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded max-h-72 overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 text-[11px] sticky top-0">
                  <TableRow>
                    <TableHead className="w-24 text-center">รหัสผู้ขาย</TableHead>
                    <TableHead>ชื่อผู้แทนจำหน่าย</TableHead>
                    <TableHead className="w-28 text-center">เครดิตเทอม</TableHead>
                    <TableHead className="w-20 text-center">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingVendors ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-slate-500">
                        กำลังค้นหา...
                      </TableCell>
                    </TableRow>
                  ) : vendorList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-slate-500">
                        ไม่พบข้อมูลผู้แทนจำหน่าย
                      </TableCell>
                    </TableRow>
                  ) : (
                    vendorList.map((v) => (
                      <TableRow
                        key={v.vendor_code}
                        onDoubleClick={() => {
                          handleSelectVendor(v.vendor_code)
                          setVendorModalOpen(false)
                        }}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400">
                          {v.vendor_code}
                        </TableCell>
                        <TableCell className="font-medium">{v.vendor_name_th}</TableCell>
                        <TableCell className="text-center font-mono">{v.credit_term || 30} วัน</TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            onClick={() => {
                              handleSelectVendor(v.vendor_code)
                              setVendorModalOpen(false)
                            }}
                            className="h-6 text-[10px] px-2 bg-blue-600 text-white"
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

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setVendorModalOpen(false)}
              className="text-xs"
            >
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* ========================================================================= */}
      {/* MODAL: ค้นหาและเลือกสินค้า (Product Search Modal BIKPM1)                  */}
      {/* ========================================================================= */}
      <Dialog open={productModalOpen} onOpenChange={setProductModalOpen}>
        <DialogContent className="max-w-3xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-blue-600" />
                <span>
                  {poType === "Y" 
                    ? "เลือกรายการสินค้า — หมวดรถยนต์ (ประเภท 1-7 ตาม AS/400)" 
                    : "เลือกรายการสินค้า — หมวดทั่วไป (วัสดุ/ค่าใช้จ่าย/อุปกรณ์สำนักงาน)"}
                </span>
              </div>
              <Badge variant={poType === "Y" ? "default" : "secondary"} className={poType === "Y" ? "bg-amber-600 text-white text-[11px]" : "text-[11px]"}>
                {poType === "Y" ? "หมวดรถยนต์ (Car)" : "หมวดทั่วไป (Other)"}
              </Badge>
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-3 text-xs my-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleSearchProducts() }}
                  className="pl-8 text-xs h-8 bg-white dark:bg-slate-800"
                />
              </div>
              <Button
                size="sm"
                onClick={handleSearchProducts}
                className="h-8 text-xs bg-blue-600 text-white px-3"
              >
                ค้นหา
              </Button>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded max-h-72 overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 text-[11px] sticky top-0">
                  <TableRow>
                    <TableHead className="w-24 text-center">รหัสสินค้า</TableHead>
                    <TableHead>ชื่อสินค้า / คำอธิบาย</TableHead>
                    <TableHead className="w-32 text-center">ประเภทสินค้า</TableHead>
                    <TableHead className="w-16 text-center">หน่วย</TableHead>
                    <TableHead className="w-24 text-right">ราคาทุน</TableHead>
                    <TableHead className="w-16 text-center">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingProducts ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-6 text-slate-500">
                        กำลังค้นหารายการสินค้า...
                      </TableCell>
                    </TableRow>
                  ) : productList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-6 text-slate-500">
                        ไม่พบข้อมูลสินค้า
                      </TableCell>
                    </TableRow>
                  ) : (
                    productList.map((p) => (
                      <TableRow
                        key={p.product_code}
                        onDoubleClick={() => handleAddItem(p)}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400">
                          {p.product_code}
                        </TableCell>
                        <TableCell className="font-medium">{p.name_th}</TableCell>
                        <TableCell className="text-center">
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-normal">
                            {p.item_type_name || (p.item_type ? `ประเภท ${p.item_type}` : "-")}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center font-mono">{p.unit1 || "-"}</TableCell>
                        <TableCell className="text-right font-mono font-bold">{formatCurrency(p.cost1)}</TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            onClick={() => handleAddItem(p)}
                            className="h-6 text-[10px] px-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            + เพิ่ม
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setProductModalOpen(false)}
              className="text-xs"
            >
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* ========================================================================= */}
      {/* MODAL: พิมพ์เอกสารใบสั่งซื้อ (Print PO Preview Modal)                      */}
      {/* ========================================================================= */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent className="max-w-5xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Printer className="w-5 h-5 text-blue-600" />
              <span>พิมพ์เอกสารใบสั่งซื้อ #{printPOData?.order_no}</span>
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
                  <p className="font-mono text-xs font-bold">เลขที่: {printPOData.order_no}</p>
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

              {/* Items Table - 10 Columns exactly matching Image 1 (Excluding ลำดับ and คำอธิบายรายการ) */}
              {printPOData.items && printPOData.items.length > 0 && (
                <div className="my-1 border border-slate-300 rounded overflow-x-auto">
                  <table className="w-full text-[11px] border-collapse min-w-[760px]">
                    <thead className="bg-slate-100 font-bold border-b border-slate-300 text-slate-800">
                      <tr>
                        <th className="py-2 px-2 text-center w-24 border-r border-slate-200">รหัสสินค้า</th>
                        <th className="py-2 px-2 text-left border-r border-slate-200">ชื่อสินค้า</th>
                        <th className="py-2 px-1 text-center w-14 border-r border-slate-200">รหัสสี</th>
                        <th className="py-2 px-2 text-center w-32 border-r border-slate-200">คัสซี / เลขตัวถัง</th>
                        <th className="py-2 px-2 text-center w-28 border-r border-slate-200">เลขเครื่อง</th>
                        <th className="py-2 px-1.5 text-right w-16 border-r border-slate-200">จำนวน (#1)</th>
                        <th className="py-2 px-1.5 text-right w-16 border-r border-slate-200">จำนวน (#2)</th>
                        <th className="py-2 px-2 text-right w-28 border-r border-slate-200">ราคา/หน่วย (#1)</th>
                        <th className="py-2 px-2 text-right w-24 border-r border-slate-200">ราคา (#2)</th>
                        <th className="py-2 px-2 text-right w-28">จำนวนเงิน (บาท)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {printPOData.items.map((it: any, idx: number) => {
                        // In lineItems edit form, column 5 (คัสซี / เลขตัวถัง) displays it.engine_no, and column 6 (เลขเครื่อง) displays it.chassis_no
                        const displayChassis = it.engine_no || it.frame_no || "-"
                        const displayEngine = it.chassis_no || "-"

                        return (
                          <tr key={idx} className="hover:bg-slate-50">
                            <td className="py-1.5 px-2 text-center font-mono font-bold text-red-700 border-r border-slate-200">{it.item_code}</td>
                            <td className="py-1.5 px-2 font-bold text-slate-800 border-r border-slate-200">{it.item_name}</td>
                            <td className="py-1.5 px-1 text-center font-mono border-r border-slate-200">{it.color_code || "-"}</td>
                            <td className="py-1.5 px-2 text-center font-mono border-r border-slate-200">{displayChassis}</td>
                            <td className="py-1.5 px-2 text-center font-mono border-r border-slate-200">{displayEngine}</td>
                            <td className="py-1.5 px-1.5 text-right font-mono font-bold border-r border-slate-200">{Number(it.qty1 ?? 0)}</td>
                            <td className="py-1.5 px-1.5 text-right font-mono border-r border-slate-200">{Number(it.qty2 ?? 0)}</td>
                            <td className="py-1.5 px-2 text-right font-mono font-bold border-r border-slate-200">{formatCurrency(it.unit_cost1 ?? 0)}</td>
                            <td className="py-1.5 px-2 text-right font-mono border-r border-slate-200">{formatCurrency(it.unit_cost2 ?? 0)}</td>
                            <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900">{formatCurrency(it.amount ?? 0)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Lower Section: Left = หมายเหตุ (Note Description), Right = Summary Totals */}
              <div className="pt-2 border-t flex flex-col sm:flex-row gap-4 justify-between items-start">
                {/* ด้านซ้ายล่าง: หมายเหตุ (Note Description) */}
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

                {/* ด้านขวาล่าง: สรุปยอดเงิน */}
                <div className="w-full sm:w-80 text-right flex flex-col gap-1 text-xs border border-slate-300 rounded p-2.5 bg-slate-50">
                  <div className="flex justify-between items-center text-slate-700">
                    <span>รวมยอดเงินก่อนลด:</span>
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
                setViewMode("list")
                fetchOrders()
              }}
              className="text-xs"
            >
              กลับหน้ารายการ
            </Button>
            <Button
              size="sm"
              onClick={() => {
                printElement("printable-po-voucher", `ใบสั่งซื้อ_${printPOData?.order_no}`)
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
