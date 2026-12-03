"use client"

import React, { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Plus, ArrowLeft,
  ChevronLeft, ChevronRight, Check,
  ShoppingCart, FileText, Building2, Trash2, Edit3, Printer, Eye, AlertCircle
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
import { ColorLookupModal, ColorOption } from "@/components/lookups/ColorLookupModal"
import { ChassisLookupModal, lookupExactChassis } from "@/components/lookups/ChassisLookupModal"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { calcLevel1FromLevel2, calcLevel2FromLevel1, effectiveCvt, formatDecimal, normalizeDualQty } from "@/lib/unit-conversion"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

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
  amount_before_vat?: number
  amount_after_vat?: number
  vat_amount?: number
  item_count: number
  po_type_name?: string
  po_type_code?: string
  vat_flag?: string
  remark?: string
  first_item_code?: string
  po_status?: "OUTSTANDING" | "RECEIVED"
  is_editable?: boolean
  is_cancellable?: boolean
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
  conv_qty?: number
  unit1?: string
  unit2?: string
  is_locked?: boolean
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
  unit2?: string
  conv_qty?: number
  cost1: number
  cost2?: number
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

  // ── Screen 1: Filter & Listing State ──
  const [orders, setOrders] = useState<POHeader[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmountSum, setTotalAmountSum] = useState(0)
  const [selectedOrderNo, setSelectedOrderNo] = useState<number | null>(null)
  const [selectedDocCode, setSelectedDocCode] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const pageSize = 10

  // Filter Bar controls (Screen 1) — Default to current month
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterDept, setFilterDept] = useState("ALL")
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
  const [filterDocCode, setFilterDocCode] = useState("ALL")
  const [filterDocStatus, setFilterDocStatus] = useState<"ALL" | "A" | "I">("ALL")
  const [filterActionMode, setFilterActionMode] = useState<"ALL" | "EDITABLE" | "LOCKED">("ALL")
  const [filterPoStatus, setFilterPoStatus] = useState<"ALL" | "OUTSTANDING" | "RECEIVED">("ALL")

  // ── Lookups ──
  const [companies, setCompanies] = useState<LookupOption[]>([])
  const [branches, setBranches] = useState<LookupOption[]>([])
  const [departments, setDepartments] = useState<LookupOption[]>([])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])
  const [docTypes, setDocTypes] = useState<LookupOption[]>([])
  const [colors, setColors] = useState<ColorOption[]>([])

  // ── Screen 2: Form & Order Detail State ──
  const [isEditMode, setIsEditMode] = useState(false)
  const [isReadOnly, setIsReadOnly] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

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
  const [vatType, setVatType] = useState<"I" | "E" | "N">("E")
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
  const [activeLineIndex, setActiveLineIndex] = useState<number | null>(null)
  const [colorModalOpen, setColorModalOpen] = useState(false)
  const [chassisModalOpen, setChassisModalOpen] = useState(false)
  const [chassisModalSearch, setChassisModalSearch] = useState("")

  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [printPOData, setPrintPOData] = useState<any>(null)
  const [viewDetailTab, setViewDetailTab] = useState<"detail" | "voucher">("detail")
  const [loadingVendor, setLoadingVendor] = useState(false)

  // Form Branches filtered by current selected companyCode to eliminate duplicates across companies
  const formBranches = useMemo(() => {
    let list = branches
    if (companyCode) {
      const filtered = branches.filter((b) => b.company_code === companyCode)
      if (filtered.length > 0) list = filtered
    }
    const seen = new Set<string>()
    return list.filter((b) => {
      const k = b.code || b.branch_code
      if (!k || seen.has(k)) return false
      seen.add(k)
      return true
    })
  }, [branches, companyCode])

  // Filter Branches for Search Bar (SCRN00)
  const filterBranches = useMemo(() => {
    let list = branches
    if (filterCompany && filterCompany !== "ALL") {
      const filtered = branches.filter((b) => b.company_code === filterCompany)
      if (filtered.length > 0) list = filtered
    }
    const seen = new Set<string>()
    return list.filter((b) => {
      const k = b.code || b.branch_code
      if (!k || seen.has(k)) return false
      seen.add(k)
      return true
    })
  }, [branches, filterCompany])

  // Keep branchCode and shipToBranch in sync with available company branches
  useEffect(() => {
    if (formBranches.length > 0) {
      const exists = formBranches.some((b) => (b.code || b.branch_code) === branchCode)
      if (!exists) {
        const first = formBranches[0].code || formBranches[0].branch_code || "00"
        setBranchCode(first)
      }
      const shipExists = formBranches.some((b) => (b.code || b.branch_code) === shipToBranch)
      if (!shipExists) {
        const first = formBranches[0].code || formBranches[0].branch_code || "00"
        setShipToBranch(first)
      }
    }
  }, [formBranches])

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
        setColors(data.colors || [])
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
      if (filterPoStatus && filterPoStatus !== "ALL") q.append("po_status", filterPoStatus)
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
          setSelectedDocCode(items[0].doc_code || null)
        }
      }
    } catch (e) {
      console.error("Failed to fetch orders", e)
    } finally {
      setLoading(false)
    }
  }

  const isCompleteOrEmptyDate = (val: string) => {
    const v = (val || "").trim()
    if (!v) return true
    if (v.includes("/") || v.includes("-")) {
      const parts = v.split(/[\/\-]/)
      return (
        parts.length === 3 &&
        parts[0].length >= 1 &&
        parts[1].length >= 1 &&
        parts[2].length >= 2 &&
        parseAS400Date(v) !== null
      )
    }
    return v.length >= 6 && parseAS400Date(v) !== null
  }

  useEffect(() => {
    if (viewMode === "list") {
      if (!isCompleteOrEmptyDate(filterDateFrom) || !isCompleteOrEmptyDate(filterDateTo)) {
        return
      }
      setPage(1)
      fetchOrders()
    }
  }, [
    viewMode,
    filterCompany,
    filterBranch,
    filterDept,
    filterDocCode,
    filterPoStatus,
    filterDateFrom,
    filterDateTo,
  ])

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1)
      fetchOrders()
    }, 350)
    return () => clearTimeout(timer)
  }, [filterSearch])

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
        } else if (viewMode === "form") {
          e.preventDefault()
          handleOpenProductModal()
        }
      } else if (e.key === "F2") {
        if (viewMode === "form") {
          e.preventDefault()
          handleOpenVendorModal()
        }
      } else if (e.key === "F5") {
        if (viewMode === "list" && selectedOrderNo) {
          e.preventDefault()
          handleOpenEditPO(selectedOrderNo, selectedDocCode || undefined)
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [viewMode, selectedOrderNo, selectedDocCode, router])

  const handleApplyFilter = () => {
    setPage(1)
    fetchOrders()
  }

  // ── Pagination calculations ──
  const filteredOrders = useMemo(() => {
    return orders.filter((o: any) => {
      const sts = (o.status || "A").toUpperCase()
      if (filterDocStatus !== "ALL" && sts !== filterDocStatus) return false
      if (filterActionMode !== "ALL") {
        const isEditable = sts !== "I" && (o.is_editable !== undefined ? Boolean(o.is_editable) : o.po_status !== "RECEIVED")
        if (filterActionMode === "EDITABLE" && !isEditable) return false
        if (filterActionMode === "LOCKED" && isEditable) return false
      }
      return true
    })
  }, [orders, filterDocStatus, filterActionMode])

  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredOrders.slice(start, start + pageSize)
  }, [filteredOrders, page, pageSize])

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize))

  // ── Unified Order Loader for Edit Mode & Read-Only View/Print Mode (Rule 41 Standard) ──
  const loadOrderData = async (targetOrderNo: number | string, readOnly: boolean, targetDocCode?: string) => {
    if (!targetOrderNo || targetOrderNo === "undefined") return
    setLoading(true)
    try {
      const q = new URLSearchParams()
      const dcd = targetDocCode || selectedDocCode || (filterDocCode !== "ALL" ? filterDocCode : "")
      if (dcd) q.append("doc_code", dcd)
      if (filterCompany && filterCompany !== "ALL") q.append("company_code", filterCompany)
      if (filterBranch && filterBranch !== "ALL") q.append("branch_code", filterBranch)
      const qs = q.toString() ? `?${q.toString()}` : ""
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/orders/${targetOrderNo}${qs}`)
      if (res.ok) {
        const data = await res.json()
        const h = data.header || data

        // Lines (AS/400 format: QO1 != QR1 or QO2 != QR2 -> locked in red, non-active)
        const rawLines = data.lines || data.items || []
        const lines: POLineItem[] = rawLines.map((l: any, idx: number) => {
          const q1 = Number(l.qty1 !== undefined ? l.qty1 : (l.order_qty || 1))
          const q2 = Number(l.qty2 || 0)
          const qr1 = l.qr1 !== undefined && l.qr1 !== null ? Number(l.qr1) : q1
          const qr2 = l.qr2 !== undefined && l.qr2 !== null ? Number(l.qr2) : q2
          const u1 = Number(l.unit_cost1 !== undefined ? l.unit_cost1 : (l.unit_price || 0))
          const u2 = Number(l.unit_cost2 || 0)
          const amt = (q1 * u1 + q2 * u2 > 0) ? Math.round(((q1 * u1) + (q2 * u2)) * 100) / 100 : Number(l.amount || 0)
          const iCode = (l.item_code || l.product_code || "").trim()
          const iName = (l.item_name || l.product_name || iCode).trim()
          const noteVal = (l.note || "").trim()
          const lineStatus = (l.status || "A").trim().toUpperCase()
          const isLineLocked = Boolean(l.is_locked) || (q1 !== qr1) || (q2 !== qr2) || lineStatus === "I"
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
            conv_qty: effectiveCvt(l.conv_qty),
            unit1: (l.unit1 || "").trim(),
            unit2: (l.unit2 || "").trim(),
            is_locked: isLineLocked,
            unit_cost1: u1,
            unit_cost1_str: formatCost(u1),
            unit_cost2: u2,
            unit_cost2_str: formatCost(u2),
            note: noteVal,
            amount: amt,
            status: lineStatus,
          }
        })
        setLineItems(lines)

        const currentStatus = (h.status || h.STSOT3 || "").trim().toUpperCase()
        const allLinesLocked = lines.length > 0 && lines.every((it) => it.is_locked)
        const effectiveReadOnly = readOnly || currentStatus === "I" || currentStatus === "C" || allLinesLocked

        setIsEditMode(true)
        setIsReadOnly(effectiveReadOnly)
        setFormError(null)
        setOrderNo(formatDocNo(h.order_no || targetOrderNo))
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
        setWarehouse(h.warehouse_code || (h.doc_code === "501" ? "GD1" : "W00"))
        const term = Number(h.credit_term || 30)
        setCreditTerm(term)
        setDeliveryDueDate(calculateDueDate(dtStr, term))
        const rawVat = (h.vat_flag || "E").toUpperCase()
        if (rawVat === "I") {
          setVatType("I")
        } else if (rawVat === "N") {
          setVatType("N")
        } else {
          setVatType("E")
        }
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

        // Load vendor info directly from header first
        const vCode = (h.vendor_code || "").trim()
        if (vCode) {
          setVendorCode(vCode)
          setVendorName(h.vendor_name || h.desc1 || "")
          setVendorAddress1(h.vendor_address1 || h.desc2 || "")
          setVendorAddress2(h.vendor_address2 || h.desc3 || "")
          setTaxBranchLine(h.tax_branch_line || "สำนักงานใหญ่")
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

        // Set print data for quick printing
        const isCar = (h.doc_code === "501" || h.po_type_code === "Y")
        const poTypeDesc = isCar ? "501 — ใบสั่งซื้อรถยนต์ (Car)" : "502 — ใบสั่งซื้อทั่วไป (General)"
        const compObj = companies.find(c => c.code === (h.company_code || "99"))
        const branchObj = branches.find(b => b.code === (h.branch_code || "00"))
        const deptObj = departments.find(d => d.code === (h.dept_code || "01"))
        const sub = lines.reduce((acc: number, it: any) => acc + (Number(it.amount) || 0), 0)
        const isVat = (h.vat_flag || "Y").toUpperCase() !== "N"
        const vat = isVat && sub > 0 ? Math.round(sub * 0.07 * 100) / 100 : 0
        const grand = Math.round((sub + vat) * 100) / 100

        setPrintPOData({
          order_no: h.order_no || targetOrderNo,
          order_date: dtStr,
          po_type_desc: poTypeDesc,
          doc_code: h.doc_code || "501",
          company_code: h.company_code || "99",
          company_name: compObj ? `${compObj.code} — ${compObj.name}` : "99 — บริษัท ระยองอีซูซุเซลส์ จำกัด",
          branch_code: h.branch_code || "00",
          branch_name: branchObj ? `${branchObj.code} — ${branchObj.name}` : "00 — สำนักงานใหญ่",
          dept_code: h.dept_code || "01",
          dept_name: deptObj ? `${deptObj.code} — ${deptObj.name}` : (h.dept_name || `แผนก ${h.dept_code || "01"}`),
          warehouse_code: h.warehouse_code || (isCar ? "GD1" : "W00"),
          delivery_date: h.delivery_date_formatted || "-",
          credit_term: term,
          vat_flag: (h.vat_flag || "E").toUpperCase(),
          status: (h.status || "A").trim(),
          vendor_code: vCode,
          vendor_name: h.vendor_name || "",
          tax_branch: h.tax_branch_line || "สำนักงานใหญ่",
          address: `${h.vendor_address1 || ""} ${h.vendor_address2 || ""}`.trim() || "-",
          items: lines,
          note_desc: [h.desc1, h.desc2, h.desc3].filter(Boolean).join("\n"),
          subtotal: sub,
          discount: 0,
          vat: vat,
          grand_total: grand,
          th_baht: thaiBahtText(grand)
        })

        // Switch to full-page form screen!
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

  const handleOpenEditPO = (targetOrderNo: number | string, targetDocCode?: string) => {
    loadOrderData(targetOrderNo, false, targetDocCode)
  }

  const handleOpenViewDetail = (targetOrderNo?: number | string, targetDocCode?: string) => {
    const oNo = targetOrderNo || selectedOrderNo
    const dcd = targetDocCode || selectedDocCode || undefined
    if (oNo) {
      loadOrderData(oNo, true, dcd)
    }
  }

  const handlePrintSelectedOrder = (targetOrderNo?: number, targetDocCode?: string) => {
    handleOpenViewDetail(targetOrderNo, targetDocCode)
  }

  // ── Vendor Info Fetcher (ดึงข้อมูลผู้จำหน่ายจาก BIKVM1: VNOVM1 -> TNMVM1) ──
  const handleSelectVendor = async (vno: string) => {
    const cleanVno = (vno || "").trim()
    if (!cleanVno) return
    setLoadingVendor(true)
    try {
      const res = await fetch(
        `${API_BASE}/api/purchasing/apm110/vendor-info?vendor_code=${encodeURIComponent(cleanVno)}&company_code=${companyCode || "99"}&dept_code=${deptCode || "01"}`
      )
      if (res.ok) {
        const vInfo = await res.json()
        setFormError(null)
        setVendorCode(vInfo.vendor_code || cleanVno)
        setVendorName(vInfo.vendor_name_th || "")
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
      } else {
        const err = await res.json().catch(() => ({}))
        setFormError(err.detail || `ไม่พบข้อมูลผู้จำหน่ายรหัส ${cleanVno} ในระบบ`)
        setVendorName("")
      }
    } catch (e) {
      console.error("Error loading vendor info", e)
      setFormError(`ไม่สามารถดึงข้อมูลผู้จำหน่ายรหัส ${cleanVno} ได้`)
    } finally {
      setLoadingVendor(false)
    }
  }

  // ── Open Screen 2 for New PO ──
  const handleOpenNewPO = async () => {
    setIsEditMode(false)
    setIsReadOnly(false)
    setFormError(null)

    // กำหนดประเภทใบสั่งซื้อตามตัวกรองที่เลือกไว้ในหน้ารายการ (ดีฟอลต์ 501 รถยนต์ หรือถ้าเลือกกรอง 502-504 ให้เป็นทั่วไป)
    const isCarDoc = filterDocCode === "501" || filterDocCode === "ALL"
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
    // ดีฟอลต์การคิดภาษี (VAT): 501 รถยนต์ = รวมภาษี (I), 502 ทั่วไป = แยกภาษีมูลค่าเพิ่ม (E)
    setVatType(isCarDoc ? "I" : "E")
    setOrderType("P")
    setReqNo("")
    setShipToBranch("00")
    // ดีฟอลต์คลังสินค้า: 501 รถยนต์ = GD1, 502 ทั่วไป = W00
    setWarehouse(isCarDoc ? "GD1" : "W00")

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
      const monthParam = encodeURIComponent(monthStr || getCurrentTxnMonth())
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/next-po-number?doc_code=${currentDocCode}&company_code=${companyCode || '99'}&branch_code=${branchCode || '00'}&trans_month=${monthParam}`)
      if (res.ok) {
        const data = await res.json()
        const nextNum = data.next_po_number ?? data.po_number
        setOrderNo(nextNum ? String(nextNum) : "")
      } else {
        setOrderNo("")
      }
    } catch {
      setOrderNo("")
    }

    setViewMode("form")
  }

  // ── Calculation of Totals (Active items only) ──
  const activeLineItems = useMemo(() => {
    return lineItems.filter(item => (item.status || "A") !== "I")
  }, [lineItems])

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

  // ── Add Item to Subfile (AS/400 BIKPM1) ──
  const handleAddItem = (prod: ProductItem) => {
    setFormError(null)
    const cvt = effectiveCvt(prod.conv_qty)
    const cost = Math.round((prod.cost1 || 0) * 100) / 100
    const cost2Default = cvt > 1
      ? ((prod.cost2 && prod.cost2 > 0) ? Math.round(prod.cost2 * 1000) / 1000 : calcLevel2FromLevel1(cost, cvt))
      : 0
    if (activeLineIndex !== null && activeLineIndex >= 0 && activeLineIndex < lineItems.length) {
      const updated = [...lineItems]
      const cur = updated[activeLineIndex]
      const finalCost = cur.unit_cost1 > 0 ? cur.unit_cost1 : cost
      const finalCost2 = cvt > 1
        ? ((cur.unit_cost2 && cur.unit_cost2 > 0) ? cur.unit_cost2 : calcLevel2FromLevel1(finalCost, cvt))
        : 0
      const norm = normalizeDualQty(cur.qty1 || 1, cur.qty2 || 0, cvt)
      updated[activeLineIndex] = {
        ...cur,
        item_code: prod.product_code,
        item_name: prod.name_th || prod.name_en || prod.product_code,
        conv_qty: cvt,
        unit1: prod.unit1 || "",
        unit2: prod.unit2 || "",
        qty1: norm.qty1,
        qty2: norm.qty2,
        qr1: norm.qty1,
        qr2: norm.qty2,
        unit_cost1: finalCost,
        unit_cost1_str: formatCost(finalCost),
        unit_cost2: finalCost2,
        unit_cost2_str: formatDecimal(finalCost2, 3),
        amount: Math.round(((norm.qty1 * finalCost) + (norm.qty2 * finalCost2)) * 100) / 100,
      }
      setLineItems(updated)
      setActiveLineIndex(null)
    } else {
      const newItem: POLineItem = {
        seq_no: lineItems.length + 1,
        item_code: prod.product_code,
        item_name: prod.name_th || prod.name_en || prod.product_code,
        color_code: "",
        chassis_no: "",
        engine_no: "",
        conv_qty: cvt,
        unit1: prod.unit1 || "",
        unit2: prod.unit2 || "",
        qty1: 1,
        qty2: 0,
        unit_cost1: cost,
        unit_cost1_str: formatCost(cost),
        unit_cost2: cost2Default,
        unit_cost2_str: formatDecimal(cost2Default, 3),
        note: "",
        amount: cost,
        status: "A"
      }
      setLineItems([...lineItems, newItem])
    }
    setProductModalOpen(false)
  }

  // ── Auto-lookup product details when typing item_code directly (Driver Key Auto-lookup) ──
  const handleLookupProductCode = async (index: number, code: string) => {
    const cleanCode = (code || "").trim().toUpperCase()
    if (!cleanCode) {
      const updated = [...lineItems]
      if (updated[index]) {
        updated[index] = {
          ...updated[index],
          item_code: "",
          item_name: "",
        }
        setLineItems(updated)
      }
      return
    }
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/products?po_type=${poType}&search=${encodeURIComponent(cleanCode)}&limit=10`)
      if (res.ok) {
        const list: ProductItem[] = await res.json()
        const exact = list.find((p) => p.product_code.trim().toUpperCase() === cleanCode) || list[0]
        if (exact) {
          setFormError(null)
          const updated = [...lineItems]
          const cur = updated[index]
          if (cur) {
            const cvt = effectiveCvt(exact.conv_qty)
            const cost = cur.unit_cost1 > 0 ? cur.unit_cost1 : Math.round((exact.cost1 || 0) * 100) / 100
            const cost2 = cvt > 1
              ? ((cur.unit_cost2 && cur.unit_cost2 > 0) ? cur.unit_cost2 : ((exact.cost2 && exact.cost2 > 0) ? Math.round(exact.cost2 * 1000) / 1000 : calcLevel2FromLevel1(cost, cvt)))
              : 0
            const norm = normalizeDualQty(cur.qty1 || 1, cur.qty2 || 0, cvt)
            updated[index] = {
              ...cur,
              item_code: exact.product_code,
              item_name: exact.name_th || exact.name_en || exact.product_code,
              conv_qty: cvt,
              unit1: exact.unit1 || "",
              unit2: exact.unit2 || "",
              qty1: norm.qty1,
              qty2: norm.qty2,
              qr1: norm.qty1,
              qr2: norm.qty2,
              unit_cost1: cost,
              unit_cost1_str: formatCost(cost),
              unit_cost2: cost2,
              unit_cost2_str: formatDecimal(cost2, 3),
              amount: Math.round(((norm.qty1 * cost) + (norm.qty2 * cost2)) * 100) / 100
            }
            setLineItems(updated)
          }
        } else {
          setFormError(poType === "Y"
            ? `รหัสสินค้า "${cleanCode}" ไม่ใช่สินค้าหมวดรถยนต์ (ประเภท 1-7)`
            : `รหัสสินค้า "${cleanCode}" เป็นสินค้าหมวดรถยนต์ ไม่สามารถสั่งซื้อในหมวดทั่วไปได้`)
        }
      }
    } catch (e) {
      console.error("Failed to lookup product code", e)
    }
  }

  const handleDeleteItem = (index: number) => {
    if (lineItems[index]?.is_locked) return
    const updated = lineItems.filter((_, i) => i !== index).map((item, idx) => ({
      ...item,
      seq_no: idx + 1
    }))
    setLineItems(updated)
  }

  const handleUpdateItemField = (index: number, field: keyof POLineItem, value: any, displayStr?: string) => {
    setLineItems((prev) => {
      if (prev[index]?.is_locked) return prev
      const updated = [...prev]
      const item = { ...updated[index], [field]: value }
      const cvt = effectiveCvt(item.conv_qty)
      // Keep QR1/QR2 synced during typing; normalize qty2 -> qty1 on blur
      if (field === "qty1" || field === "qty2") {
        const q1 = Math.max(0, Math.round(Number(item.qty1) || 0))
        const q2 = cvt > 1 ? Math.max(0, Math.round(Number(item.qty2) || 0)) : 0
        item.qty1 = q1
        item.qty2 = q2
        item.qr1 = q1
        item.qr2 = q2
      }
      if (field === "unit_cost1") {
        const u1 = Math.max(0, Math.round((Number(value) || 0) * 100) / 100)
        item.unit_cost1 = u1
        item.unit_cost1_str = displayStr ?? formatCost(u1)
        const u2 = calcLevel2FromLevel1(u1, cvt)
        item.unit_cost2 = u2
        item.unit_cost2_str = formatDecimal(u2, 3)
      } else if (field === "unit_cost2") {
        const u2 = cvt > 1 ? Math.max(0, Math.round((Number(value) || 0) * 1000) / 1000) : 0
        item.unit_cost2 = u2
        item.unit_cost2_str = displayStr ?? formatDecimal(u2, 3)
        if (cvt > 1) {
          const u1 = calcLevel1FromLevel2(u2, cvt)
          item.unit_cost1 = u1
          item.unit_cost1_str = formatCost(u1)
        }
      }
      const q1 = Number(item.qty1 || 0)
      const q2 = Number(item.qty2 || 0)
      const u1 = Number(item.unit_cost1 || 0)
      const u2 = Number(item.unit_cost2 || 0)
      item.amount = Math.round(((q1 * u1) + (q2 * u2)) * 100) / 100
      updated[index] = item
      return updated
    })
  }

  const handleNormalizeItemQty = (index: number) => {
    setLineItems((prev) => {
      if (prev[index]?.is_locked) return prev
      const item = prev[index]
      if (!item) return prev
      const cvt = effectiveCvt(item.conv_qty)
      const norm = normalizeDualQty(item.qty1, item.qty2, cvt)
      if (norm.qty1 === Number(item.qty1 || 0) && norm.qty2 === Number(item.qty2 || 0)) return prev
      const updated = [...prev]
      const u1 = Number(item.unit_cost1 || 0)
      const u2 = Number(item.unit_cost2 || 0)
      updated[index] = {
        ...item,
        qty1: norm.qty1,
        qty2: norm.qty2,
        qr1: norm.qty1,
        qr2: norm.qty2,
        amount: Math.round(((norm.qty1 * u1) + (norm.qty2 * u2)) * 100) / 100,
      }
      return updated
    })
  }

  const handleUpdateItemQty = (index: number, newQty: number) => {
    handleUpdateItemField(index, "qty1", newQty)
  }

  const handleUpdateItemPrice = (index: number, newPrice: number) => {
    handleUpdateItemField(index, "unit_cost1", newPrice)
  }

  // ── Save Order ──
  const handleSaveOrder = async () => {
    setFormError(null)
    if (!vendorCode) {
      setFormError("กรุณาระบุรหัสผู้แทนจำหน่าย / เจ้าหนี้")
      return
    }
    if (lineItems.length === 0) {
      setFormError("กรุณาเลือกรายการสินค้าในใบสั่งซื้ออย่างน้อย 1 รายการ")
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
        vat_flag: vatType,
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
          qr1: it.is_locked && it.qr1 !== undefined ? Number(it.qr1) : Number(it.qty1 || 0),
          qr2: it.is_locked && it.qr2 !== undefined ? Number(it.qr2) : Number(it.qty2 || 0),
          is_locked: Boolean(it.is_locked),
          unit_cost1: Number(it.unit_cost1 || 0),
          unit_cost2: Number(it.unit_cost2 || 0),
          amount: Number(it.amount || 0),
          branch_code: branchCode,
          dept_code: deptCode,
          frame_no: it.chassis_no || "",
          engine_no: it.engine_no || "",
          color_code: it.color_code || "",
          note: it.note || "",
          status: it.status || "A"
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
        setIsEditMode(true)

        const compObj = companies.find(c => c.code === companyCode)
        const branchObj = branches.find(b => (b.code || b.branch_code) === branchCode)
        const deptObj = departments.find(d => d.code === deptCode)

        // Setup print data (Active items only)
        setPrintPOData({
          order_no: savedOrderNo,
          order_date: poDate,
          doc_code: docCode,
          po_type_desc: docCode === "501" ? "501 — ใบสั่งซื้อรถยนต์" : "502 — ใบสั่งซื้อทั่วไป",
          company_code: companyCode,
          company_name: compObj ? `${compObj.code} — ${compObj.name}` : "99 — บ.ระยองอีซูซุเซลส์ จก.",
          branch_code: branchCode,
          branch_name: branchObj ? `${branchObj.code || branchObj.branch_code} — ${branchObj.name}` : "00 — สำนักงานใหญ่",
          dept_code: deptCode,
          dept_name: deptObj ? `${deptObj.code} — ${deptObj.name}` : `แผนก ${deptCode}`,
          warehouse_code: warehouse,
          delivery_date: deliveryDueDate || "-",
          credit_term: creditTerm,
          vat_flag: vatType,
          status: "A",
          vendor_code: vendorCode,
          vendor_name: vendorName,
          tax_branch: taxBranchLine,
          address: `${vendorAddress1} ${vendorAddress2}`.trim() || "-",
          items: activeLineItems,
          note_desc: noteDesc,
          subtotal: vatType === "I" ? netBeforeVat : subTotal,
          discount: totalDiscount,
          vat: vatAmount,
          grand_total: grandTotal,
          th_baht: thaiBahtText(grandTotal)
        })

        fetchOrders()
        setPrintModalOpen(true)
      } else {
        const err = await res.json().catch(() => null)
        setFormError(`เกิดข้อผิดพลาดในการบันทึก: ${err?.detail || err?.message || res.statusText || "ไม่สามารถบันทึกได้"}`)
      }
    } catch (e: any) {
      console.error("Save error", e)
      setFormError(`เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์: ${e?.message || e}`)
    } finally {
      setSaving(false)
    }
  }

  const handleOpenPrintPreviewCurrent = () => {
    const docCode = poType === "Y" ? "501" : "502"
    const compObj = companies.find(c => c.code === companyCode)
    const branchObj = branches.find(b => (b.code || b.branch_code) === branchCode)
    const deptObj = departments.find(d => d.code === deptCode)

    setPrintPOData({
      order_no: orderNo,
      order_date: poDate,
      doc_code: docCode,
      po_type_desc: docCode === "501" ? "501 — ใบสั่งซื้อรถยนต์" : "502 — ใบสั่งซื้อทั่วไป",
      company_code: companyCode,
      company_name: compObj ? `${compObj.code} — ${compObj.name}` : "99 — บ.ระยองอีซูซุเซลส์ จก.",
      branch_code: branchCode,
      branch_name: branchObj ? `${branchObj.code || branchObj.branch_code} — ${branchObj.name}` : "00 — สำนักงานใหญ่",
      dept_code: deptCode,
      dept_name: deptObj ? `${deptObj.code} — ${deptObj.name}` : `แผนก ${deptCode}`,
      warehouse_code: warehouse,
      delivery_date: deliveryDueDate || "-",
      credit_term: creditTerm,
      vat_flag: vatType,
      status: "A",
      vendor_code: vendorCode,
      vendor_name: vendorName,
      tax_branch: taxBranchLine,
      address: `${vendorAddress1} ${vendorAddress2}`.trim() || "-",
      items: activeLineItems,
      note_desc: noteDesc,
      subtotal: vatType === "I" ? netBeforeVat : subTotal,
      discount: totalDiscount,
      vat: vatAmount,
      grand_total: grandTotal,
      th_baht: thaiBahtText(grandTotal)
    })
    setViewDetailTab("voucher")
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

  // Live Search (1st character, 150ms debounce) for Vendor & Product Modals
  useEffect(() => {
    if (!vendorModalOpen) return
    const timer = setTimeout(() => { handleSearchVendors() }, 150)
    return () => clearTimeout(timer)
  }, [vendorModalOpen, vendorSearch])

  useEffect(() => {
    if (!productModalOpen) return
    const timer = setTimeout(() => { handleSearchProducts() }, 150)
    return () => clearTimeout(timer)
  }, [productModalOpen, productSearch])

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
  const handleOpenProductModal = async (targetIndex?: number) => {
    const searchVal = typeof targetIndex === "number" ? (lineItems[targetIndex]?.item_code || "") : ""
    setActiveLineIndex(typeof targetIndex === "number" ? targetIndex : null)
    setProductSearch(searchVal)
    setProductModalOpen(true)
    setLoadingProducts(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/products?po_type=${poType}&search=${encodeURIComponent(searchVal)}&limit=100`)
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
    <div className="flex flex-col h-full bg-background overflow-hidden text-slate-800 dark:text-slate-200">

      {/* ========================================================================= */}
      {/* SCREEN 1: ผังงาน-ใบสั่งซื้อ (Purchasing Orders Workflow / List View)      */}
      {/* ========================================================================= */}
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">

          {/* Top Title / Breadcrumb (shrink-0) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-red-600/10 text-red-600 rounded">
                <ShoppingCart className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground tracking-tight">
                    ผังงาน-ใบสั่งซื้อ (APM110 — Purchasing Orders Workflow)
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] text-red-600 bg-red-500/10 border-red-500/30">
                    APM110
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{totalCount}</strong> รายการ · ยอดรวมสะสม <strong className="font-mono text-foreground">{formatCurrency(totalAmountSum)}</strong> บาท
                </div>
              </div>
            </div>
          </div>

          {/* Filter Panel (shrink-0) */}
          <div className="bg-card border-b border-border p-2.5 text-xs shrink-0">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 mb-2">
              {/* บริษัท */}
              <div className="flex items-center gap-2">
                <span className="w-16 font-medium text-muted-foreground text-right shrink-0">บริษัท</span>
                <select
                  value={filterCompany}
                  onChange={(e) => setFilterCompany(e.target.value)}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-red-500"
                >
                  <option value="ALL">ทุกบริษัท (ALL)</option>
                  {companies.map((c) => (
                    <option key={c.code} value={c.code}>{c.code} {c.name}</option>
                  ))}
                </select>
              </div>

              {/* สาขา */}
              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">สาขา</span>
                <select
                  value={filterBranch}
                  onChange={(e) => setFilterBranch(e.target.value)}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-red-500"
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
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">แผนก</span>
                <select
                  value={filterDept}
                  onChange={(e) => setFilterDept(e.target.value)}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-red-500"
                >
                  <option value="ALL">ทุกแผนก (ALL)</option>
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>{d.code} {d.name}</option>
                  ))}
                </select>
              </div>

              {/* ประเภทเอกสาร */}
              <div className="flex items-center gap-2">
                <span className="w-20 font-medium text-muted-foreground text-right shrink-0">ประเภทเอกสาร</span>
                <select
                  value={filterDocCode}
                  onChange={(e) => setFilterDocCode(e.target.value)}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-red-500"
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

            {/* Row 2: ช่วงระหว่างวันที่, ประเภท/เลขที่เอกสาร และ สถานะการรับของ (P.O. Status) */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 border-t border-border">
              {/* ช่วงระหว่างวันที่ */}
              <div className="flex items-center gap-2 shrink-0">
                <span className="w-24 font-medium text-muted-foreground text-right shrink-0">ช่วงระหว่างวันที่</span>
                <div className="w-28">
                  <AS400DatePicker
                    value={filterDateFrom}
                    onChange={setFilterDateFrom}
                    className="w-full text-xs h-7"
                  />
                </div>
                <span className="text-muted-foreground shrink-0">ถึง</span>
                <div className="w-28">
                  <AS400DatePicker
                    value={filterDateTo}
                    onChange={setFilterDateTo}
                    className="w-full text-xs h-7"
                  />
                </div>
              </div>

              {/* สถานะเอกสาร */}
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs shrink-0">
                  สถานะเอกสาร:
                </span>
                <select
                  value={filterDocStatus}
                  onChange={(e) => {
                    setFilterDocStatus(e.target.value as "ALL" | "A" | "I")
                    setPage(1)
                  }}
                  className="h-7 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold cursor-pointer shadow-xs"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="A">ปกติ</option>
                  <option value="I">ยกเลิก</option>
                </select>
              </div>

              {/* การจัดการ */}
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs shrink-0">
                  การจัดการ:
                </span>
                <select
                  value={filterActionMode}
                  onChange={(e) => {
                    setFilterActionMode(e.target.value as "ALL" | "EDITABLE" | "LOCKED")
                    setPage(1)
                  }}
                  className="h-7 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold cursor-pointer shadow-xs"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="EDITABLE">แก้ไขได้</option>
                  <option value="LOCKED">ดูข้อมูลอย่างเดียว</option>
                </select>
              </div>

              {/* สถานะการรับของ */}
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs shrink-0">
                  สถานะรับของ:
                </span>
                <select
                  value={filterPoStatus}
                  onChange={(e) => {
                    const val = e.target.value as "ALL" | "OUTSTANDING" | "RECEIVED"
                    setFilterPoStatus(val)
                  }}
                  className="h-7 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold cursor-pointer shadow-xs"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="OUTSTANDING">ค้างรับ</option>
                  <option value="RECEIVED">รับแล้ว</option>
                </select>
              </div>

              {/* ประเภท / เลขที่เอกสาร */}
              <div className="flex items-center gap-2 flex-1 min-w-[260px]">
                <span className="font-medium text-muted-foreground text-right shrink-0">ประเภท/เลขที่เอกสาร</span>
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={filterSearch}
                    onChange={(e) => setFilterSearch(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") handleApplyFilter() }}
                    className="pl-8 text-xs bg-background border-border h-7"
                  />
                </div>
                <Button
                  size="sm"
                  onClick={handleApplyFilter}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-7 px-3 shrink-0 font-medium"
                >
                  ค้นหา...
                </Button>
              </div>
            </div>
          </div>

          {/* Main Table (flex-1 overflow-auto border-b border-border bg-card shadow-inner) */}
          <div className="flex-1 overflow-auto border-b border-border bg-card shadow-inner">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border">
                <TableRow className="h-7 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">#</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px]">สถานะ</TableHead>
                  <TableHead className="w-28 text-center font-semibold text-[11px]">ประเภทใบสั่งซื้อ</TableHead>
                  <TableHead className="w-24 text-center font-semibold text-[11px] font-mono">เลขที่ใบสั่งซื้อ</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px] font-mono">วันที่</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px] font-mono">กำหนดส่ง</TableHead>
                  <TableHead className="min-w-[200px] font-semibold text-[11px]">รหัสสินค้า / ผู้จำหน่าย</TableHead>
                  <TableHead className="w-24 text-center font-semibold text-[11px]">เงื่อนไขชำระ</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px]">ภาษีมูลค่าเพิ่ม</TableHead>
                  <TableHead className="w-24 text-right font-semibold text-[11px] font-mono">ก่อนภาษี</TableHead>
                  <TableHead className="w-24 text-right font-semibold text-[11px] font-mono">หลังภาษี</TableHead>
                  <TableHead className="min-w-[140px] font-semibold text-[11px]">หมายเหตุ</TableHead>
                  <TableHead className="w-28 text-center font-semibold text-[11px]">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-64 text-center text-xs text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin text-red-600" />
                        <span>กำลังดึงข้อมูลใบสั่งซื้อ...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedOrders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-64 text-center text-xs text-muted-foreground">
                      ไม่พบข้อมูลใบสั่งซื้อตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedOrders.map((ord, rIdx) => {
                    const globalIdx = (page - 1) * pageSize + rIdx
                    const isSelected = selectedOrderNo === ord.order_no && (!selectedDocCode || selectedDocCode === ord.doc_code)
                    const isCar = ord.po_type_code === "Y" || ord.doc_code === "501"
                    const canEdit = (ord.status || "A").toUpperCase() !== "I" && (ord.is_editable !== undefined ? Boolean(ord.is_editable) : ord.po_status !== "RECEIVED")
                    return (
                      <TableRow
                        key={`${ord.doc_code}-${ord.order_no}`}
                        onClick={() => {
                          setSelectedOrderNo(ord.order_no)
                          setSelectedDocCode(ord.doc_code || null)
                        }}
                        onDoubleClick={() => canEdit ? handleOpenEditPO(ord.order_no, ord.doc_code) : loadOrderData(ord.order_no, true, ord.doc_code)}
                        className={cn(
                          "h-8 py-1 px-2.5 cursor-pointer text-xs transition-colors border-b border-border/50",
                          isSelected
                            ? "bg-red-500/10 hover:bg-red-500/15 font-medium"
                            : "hover:bg-muted/40",
                          rIdx % 2 === 1 && !isSelected && "bg-muted/15"
                        )}
                        title={canEdit ? "ดับเบิลคลิกเพื่อแก้ไขข้อมูล (F5)" : "ดับเบิลคลิกเพื่อดูข้อมูล / พิมพ์เอกสาร"}
                      >
                        <TableCell className="font-mono text-center text-muted-foreground text-[10px] py-1 px-2">
                          {globalIdx + 1}
                        </TableCell>
                        <TableCell className="text-center font-semibold">
                          {ord.status === "I" ? (
                            <Badge variant="destructive" className="text-[10px] px-2 py-0.5 bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium rounded-full border">
                              ยกเลิก
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] px-2 py-0.5 bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium rounded-full border">
                              ปกติ
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={`text-[10px] px-1.5 py-0 font-normal ${isCar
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
                          {formatDocNo(ord.order_no)}
                        </TableCell>
                        <TableCell className="text-center font-mono">
                          {ord.order_date_formatted || "-"}
                        </TableCell>
                        <TableCell className="text-center font-mono text-muted-foreground">
                          {ord.delivery_date_formatted || ord.order_date_formatted || "-"}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium text-foreground truncate">
                              {ord.vendor_code} {ord.vendor_name}
                            </span>
                            {ord.first_item_code && (
                              <span className="text-[10px] text-muted-foreground font-mono">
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
                            <span className="text-muted-foreground text-xs">ยกเว้น</span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">7%</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono font-medium text-foreground">
                          {formatCurrency(
                            ord.amount_before_vat !== undefined
                              ? ord.amount_before_vat
                              : (ord.vat_flag === "I"
                                ? Math.round((ord.total_amount - (ord.total_amount * 7 / 107)) * 100) / 100
                                : ord.total_amount)
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-foreground">
                          {formatCurrency(
                            ord.amount_after_vat !== undefined
                              ? ord.amount_after_vat
                              : (ord.vat_flag === "N"
                                ? ord.total_amount
                                : ord.vat_flag === "I"
                                  ? ord.total_amount
                                  : Math.round((ord.total_amount * 1.07) * 100) / 100)
                          )}
                        </TableCell>
                        <TableCell className="text-muted-foreground truncate max-w-[200px]">
                          {ord.remark || ord.dept_name || "-"}
                        </TableCell>
                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center">
                            {canEdit ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                title="แก้ไขข้อมูลใบสั่งซื้อ"
                                onClick={() => handleOpenEditPO(ord.order_no, ord.doc_code)}
                                className="h-6 px-2 text-[11px] text-blue-600 border-blue-200 hover:bg-blue-50 flex items-center gap-1 font-medium"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>แก้ไข</span>
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                title="ดูข้อมูล / พิมพ์เอกสาร (รับของแล้วหรือยกเลิก)"
                                onClick={() => loadOrderData(ord.order_no, true, ord.doc_code)}
                                className="h-6 px-2 text-[11px] text-slate-600 border-slate-200 hover:bg-slate-50 flex items-center gap-1 font-medium"
                              >
                                <Eye className="w-3 h-3" />
                                <span>ดูข้อมูล</span>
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

          {/* Footer — Pinned Action Bar & Pagination (shrink-0) */}
          <div className="border-t bg-muted/5 shrink-0">
            {/* Pagination Row */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">
                  ทั้งหมด: <strong className="text-foreground font-mono">{filteredOrders.length.toLocaleString()}</strong> รายการ (แสดงหน้าละ {pageSize} แถว)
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

            {/* Function Keys Row */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 overflow-x-auto whitespace-nowrap">
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[11px] text-muted-foreground hidden sm:inline shrink-0">
                  (ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล)
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  onClick={handleOpenNewPO}
                  className="h-7 text-[11px] px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-xs shrink-0"
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> เพิ่มใบสั่งซื้อ (F1)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs shrink-0 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300"
                  onClick={() => router.push("/purchasing")}
                >
                  <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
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
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">

          {/* Form Title Bar (Clean & Compact Title Only — Actions in Footer Bar) */}
          <div className="bg-card border-b border-border px-4 py-1.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isReadOnly
                  ? `ดูรายละเอียดใบสั่งซื้อ #${formatDocNo(orderNo)}`
                  : isEditMode && orderNo && orderNo !== "undefined"
                    ? `แก้ไขข้อมูลใบสั่งซื้อ #${formatDocNo(orderNo)}`
                    : "บันทึกข้อมูลใบสั่งซื้อใหม่"}
              </span>
              {isReadOnly && (
                <Badge variant="outline" className="text-[11px] font-bold text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border-red-300">
                  รับของแล้ว / แก้ไขไม่ได้
                </Badge>
              )}
            </div>
          </div>

          {/* Section 1: ข้อมูลหัวเอกสารและเงื่อนไขการสั่งซื้อ (Inline Horizontal Standard matching ARM110C) */}
          <div className="px-3 sm:px-4 pt-2 pb-1 shrink-0">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs px-3 py-2 space-y-1.5 text-xs">
              <div className="flex items-center justify-between pb-1.5 border-b border-slate-200 dark:border-slate-800">
                <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-blue-600" />
                  <span>1. ข้อมูลหัวเอกสารและเงื่อนไขการสั่งซื้อ</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-[11px] font-mono text-blue-600 border-blue-300 bg-blue-50/50">
                    {poType === "Y" ? "501 — ใบสั่งซื้อรถยนต์" : "502 — ใบสั่งซื้อทั่วไป"}
                  </Badge>
                  <Badge variant="outline" className="text-[11px] font-mono text-slate-600 border-slate-300">
                    งวดบัญชี {txnMonth || "-"}
                  </Badge>
                </div>
              </div>

              {/* Row 1: ประเภท | บริษัท | สาขา | แผนก | เลขที่ | วันที่ */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ประเภท</label>
                  <select
                    value={poType}
                    disabled={isReadOnly || isEditMode}
                    onChange={async (e) => {
                      const newType = e.target.value as "N" | "Y"
                      setPoType(newType)
                      setVatType(newType === "Y" ? "I" : "E")
                      setWarehouse(newType === "Y" ? "GD1" : "W00")
                      if (!isEditMode) {
                        const newDoc = newType === "Y" ? "501" : "502"
                        try {
                          const monthParam = encodeURIComponent(txnMonth || getCurrentTxnMonth())
                          const res = await fetch(`${API_BASE}/api/purchasing/apm110/next-po-number?doc_code=${newDoc}&company_code=${companyCode}&branch_code=${branchCode}&trans_month=${monthParam}`)
                          if (res.ok) {
                            const data = await res.json()
                            const nextNum = data.next_po_number ?? data.po_number
                            setOrderNo(formatDocNo(nextNum ? String(nextNum) : ""))
                          }
                        } catch { }
                      }
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:ring-1 focus:ring-blue-500",
                      (isReadOnly || isEditMode) && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  >
                    <option value="Y">501 — รถยนต์</option>
                    <option value="N">502 — ทั่วไป</option>
                  </select>
                </div>

                <div className="md:col-span-3 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">บริษัท</label>
                  <select
                    value={companyCode}
                    disabled={isReadOnly || isEditMode}
                    onChange={(e) => setCompanyCode(e.target.value)}
                    className={cn(
                      "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100",
                      (isReadOnly || isEditMode) && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  >
                    {companies.map(c => (
                      <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สาขา</label>
                  <select
                    value={branchCode}
                    disabled={isReadOnly || isEditMode}
                    onChange={(e) => setBranchCode(e.target.value)}
                    className={cn(
                      "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100",
                      (isReadOnly || isEditMode) && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  >
                    {formBranches.map((b) => {
                      const code = b.code || b.branch_code
                      return (
                        <option key={code} value={code}>
                          {code} — {b.name}
                        </option>
                      )
                    })}
                  </select>
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">แผนก</label>
                  <select
                    value={deptCode}
                    disabled={isReadOnly || isEditMode}
                    onChange={(e) => setDeptCode(e.target.value)}
                    className={cn(
                      "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100",
                      (isReadOnly || isEditMode) && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  >
                    {departments.map(d => (
                      <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-1 flex items-center gap-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">เลขที่</label>
                  <Input
                    value={orderNo && orderNo !== "undefined" ? formatDocNo(orderNo) : "(อัตโนมัติ)"}
                    disabled
                    className="text-xs h-7 flex-1 min-w-0 px-1.5 font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 border-slate-300 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">วันที่</label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker
                      value={poDate}
                      disabled={isReadOnly}
                      onChange={(v) => {
                        setPoDate(v)
                        if (creditTerm) setDeliveryDueDate(calculateDueDate(v, creditTerm))
                        const parts = parseAS400Date(v)
                        if (parts) {
                          const mm = String(parts.month).padStart(2, "0")
                          const yy = String(parts.year).slice(-2)
                          setTxnMonth(`${mm}/${yy}`)
                        }
                      }}
                      className="text-xs"
                      inputClassName={cn(
                        "text-slate-900 dark:text-slate-100",
                        isReadOnly && "bg-slate-50 dark:bg-slate-800/80 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      )}
                    />
                  </div>
                </div>
              </div>

              {/* Row 2: ผู้จำหน่าย/เจ้าหนี้ | บุคคลติดต่อ | เครดิต (วัน) | กำหนดส่ง | ภาษี */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
                <div className="md:col-span-5 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    ผู้จำหน่าย/เจ้าหนี้ <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    value={vendorCode}
                    disabled={isReadOnly}
                    onChange={(e) => {
                      setVendorCode(e.target.value)
                      if (formError && (formError.includes("ผู้จำหน่าย") || formError.includes("เจ้าหนี้"))) {
                        setFormError(null)
                      }
                    }}
                    onBlur={() => {
                      if (vendorCode && vendorCode.trim()) {
                        handleSelectVendor(vendorCode)
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        if (vendorCode && vendorCode.trim()) {
                          handleSelectVendor(vendorCode)
                        }
                      }
                    }}
                    maxLength={10}
                    className={cn(
                      "text-xs h-7 w-20 shrink-0 font-mono font-bold bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100",
                      formError && (formError.includes("ผู้จำหน่าย") || formError.includes("เจ้าหนี้")) &&
                      "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300",
                      isReadOnly && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  />
                  <Input
                    value={loadingVendor ? "กำลังดึงข้อมูล..." : vendorName}
                    disabled
                    className="text-xs h-7 flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={handleOpenVendorModal}
                      className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
                    >
                      <Search className="w-3 h-3" />
                      <span>ค้นหา</span>
                    </button>
                  )}
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ผู้ติดต่อ</label>
                  <Input
                    value={contactPerson}
                    disabled={isReadOnly}
                    onChange={(e) => setContactPerson(e.target.value)}
                    className={cn(
                      "text-xs h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100",
                      isReadOnly && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  />
                </div>

                <div className="md:col-span-1 flex items-center gap-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">เครดิต</label>
                  <Input
                    type="number"
                    value={creditTerm}
                    disabled={isReadOnly}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 0
                      setCreditTerm(val)
                      setDeliveryDueDate(calculateDueDate(poDate, val))
                    }}
                    onFocus={(e) => e.target.select()}
                    className={cn(
                      "text-xs h-7 flex-1 min-w-0 px-1.5 font-mono text-right bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100",
                      isReadOnly && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  />
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">กำหนดส่ง</label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker
                      value={deliveryDueDate}
                      disabled={isReadOnly}
                      onChange={setDeliveryDueDate}
                      className="text-xs"
                      inputClassName={cn(
                        "text-slate-900 dark:text-slate-100",
                        isReadOnly && "bg-slate-50 dark:bg-slate-800/80 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      )}
                    />
                  </div>
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ภาษี</label>
                  <select
                    value={vatType}
                    disabled={isReadOnly}
                    onChange={(e) => setVatType(e.target.value as "I" | "E" | "N")}
                    className={cn(
                      "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs font-medium text-slate-900 dark:text-slate-100",
                      isReadOnly && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  >
                    <option value="I">รวม VAT 7%</option>
                    <option value="E">แยก VAT 7%</option>
                    <option value="N">ไม่คิด VAT</option>
                  </select>
                </div>
              </div>

              {/* Row 3: คลังสินค้า | ส่งไปยังสาขา | งวด | อ้างอิงใบขอซื้อ | หมายเหตุ */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
                <div className="md:col-span-3 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">คลังสินค้า</label>
                  <select
                    value={warehouse}
                    disabled={isReadOnly}
                    onChange={(e) => setWarehouse(e.target.value)}
                    className={cn(
                      "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100",
                      isReadOnly && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  >
                    {warehouses.map(w => (
                      <option key={w.code} value={w.code}>{w.code} — {w.name}</option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ส่งไปสาขา</label>
                  <select
                    value={shipToBranch}
                    disabled={isReadOnly}
                    onChange={(e) => setShipToBranch(e.target.value)}
                    className={cn(
                      "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100",
                      isReadOnly && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  >
                    {formBranches.map((b) => {
                      const code = b.code || b.branch_code
                      return (
                        <option key={code} value={code}>
                          {code} — {b.name}
                        </option>
                      )
                    })}
                  </select>
                </div>

                <div className="md:col-span-1 flex items-center gap-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">งวด</label>
                  <Input
                    value={txnMonth}
                    disabled={isReadOnly}
                    onChange={(e) => setTxnMonth(e.target.value)}
                    maxLength={5}
                    className={cn(
                      "text-xs h-7 flex-1 min-w-0 px-1.5 font-mono text-center bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100",
                      isReadOnly && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                    onFocus={(e) => e.target.select()}
                  />
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ใบขอซื้อ</label>
                  <Input
                    value={reqNo}
                    disabled={isReadOnly}
                    onChange={(e) => setReqNo(e.target.value)}
                    className={cn(
                      "text-xs h-7 flex-1 min-w-0 font-mono bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100",
                      isReadOnly && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  />
                </div>

                <div className="md:col-span-4 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">หมายเหตุ</label>
                  <Input
                    value={noteDesc}
                    disabled={isReadOnly}
                    onChange={(e) => setNoteDesc(e.target.value)}
                    className={cn(
                      "text-xs h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100",
                      isReadOnly && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  />
                </div>
              </div>

              {formError && (
                <div className="mt-1 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
            </div>
          </div>

          {/* Section 2: รายการสินค้าในใบสั่งซื้อ */}
          <div className="flex-1 min-h-0 flex flex-col px-3 sm:px-4 pb-2">
            <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs overflow-hidden">
              {/* Action & Search Bar above Table (shrink-0) */}
              <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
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
                  {!isReadOnly && (
                    <Button
                      size="sm"
                      type="button"
                      onClick={() => handleOpenProductModal()}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 px-3 flex items-center gap-1 font-medium"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ เพิ่มรายการสินค้า</span>
                    </Button>
                  )}
                </div>
              </div>

              {/* Line Items Table Container (flex-1 min-h-0 overflow-auto - ONLY table scrolls) */}
              <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner">
                <Table className="w-full">
                  <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-xs">
                    <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                      <TableHead rowSpan={2} className="w-8 h-auto text-center align-middle px-0.5 py-1 text-[11px] bg-slate-100 dark:bg-slate-800">ลำดับ</TableHead>
                      <TableHead rowSpan={2} className="w-20 h-auto text-center align-middle px-1 py-1 text-[11px] bg-slate-100 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700">รหัสสินค้า</TableHead>
                      <TableHead rowSpan={2} className="w-28 h-auto text-left align-middle px-1.5 py-1 text-[11px] bg-slate-100 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700">ชื่อสินค้า</TableHead>
                      <TableHead rowSpan={2} className="w-16 h-auto text-center align-middle px-0.5 py-1 text-[11px] bg-slate-100 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700">รหัสสี</TableHead>
                      <TableHead rowSpan={2} className="w-44 h-auto text-center align-middle px-1 py-1 text-[11px] bg-slate-100 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700">คัสซี / เลขตัวถัง</TableHead>
                      <TableHead rowSpan={2} className="w-24 h-auto text-center align-middle px-1 py-1 text-[11px] bg-slate-100 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700">เลขเครื่อง</TableHead>
                      <TableHead colSpan={2} className="h-auto text-center px-0.5 py-0.5 text-[11px] bg-slate-100 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700">ปริมาณ</TableHead>
                      <TableHead colSpan={2} className="h-auto text-center px-0.5 py-0.5 text-[11px] bg-slate-100 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700">ราคา/หน่วย</TableHead>
                      <TableHead rowSpan={2} className="w-24 h-auto text-right align-middle px-1.5 py-1 text-[11px] bg-slate-100 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700">จำนวนเงิน</TableHead>
                      <TableHead rowSpan={2} className="w-28 h-auto text-left align-middle px-1.5 py-1 text-[11px] bg-slate-100 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700">คำอธิบายรายการ</TableHead>
                      <TableHead rowSpan={2} className="w-20 h-auto text-center align-middle px-1 py-1 text-[11px] bg-slate-100 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700">สถานะ</TableHead>
                      {!isReadOnly && (
                        <TableHead rowSpan={2} className="w-8 h-auto text-center align-middle px-0.5 py-1 text-[11px] bg-slate-100 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700">ลบ</TableHead>
                      )}
                    </TableRow>
                    <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold bg-slate-100 dark:bg-slate-800">
                      <TableHead className="w-14 h-auto text-center px-0.5 py-0.5 text-[11px] bg-slate-100 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700">#1</TableHead>
                      <TableHead className="w-12 h-auto text-center px-0.5 py-0.5 text-[11px] bg-slate-100 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700">#2</TableHead>
                      <TableHead className="w-24 h-auto text-center px-1 py-0.5 text-[11px] bg-slate-100 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700">#1</TableHead>
                      <TableHead className="w-14 h-auto text-center px-0.5 py-0.5 text-[11px] bg-slate-100 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700">#2</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {displayedLineItems.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={isReadOnly ? 13 : 14} className="text-center py-10 text-slate-500">
                          <div className="flex flex-col items-center justify-center gap-2">
                            <span>ยังไม่มีรายการสินค้า</span>
                            {!isReadOnly && (
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => handleOpenProductModal()}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 px-3"
                              >
                                + กดเพื่อเลือกสินค้า
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : (
                      displayedLineItems.map((item, index) => {
                        const originalIndex = lineItems.findIndex(it => it.seq_no === item.seq_no)
                        const targetIndex = originalIndex >= 0 ? originalIndex : index
                        const isRowLocked = isReadOnly || Boolean(item.is_locked)

                        return (
                          <TableRow
                            key={index}
                            className={cn(
                              "divide-x divide-slate-100 dark:divide-slate-800/60 hover:bg-slate-50/50",
                              isRowLocked && "bg-red-50/30 dark:bg-red-950/10"
                            )}
                            title={isRowLocked ? "รายการนี้มีการรับของแล้ว (QO1 ≠ QR1 หรือ QO2 ≠ QR2) หรือยกเลิก ไม่สามารถแก้ไขได้" : undefined}
                          >
                            {/* 1. ลำดับ (SEQNO#) */}
                            <TableCell
                              className={cn(
                                "text-center font-mono px-0.5 py-1 text-[11px]",
                                isRowLocked
                                  ? "text-red-700 dark:text-red-400 font-bold"
                                  : "font-medium text-slate-600 dark:text-slate-400"
                              )}
                            >
                              {item.seq_no}
                            </TableCell>

                            {/* 2. รหัสสินค้า (PRDCD#) */}
                            <TableCell className="text-center px-1 py-1">
                              <div className="relative flex items-center">
                                <Input
                                  value={item.item_code}
                                  disabled={isRowLocked}
                                  onChange={(e) => handleUpdateItemField(targetIndex, "item_code", e.target.value)}
                                  onBlur={(e) => handleLookupProductCode(targetIndex, e.target.value)}
                                  onKeyDown={(e) => {
                                    if (isRowLocked) return
                                    if (e.key === "Enter") {
                                      e.preventDefault()
                                      handleLookupProductCode(targetIndex, (e.target as HTMLInputElement).value)
                                    } else if (e.key === "F4") {
                                      e.preventDefault()
                                      handleOpenProductModal(targetIndex)
                                    }
                                  }}
                                  className={cn(
                                    "h-7 text-xs font-mono font-bold text-center px-1 pr-6 w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100",
                                    isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed pr-1 text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                  )}
                                />
                                {!isRowLocked && (
                                  <button
                                    type="button"
                                    tabIndex={-1}
                                    onClick={() => handleOpenProductModal(targetIndex)}
                                    title="ค้นหารหัสสินค้า (F4)"
                                    className="absolute right-1 text-slate-400 hover:text-blue-600 p-0.5"
                                  >
                                    <Search className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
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
                              <div className="relative flex items-center">
                                <Input
                                  value={item.color_code || ""}
                                  maxLength={4}
                                  disabled={isRowLocked}
                                  onChange={(e) => handleUpdateItemField(targetIndex, "color_code", e.target.value.toUpperCase())}
                                  onKeyDown={(e) => {
                                    if (isRowLocked) return
                                    if (e.key === "F4") {
                                      e.preventDefault()
                                      setActiveLineIndex(targetIndex)
                                      setColorModalOpen(true)
                                    }
                                  }}
                                  className={cn(
                                    "h-7 text-xs font-mono text-center px-1 pr-5 w-full bg-white dark:bg-slate-800",
                                    isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed pr-1 text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                  )}
                                />
                                {!isRowLocked && (
                                  <button
                                    type="button"
                                    tabIndex={-1}
                                    onClick={() => {
                                      setActiveLineIndex(targetIndex)
                                      setColorModalOpen(true)
                                    }}
                                    title="ค้นหารหัสสี (F4)"
                                    className="absolute right-0.5 text-slate-400 hover:text-blue-600 p-0.5"
                                  >
                                    <Search className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </TableCell>

                            {/* 5. คัสซี / เลขตัวถัง (ข้อมูลคงเดิม: item.engine_no ซึ่งเก็บ MP1... จาก AS/400 SEROM3) */}
                            <TableCell className="text-center px-1 py-1">
                              <div className="relative flex items-center">
                                <Input
                                  value={item.engine_no || ""}
                                  maxLength={20}
                                  disabled={isRowLocked}
                                  onChange={(e) => handleUpdateItemField(targetIndex, "engine_no", e.target.value.toUpperCase())}
                                  onBlur={async (e) => {
                                    if (isRowLocked) return
                                    const match = await lookupExactChassis(e.target.value)
                                    if (match) {
                                      handleUpdateItemField(targetIndex, "engine_no", match.chassis_no)
                                      if (match.engine_no) {
                                        handleUpdateItemField(targetIndex, "chassis_no", match.engine_no)
                                      }
                                      if (match.color_code && !(item.color_code || "").trim()) {
                                        handleUpdateItemField(targetIndex, "color_code", match.color_code)
                                      }
                                    }
                                  }}
                                  onKeyDown={async (e) => {
                                    if (isRowLocked) return
                                    if (e.key === "F4") {
                                      e.preventDefault()
                                      setActiveLineIndex(targetIndex)
                                      setChassisModalSearch(item.engine_no || "")
                                      setChassisModalOpen(true)
                                    } else if (e.key === "Enter") {
                                      e.preventDefault()
                                      const match = await lookupExactChassis((e.target as HTMLInputElement).value)
                                      if (match) {
                                        handleUpdateItemField(targetIndex, "engine_no", match.chassis_no)
                                        if (match.engine_no) {
                                          handleUpdateItemField(targetIndex, "chassis_no", match.engine_no)
                                        }
                                        if (match.color_code && !(item.color_code || "").trim()) {
                                          handleUpdateItemField(targetIndex, "color_code", match.color_code)
                                        }
                                      }
                                    }
                                  }}
                                  className={cn(
                                    "h-7 text-xs font-mono text-center px-1 pr-6 w-full bg-white dark:bg-slate-800",
                                    isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed pr-1 text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                  )}
                                />
                                {!isRowLocked && (
                                  <button
                                    type="button"
                                    tabIndex={-1}
                                    onClick={() => {
                                      setActiveLineIndex(targetIndex)
                                      setChassisModalSearch(item.engine_no || "")
                                      setChassisModalOpen(true)
                                    }}
                                    title="ค้นหาคัสซี / เลขตัวถัง (F4)"
                                    className="absolute right-1 text-slate-400 hover:text-blue-600 p-0.5"
                                  >
                                    <Search className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </TableCell>

                            {/* 6. เลขเครื่อง (ข้อมูลคงเดิม: item.chassis_no ซึ่งเก็บ FKK... จาก AS/400 STYOM3) */}
                            <TableCell className="text-center px-1 py-1">
                              <Input
                                value={item.chassis_no || ""}
                                maxLength={20}
                                disabled={isRowLocked}
                                onChange={(e) => handleUpdateItemField(targetIndex, "chassis_no", e.target.value)}
                                className={cn(
                                  "h-7 text-xs font-mono text-center px-1 w-full bg-white dark:bg-slate-800",
                                  isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                )}
                              />
                            </TableCell>

                            {/* 7. จำนวนสั่งซื้อ (#1 - QTY1#) */}
                            <TableCell className="text-right px-0.5 py-1">
                              <AS400AmountInput
                                decimals={0}
                                value={item.qty1}
                                disabled={isRowLocked}
                                onChange={(val) => handleUpdateItemField(targetIndex, "qty1", Math.max(0, Math.round(val)))}
                                className={cn(
                                  "h-7 text-xs text-right font-mono font-bold px-1 w-full bg-white dark:bg-slate-800",
                                  isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                )}
                              />
                            </TableCell>

                            {/* 8. จำนวนสั่งซื้อ (#2 - QTY2#) */}
                            <TableCell className="text-right px-0.5 py-1">
                              <AS400AmountInput
                                decimals={0}
                                value={item.qty2 || 0}
                                disabled={isRowLocked || effectiveCvt(item.conv_qty) <= 1}
                                onChange={(val) => handleUpdateItemField(targetIndex, "qty2", Math.max(0, Math.round(val)))}
                                onBlur={() => handleNormalizeItemQty(targetIndex)}
                                className={cn(
                                  "h-7 text-xs text-right font-mono px-1 w-full bg-white dark:bg-slate-800",
                                  (isRowLocked || effectiveCvt(item.conv_qty) <= 1) && "bg-slate-100 dark:bg-slate-800 cursor-not-allowed text-slate-400"
                                )}
                              />
                            </TableCell>

                            {/* 9. ราคาต่อหน่วย (#1 - UNTC1#) - Edit Code มี comma และทศนิยม 2 ตำแหน่ง */}
                            <TableCell className="text-right px-1 py-1">
                              <AS400AmountInput
                                decimals={2}
                                value={item.unit_cost1}
                                disabled={isRowLocked}
                                onChange={(val) => handleUpdateItemField(targetIndex, "unit_cost1", val)}
                                className={cn(
                                  "h-7 text-xs text-right font-mono font-bold px-1.5 w-full bg-white dark:bg-slate-800",
                                  isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                )}
                              />
                            </TableCell>

                            {/* 10. ราคาต่อหน่วย (#2 - UNTC2#) - 3 ตำแหน่งตาม AS/400 */}
                            <TableCell className="text-right px-0.5 py-1">
                              <AS400AmountInput
                                decimals={3}
                                value={item.unit_cost2 || 0}
                                disabled={isRowLocked || effectiveCvt(item.conv_qty) <= 1}
                                onChange={(val) => handleUpdateItemField(targetIndex, "unit_cost2", val)}
                                className={cn(
                                  "h-7 text-xs text-right font-mono px-1 w-full bg-white dark:bg-slate-800",
                                  (isRowLocked || effectiveCvt(item.conv_qty) <= 1) && "bg-slate-100 dark:bg-slate-800 cursor-not-allowed text-slate-400"
                                )}
                              />
                            </TableCell>

                            {/* 11. จำนวนเงิน (AMT#) - สลับมาอยู่ก่อนคำอธิบายรายการ */}
                            <TableCell
                              className={cn(
                                "text-right font-mono font-bold px-1.5 py-1 whitespace-nowrap text-xs",
                                isRowLocked
                                  ? "text-red-700 dark:text-red-400 font-bold"
                                  : "text-slate-900 dark:text-slate-100"
                              )}
                            >
                              {formatCurrency(item.amount)}
                            </TableCell>

                            {/* 12. คำอธิบายรายการ (NTE#) - สลับไปต่อท้ายจำนวนเงิน */}
                            <TableCell className="text-left px-1 py-1 font-medium">
                              <Input
                                value={item.note || ""}
                                maxLength={25}
                                disabled={isRowLocked}
                                onChange={(e) => handleUpdateItemField(targetIndex, "note", e.target.value)}
                                className={cn(
                                  "h-7 text-xs px-1.5 w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100",
                                  isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                )}
                              />
                            </TableCell>

                            {/* 13. สถานะ (STSOM3) */}
                            <TableCell className="text-center px-1 py-1">
                              <select
                                value={item.status || "A"}
                                disabled={isRowLocked}
                                onChange={(e) => handleUpdateItemField(targetIndex, "status", e.target.value)}
                                className={cn(
                                  "h-7 text-xs font-semibold rounded border px-1.5 py-0 w-full focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer transition-colors",
                                  item.status === "I"
                                    ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800"
                                    : "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800",
                                  isRowLocked && "bg-red-50 border-red-300 text-red-700 dark:text-red-400 font-bold cursor-not-allowed [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                )}
                              >
                                <option value="A" className="text-emerald-700 bg-white dark:bg-slate-900 font-medium">ปกติ</option>
                                <option value="I" className="text-rose-700 bg-white dark:bg-slate-900 font-medium">ยกเลิก</option>
                              </select>
                            </TableCell>

                            {/* 14. ลบ */}
                            {!isReadOnly && (
                              <TableCell className="text-center px-0.5 py-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={isRowLocked}
                                  onClick={() => handleDeleteItem(targetIndex)}
                                  className={cn(
                                    "h-6 w-6 p-0 mx-auto text-red-600 hover:text-red-700 hover:bg-red-50 flex items-center justify-center",
                                    isRowLocked && "opacity-30 cursor-not-allowed pointer-events-none"
                                  )}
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

              {/* Order Totals Summary Card (shrink-0 - Fixed below Table) */}
              <div className="shrink-0 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 px-4 py-2">
                <div className="flex flex-col md:flex-row items-center justify-between gap-3">
                  {/* Thai Baht text on Left */}
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-600 dark:text-slate-400 text-xs">จำนวนเงินตัวอักษร:</span>
                    <span className="font-bold text-blue-700 dark:text-blue-300 text-xs sm:text-sm">
                      ( {thaiBahtText(grandTotal)} )
                    </span>
                  </div>

                  {/* 4 Summary Boxes on Right */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full md:w-auto text-xs">
                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                      <span className="text-[10px] text-slate-500">
                        {vatType === "I" ? "มูลค่าสินค้าก่อนภาษี" : "รวมยอดเงินก่อนลด"}
                      </span>
                      <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                        {formatCurrency(vatType === "I" ? netBeforeVat : subTotal)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                      <span className="text-[10px] text-slate-500">ส่วนลด</span>
                      <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                        {formatCurrency(totalDiscount)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                      <span className="text-[10px] text-slate-500">ภาษีมูลค่าเพิ่ม (7%)</span>
                      <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                        {formatCurrency(vatAmount)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-right">
                      <span className="text-[10px] font-bold text-blue-800 dark:text-blue-300">รวมเงินทั้งสิ้น</span>
                      <span className="font-mono font-black text-sm text-blue-700 dark:text-blue-300">
                        {formatCurrency(grandTotal)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

            </div>
          </div>

          {/* Section 5: แถบสถานะและปุ่มควบคุมด้านล่าง (Footer Bar - shrink-0 Fixed at bottom with F3 Exit) */}
          <div className="shrink-0 border-t bg-card px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs">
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
              {(isEditMode || isReadOnly) && orderNo && orderNo !== "undefined" && (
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
              {!isReadOnly && (
                <>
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
                </>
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
      {/* MODAL: ค้นหาตัวแทนจำหน่าย / เจ้าหนี้ (Vendor Search Modal F2)             */}
      {/* ========================================================================= */}
      <Dialog open={vendorModalOpen} onOpenChange={setVendorModalOpen}>
        <DialogContent className="max-w-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Building2 className="w-5 h-5 text-blue-600" />
              <span>ค้นหาผู้จำหน่าย / เจ้าหนี้</span>
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-3 text-xs my-2">
            <div className="relative w-full">
              <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                autoFocus
                value={vendorSearch}
                onChange={(e) => setVendorSearch(e.target.value)}
                className="pl-8 text-xs h-8 bg-white dark:bg-slate-800"
              />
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
                          setVendorCode(v.vendor_code)
                          setVendorName(v.vendor_name_th || "")
                          setVendorAddress1(v.address1 || "")
                          setVendorAddress2(v.address2 || "")
                          setVendorModalOpen(false)
                          handleSelectVendor(v.vendor_code)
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
                              setVendorCode(v.vendor_code)
                              setVendorName(v.vendor_name_th || "")
                              setVendorAddress1(v.address1 || "")
                              setVendorAddress2(v.address2 || "")
                              setVendorModalOpen(false)
                              handleSelectVendor(v.vendor_code)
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


      <ColorLookupModal
        open={colorModalOpen}
        onOpenChange={setColorModalOpen}
        colors={colors}
        onSelect={(c) => {
          if (activeLineIndex !== null) {
            handleUpdateItemField(activeLineIndex, "color_code", c.code)
          }
        }}
      />

      <ChassisLookupModal
        open={chassisModalOpen}
        onOpenChange={setChassisModalOpen}
        initialSearch={chassisModalSearch}
        onSelect={(v) => {
          if (activeLineIndex !== null) {
            handleUpdateItemField(activeLineIndex, "engine_no", v.chassis_no)
            if (v.engine_no) {
              handleUpdateItemField(activeLineIndex, "chassis_no", v.engine_no)
            }
            if (v.color_code && !(lineItems[activeLineIndex]?.color_code || "").trim()) {
              handleUpdateItemField(activeLineIndex, "color_code", v.color_code)
            }
          }
        }}
      />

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
            <div className="relative w-full">
              <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                autoFocus
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                className="pl-8 text-xs h-8 bg-white dark:bg-slate-800"
              />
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
      {/* MODAL: พิมพ์เอกสารใบสั่งซื้อ (Print PO Voucher Modal)                         */}
      {/* ========================================================================= */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent className="max-w-4xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 max-h-[92vh] flex flex-col p-0 overflow-hidden">
          {/* Header */}
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 shrink-0 bg-slate-50/80 dark:bg-slate-800/50">
            <div className="flex items-center gap-2.5">
              <Printer className="w-5 h-5 text-blue-600" />
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-base text-slate-900 dark:text-slate-100">
                    พิมพ์เอกสารใบสั่งซื้อ #{formatDocNo(printPOData?.order_no)}
                  </span>
                  <Badge variant="outline" className="text-[11px] font-mono text-blue-600 border-blue-300 bg-blue-50/50">
                    {printPOData?.po_type_desc || "501 — ใบสั่งซื้อ"}
                  </Badge>
                  <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${printPOData?.status === "I"
                    ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400"
                    : "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400"
                    }`}>
                    {printPOData?.status === "I" ? "ยกเลิก" : "ปกติ"}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  วันที่เอกสาร: {printPOData?.order_date} · ตัวอย่างแบบพิมพ์ทางการก่อนสั่งพิมพ์ / ดาวน์โหลด PDF
                </p>
              </div>
            </div>

            {/* Quick Print in Header */}
            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                onClick={() => {
                  printElement("printable-po-voucher", `ใบสั่งซื้อ_${formatDocNo(printPOData?.order_no)}`)
                }}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 px-3.5 flex items-center gap-1.5 shadow-sm"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>สั่งพิมพ์ (PDF)</span>
              </Button>
            </div>
          </div>

          {/* View Tab Selector */}
          <div className="px-5 pt-2 pb-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-1.5">
              <Button
                variant={viewDetailTab === "detail" ? "default" : "outline"}
                size="sm"
                onClick={() => setViewDetailTab("detail")}
                className={`h-7 text-xs px-3 ${viewDetailTab === "detail" ? "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900 font-medium" : "text-slate-600"}`}
              >
                <FileText className="w-3.5 h-3.5 mr-1" />
                รายละเอียดแบบฟอร์ม (Form View)
              </Button>
              <Button
                variant={viewDetailTab === "voucher" ? "default" : "outline"}
                size="sm"
                onClick={() => setViewDetailTab("voucher")}
                className={`h-7 text-xs px-3 ${viewDetailTab === "voucher" ? "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900 font-medium" : "text-slate-600"}`}
              >
                <Printer className="w-3.5 h-3.5 mr-1" />
                แบบพิมพ์เอกสาร (Print Voucher)
              </Button>
            </div>
            <span className="text-[11px] text-muted-foreground hidden sm:inline">
              {viewDetailTab === "detail" ? "โครงสร้างฟิลด์ครบ 100% ตามหน้าแก้ไข" : "รูปแบบกระดาษทางการสำหรับพิมพ์ส่งผู้ขาย"}
            </span>
          </div>

          {/* Dialog Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 text-xs space-y-4">
            {printPOData && (
              <>
                {/* TAB 1: รายละเอียดแบบฟอร์ม (Form View) */}
                {viewDetailTab === "detail" && (
                  <div className="flex flex-col gap-3.5">
                    {/* 1. ข้อมูลหัวเอกสารและเงื่อนไขการสั่งซื้อ */}
                    <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 bg-slate-50/50 dark:bg-slate-900/50 space-y-2">
                      <div className="flex items-center justify-between pb-1.5 border-b border-slate-200 dark:border-slate-800">
                        <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2 text-xs">
                          <Building2 className="w-4 h-4 text-blue-600" />
                          <span>1. ข้อมูลหัวเอกสารและเงื่อนไขการสั่งซื้อ (Header & Parameters)</span>
                        </div>
                        <Badge variant="outline" className="text-[11px] font-mono text-slate-600">
                          งวดบัญชี: {printPOData?.order_date?.split("/")?.slice(1)?.join("/") || "-"}
                        </Badge>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5 text-xs">
                        <div>
                          <span className="text-slate-500 block text-[11px]">เลขที่ใบสั่งซื้อ</span>
                          <span className="font-mono font-bold text-red-700 dark:text-red-400 text-sm">{formatDocNo(printPOData.order_no)}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[11px]">วันที่สั่งซื้อ</span>
                          <span className="font-mono font-medium">{printPOData.order_date}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[11px]">ประเภทเอกสาร</span>
                          <span className="font-medium">{printPOData.po_type_desc}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[11px]">บริษัท</span>
                          <span className="truncate block font-medium" title={printPOData.company_name}>{printPOData.company_name}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[11px]">สาขา</span>
                          <span className="truncate block font-medium" title={printPOData.branch_name}>{printPOData.branch_name}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[11px]">แผนก</span>
                          <span className="truncate block font-medium" title={printPOData.dept_name}>{printPOData.dept_name}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[11px]">คลังสินค้า</span>
                          <span className="font-mono">{printPOData.warehouse_code || "W00"}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[11px]">กำหนดส่งของ</span>
                          <span className="font-mono">{printPOData.delivery_date || "-"}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[11px]">เงื่อนไขชำระเงิน</span>
                          <span className="font-medium">{printPOData.credit_term || 0} วัน</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[11px]">ประเภทภาษี</span>
                          <span className="font-medium">{printPOData.vat_flag === "I" ? "ภาษีรวมใน (7%)" : printPOData.vat_flag === "N" ? "ยกเว้นภาษี" : "ภาษีแยกนอก (7%)"}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[11px]">สถานะเอกสาร</span>
                          <span className={`inline-block font-medium px-2 py-0.5 rounded-full border text-[10px] ${printPOData.status === "I"
                            ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400"
                            : "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400"
                            }`}>
                            {printPOData.status === "I" ? "ยกเลิก" : "ปกติ"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 2. ข้อมูลผู้จำหน่าย */}
                    <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 bg-slate-50/50 dark:bg-slate-900/50 space-y-2">
                      <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2 text-xs pb-1.5 border-b border-slate-200 dark:border-slate-800">
                        <Building2 className="w-4 h-4 text-indigo-600" />
                        <span>2. ข้อมูลผู้จำหน่าย (Vendor Information)</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
                        <div>
                          <span className="text-slate-500 block text-[11px]">รหัสผู้ขาย</span>
                          <span className="font-mono font-bold text-blue-700 dark:text-blue-400">{printPOData.vendor_code || "-"}</span>
                        </div>
                        <div className="sm:col-span-2">
                          <span className="text-slate-500 block text-[11px]">ชื่อผู้ขาย</span>
                          <span className="font-bold text-slate-800 dark:text-slate-100">{printPOData.vendor_name || "-"}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[11px]">สาขาภาษี/เลขผู้เสียภาษี</span>
                          <span>{printPOData.tax_branch || "สำนักงานใหญ่"}</span>
                        </div>
                        <div className="sm:col-span-4">
                          <span className="text-slate-500 block text-[11px]">ที่อยู่</span>
                          <span className="text-slate-700 dark:text-slate-300">{printPOData.address || "-"}</span>
                        </div>
                      </div>
                    </div>

                    {/* 3. รายการสินค้า 10 คอลัมน์ */}
                    <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 bg-white dark:bg-slate-900 space-y-2">
                      <div className="flex items-center justify-between pb-1.5 border-b border-slate-200 dark:border-slate-800">
                        <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2 text-xs">
                          <ShoppingCart className="w-4 h-4 text-emerald-600" />
                          <span>3. รายการสินค้าในใบสั่งซื้อ (Order Line Items — 10 คอลัมน์)</span>
                        </div>
                        <span className="text-xs text-slate-500">
                          จำนวน {(printPOData.items || []).length} รายการ
                        </span>
                      </div>
                      <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
                        <table className="w-full text-[11px] border-collapse min-w-[760px]">
                          <thead className="bg-slate-100 dark:bg-slate-800 font-bold border-b border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200">
                            <tr className="border-b border-slate-200 dark:border-slate-700">
                              <th rowSpan={2} className="py-1.5 px-2 text-center w-24 border-r border-slate-200 dark:border-slate-700">รหัสสินค้า</th>
                              <th rowSpan={2} className="py-1.5 px-2 text-left border-r border-slate-200 dark:border-slate-700">ชื่อสินค้า</th>
                              <th rowSpan={2} className="py-1.5 px-1 text-center w-14 border-r border-slate-200 dark:border-slate-700">รหัสสี</th>
                              <th rowSpan={2} className="py-1.5 px-2 text-center w-32 border-r border-slate-200 dark:border-slate-700">คัสซี / เลขตัวถัง</th>
                              <th rowSpan={2} className="py-1.5 px-2 text-center w-28 border-r border-slate-200 dark:border-slate-700">เลขเครื่อง</th>
                              <th colSpan={2} className="py-1 px-1.5 text-center border-r border-slate-200 dark:border-slate-700">ปริมาณ</th>
                              <th colSpan={2} className="py-1 px-2 text-center border-r border-slate-200 dark:border-slate-700">ราคา/หน่วย</th>
                              <th rowSpan={2} className="py-1.5 px-2 text-right w-28">จำนวนเงิน</th>
                            </tr>
                            <tr>
                              <th className="py-1 px-1.5 text-center w-16 border-r border-slate-200 dark:border-slate-700">#1</th>
                              <th className="py-1 px-1.5 text-center w-16 border-r border-slate-200 dark:border-slate-700">#2</th>
                              <th className="py-1 px-2 text-center w-24 border-r border-slate-200 dark:border-slate-700">#1</th>
                              <th className="py-1 px-2 text-center w-20 border-r border-slate-200 dark:border-slate-700">#2</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                            {(printPOData.items || []).length === 0 ? (
                              <tr>
                                <td colSpan={10} className="py-4 text-center text-slate-400">
                                  - ไม่มีรายการสินค้า -
                                </td>
                              </tr>
                            ) : (
                              printPOData.items.map((it: any, idx: number) => {
                                const displayChassis = it.engine_no || it.frame_no || "-"
                                const displayEngine = it.chassis_no || "-"
                                return (
                                  <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                    <td className="py-1.5 px-2 text-center font-mono font-bold text-red-700 dark:text-red-400 border-r border-slate-200 dark:border-slate-800">{it.item_code}</td>
                                    <td className="py-1.5 px-2 font-bold text-slate-800 dark:text-slate-200 border-r border-slate-200 dark:border-slate-800">{it.item_name}</td>
                                    <td className="py-1.5 px-1 text-center font-mono border-r border-slate-200 dark:border-slate-800">{it.color_code || "-"}</td>
                                    <td className="py-1.5 px-2 text-center font-mono border-r border-slate-200 dark:border-slate-800">{displayChassis}</td>
                                    <td className="py-1.5 px-2 text-center font-mono border-r border-slate-200 dark:border-slate-800">{displayEngine}</td>
                                    <td className="py-1.5 px-1.5 text-right font-mono font-bold border-r border-slate-200 dark:border-slate-800">{formatDecimal(it.qty1 ?? 0, 0)}</td>
                                    <td className="py-1.5 px-1.5 text-right font-mono border-r border-slate-200 dark:border-slate-800">{formatDecimal(it.qty2 ?? 0, 0)}</td>
                                    <td className="py-1.5 px-2 text-right font-mono font-bold border-r border-slate-200 dark:border-slate-800">{formatCurrency(it.unit_cost1 ?? 0)}</td>
                                    <td className="py-1.5 px-2 text-right font-mono border-r border-slate-200 dark:border-slate-800">{formatDecimal(it.unit_cost2 ?? 0, 3)}</td>
                                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 dark:text-slate-100">{formatCurrency(it.amount ?? 0)}</td>
                                  </tr>
                                )
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* 4. หมายเหตุ และ สรุปยอดเงิน */}
                    <div className="pt-1 flex flex-col sm:flex-row gap-4 justify-between items-start">
                      <div className="flex-1 w-full border border-slate-200 dark:border-slate-800 rounded p-3 bg-slate-50/50 dark:bg-slate-900/50 text-xs flex flex-col gap-1 min-h-[90px]">
                        <div className="font-bold text-slate-800 dark:text-slate-200 border-b border-slate-200 dark:border-slate-800 pb-1">
                          หมายเหตุ (Note Description):
                        </div>
                        {printPOData.note_desc ? (
                          <div className="font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                            {printPOData.note_desc}
                          </div>
                        ) : (
                          <div className="text-slate-400 italic py-1">
                            - ไม่มีข้อความหมายเหตุ -
                          </div>
                        )}
                      </div>

                      <div className="w-full sm:w-80 text-right flex flex-col gap-1 text-xs border border-slate-200 dark:border-slate-800 rounded p-3 bg-slate-50/50 dark:bg-slate-900/50">
                        <div className="flex justify-between items-center text-slate-700 dark:text-slate-300">
                          <span>รวมยอดเงินก่อนลด:</span>
                          <span className="font-mono font-bold">{formatCurrency(printPOData.subtotal)} บาท</span>
                        </div>
                        {Number(printPOData.discount || 0) > 0 && (
                          <div className="flex justify-between items-center text-emerald-700 dark:text-emerald-400">
                            <span>ส่วนลด:</span>
                            <span className="font-mono font-bold">-{formatCurrency(printPOData.discount)} บาท</span>
                          </div>
                        )}
                        <div className="flex justify-between items-center text-slate-700 dark:text-slate-300">
                          <span>ภาษีมูลค่าเพิ่ม (7%):</span>
                          <span className="font-mono font-bold">{formatCurrency(printPOData.vat)} บาท</span>
                        </div>
                        <div className="flex justify-between items-center text-sm font-bold text-blue-700 dark:text-blue-400 border-t border-slate-200 dark:border-slate-800 pt-1 mt-0.5">
                          <span>รวมเงินทั้งสิ้น:</span>
                          <span className="font-mono font-black">{formatCurrency(printPOData.grand_total)} บาท</span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 italic pt-1 text-center bg-white/70 dark:bg-slate-800/70 py-0.5 rounded border border-slate-200 dark:border-slate-700 mt-1">
                          ( {printPOData.th_baht} )
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: แบบพิมพ์เอกสาร (Print Voucher) — Always in DOM for printing */}
                <div
                  id="printable-po-voucher"
                  className={
                    viewDetailTab === "voucher"
                      ? "border border-slate-300 dark:border-slate-700 p-5 rounded bg-white text-slate-900 font-sans text-xs flex flex-col gap-3"
                      : "hidden"
                  }
                >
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

                  {/* Items Table - 10 Columns */}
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

                  {/* Lower Section */}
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
              </>
            )}
          </div>

          {/* Footer */}
          <DialogFooter className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between sm:justify-between w-full bg-slate-50/80 dark:bg-slate-800/50">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPrintModalOpen(false)}
                className="text-xs h-8"
              >
                ปิดหน้าต่าง (Esc)
              </Button>
              {printPOData?.status !== "I" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setPrintModalOpen(false)
                    handleOpenEditPO(printPOData.order_no, printPOData.doc_code)
                  }}
                  className="text-xs h-8 text-blue-700 dark:text-blue-400 border-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                >
                  <Edit3 className="w-3.5 h-3.5 mr-1.5 text-blue-600" />
                  เข้าสู่โหมดแก้ไข (F5)
                </Button>
              )}
            </div>
            <Button
              size="sm"
              onClick={() => {
                printElement("printable-po-voucher", `ใบสั่งซื้อ_${formatDocNo(printPOData?.order_no)}`)
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 px-4 flex items-center gap-1.5 shadow-sm"
            >
              <Printer className="w-4 h-4" />
              <span>สั่งพิมพ์ใบสั่งซื้อ (PDF)</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  )
}
