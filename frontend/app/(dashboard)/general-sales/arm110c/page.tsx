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
  FileText,
  Plus,
  Trash2,
  Check,
  Edit3,
  Building2,
  ShoppingCart,
  Eye,
  XCircle,
  AlertCircle,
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
import { formatCurrency, formatDocNo, cn, thaiBahtText } from "@/lib/utils"
import { AS400DatePicker, parseAS400Date } from "@/components/ui/as400-date-picker"
import { printElement } from "@/lib/print-utils"

const PAGE_SIZE = 10

interface SalesOrder {
  status: string | null
  order_no: number
  order_date: number
  order_date_formatted: string
  etd_date?: number
  etd_date_formatted?: string
  company_code: string
  branch_code: string
  department_code: string | null
  customer_code: string
  customer_name: string
  product_code: string | null
  product_name: string | null
  total_order_qty: number
  total_balance_qty: number
  before_vat?: number
  vat_amount?: number
  total_amount: number
  is_approved: boolean
  is_cancelled: boolean
  is_delivered?: boolean
  can_edit?: boolean
  can_approve?: boolean
  can_cancel?: boolean
  so_status?: string
  so_status_label?: string
  item_count: number
  reference_note: string | null
  warehouse: string | null
  credit_days?: number
  payment_type?: string
}

interface OrderLineItem {
  id: string
  seq_no: number
  product_code: string
  product_name: string
  color_code: string
  warehouse: string
  order_qty: number
  qty2: number
  balance_qty: number
  unit_price: number
  unit_price_str: string
  price2: number
  price2_str: string
  discount_pct: number
  note: string
  status: string
  is_locked?: boolean
}

interface CustomerLookupItem {
  customer_code: string
  customer_code_formatted?: string
  customer_name: string
  address1?: string
  address2?: string
  address: string
  salesman_code?: string
  currency_code?: string
  route_code?: string
  delivery_method?: string
  credit_days: number
}

interface ProductLookupItem {
  product_code: string
  product_name: string
  unit: string
  unit_price: number
  warehouse: string
}

interface CodeOptionItem {
  code: string
  name: string
  val1?: number
  val2?: number
}

interface FrameLookupItem {
  frame_no: string
  model_code: string
  job_description: string
  customer_code: string
  customer_name: string
}

const DEFAULT_DEPARTMENTS: CodeOptionItem[] = [
  { code: "01", name: "รถยนต์" },
  { code: "02", name: "อะไหล่" },
  { code: "03", name: "บริการรถเล็ก" },
  { code: "04", name: "รถใหญ่" },
  { code: "05", name: "บริการรถใหญ่" },
  { code: "11", name: "ฝ่ายขาย" },
  { code: "12", name: "ฝ่ายการตลาด" },
  { code: "19", name: "ฝ่ายขายรถใหญ่" },
  { code: "61", name: "สนับสนุนงานขายรถใหญ่ SSA" },
  { code: "62", name: "สนับสนุนงานขายรถเล็ก SSB" },
  { code: "00", name: "ส่วนกลาง" },
]

const DEFAULT_ACCOUNT_TYPES: CodeOptionItem[] = [
  { code: "9900", name: "แผนกส่วนกลาง" },
  { code: "9901", name: "แผนกรถยนต์" },
  { code: "9902", name: "แผนกอะไหล่" },
  { code: "9903", name: "แผนกบริการ" },
  { code: "9905", name: "บริการรถใหญ่" },
  { code: "9911", name: "ส่วนกลาง-ฝ่ายขาย" },
  { code: "9912", name: "ส่วนกลาง-ฝ่ายการตลาด" },
  { code: "9919", name: "ฝ่ายขายรถใหญ่" },
  { code: "9961", name: "สนับสนุนงานขายรถใหญ่ SSA" },
  { code: "9962", name: "สนับสนุนงานขายรถเล็ก SSB" },
]

const DEFAULT_SALESMEN: CodeOptionItem[] = [
  { code: "1001", name: "ฝ่ายการตลาด" },
]

const DEFAULT_ROUTES: CodeOptionItem[] = [
  { code: "01", name: "ระยอง" },
  { code: "02", name: "ชลบุรี" },
  { code: "03", name: "กทม." },
]

const DEFAULT_WAREHOUSES: CodeOptionItem[] = [
  { code: "W00", name: "ระยอง" },
  { code: "W01", name: "ปลวกแดง" },
  { code: "W02", name: "อ.เมือง" },
  { code: "MKS", name: "ฝ่ายการตลาด" },
  { code: "SLS", name: "ฝ่ายขายรถยนต์" },
  { code: "PTS", name: "ฝ่ายอะไหล่" },
  { code: "SVC", name: "ฝ่ายศูนย์บริการ" },
  { code: "GD1", name: "บจก.ยานสยามขนส่ง" },
]

const DEFAULT_CURRENCIES: CodeOptionItem[] = [
  { code: "BHT", name: "บาท", val2: 1.0 },
]

function formatCustomerCodeWithHyphen(code: string | undefined | null): string {
  const c = (code || "").trim()
  if (c.length === 7 && !c.includes("-")) {
    return `${c[0]}-${c.slice(1)}`
  }
  return c
}

function normalizeCustomerCode(code: string | undefined | null): string {
  return (code || "").replace(/-/g, "").trim().toUpperCase()
}

function formatPriceInput(val: number | undefined | null): string {
  if (val === undefined || val === null || isNaN(Number(val))) return "0.00"
  return Number(val).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function getTodayAS400Date(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

function getFirstDayOfMonthAS400Date(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}

function calculateDueDate(dateStr: string, days: number): string {
  if (!dateStr) return ""
  const parts = parseAS400Date(dateStr)
  if (!parts) return dateStr
  const d = new Date(parts.year, parts.month - 1, parts.day)
  d.setDate(d.getDate() + (Number(days) || 0))
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

function makeEmptyLine(seq: number, defaultWhs = "W00"): OrderLineItem {
  return {
    id: `line-${seq}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    seq_no: seq,
    product_code: "",
    product_name: "",
    color_code: "",
    warehouse: defaultWhs,
    order_qty: 1,
    qty2: 0,
    balance_qty: 1,
    unit_price: 0,
    unit_price_str: "0.00",
    price2: 0,
    price2_str: "0.00",
    discount_pct: 0,
    note: "",
    status: "A",
    is_locked: false,
  }
}

export default function ARM110CPage() {
  const router = useRouter()

  // ── View Mode: Full-Width In-Page Switching ("list" <-> "form") ──
  const [viewMode, setViewMode] = useState<"list" | "form">("list")
  const [isEditMode, setIsEditMode] = useState(false)
  const [isReadOnly, setIsReadOnly] = useState(false)
  const [isOrderCancelled, setIsOrderCancelled] = useState(false)

  // ── Screen 1: List & 2-Row Filter State ──
  const [orders, setOrders] = useState<SalesOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [departmentFilter, setDepartmentFilter] = useState("ALL")
  const [filterDocCode, setFilterDocCode] = useState("101")
  const [dateFrom, setDateFrom] = useState(getFirstDayOfMonthAS400Date)
  const [dateTo, setDateTo] = useState(getTodayAS400Date)
  const [soStatusFilter, setSoStatusFilter] = useState("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  // Master Lookups from BIKCDE
  const [departments, setDepartments] = useState<CodeOptionItem[]>(DEFAULT_DEPARTMENTS)
  const [accountTypes, setAccountTypes] = useState<CodeOptionItem[]>(DEFAULT_ACCOUNT_TYPES)
  const [salesmen, setSalesmen] = useState<CodeOptionItem[]>(DEFAULT_SALESMEN)
  const [routes, setRoutes] = useState<CodeOptionItem[]>(DEFAULT_ROUTES)
  const [warehouses, setWarehouses] = useState<CodeOptionItem[]>(DEFAULT_WAREHOUSES)
  const [currencies, setCurrencies] = useState<CodeOptionItem[]>(DEFAULT_CURRENCIES)
  const [colors, setColors] = useState<CodeOptionItem[]>([])

  // Pagination & Subfile Traversal
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number>(0)

  // ── Screen 2: Full-Width Form Fields (AS/400 SCRN03, SCRN05, OT1SFL) ──
  const [editingOrderNo, setEditingOrderNo] = useState<number | null>(null)
  const [nextOrderNoPreview, setNextOrderNoPreview] = useState<string>("")
  const [submittingOrder, setSubmittingOrder] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [formCompanyCode, setFormCompanyCode] = useState("99")
  const [formBranchCode, setFormBranchCode] = useState("00")
  const [formDepartmentCode, setFormDepartmentCode] = useState("01")
  const [formDate, setFormDate] = useState(getTodayAS400Date)
  const [formEtdDate, setFormEtdDate] = useState(getTodayAS400Date)
  const [formCustomerCode, setFormCustomerCode] = useState("")
  const [formCustomerName, setFormCustomerName] = useState("")
  const [formCustomerAddress1, setFormCustomerAddress1] = useState("")
  const [formCustomerAddress2, setFormCustomerAddress2] = useState("")
  const [formPaymentType, setFormPaymentType] = useState("S") // S = เงินสด (Cash), C = เงินเชื่อ (Credit)
  const [formCreditDays, setFormCreditDays] = useState(30)
  const [formSalesmanCode, setFormSalesmanCode] = useState("1001")
  const [formFrameNo, setFormFrameNo] = useState("")
  const [formModelCode, setFormModelCode] = useState("")
  const [formJobDescription, setFormJobDescription] = useState("")
  const [formDeliveryMethod, setFormDeliveryMethod] = useState("L") // L = รถบรรทุก, S = เรือ, A = อากาศ
  const [formRouteCode, setFormRouteCode] = useState("01")
  const [formWarehouse, setFormWarehouse] = useState("W00")
  const [formVatFlag, setFormVatFlag] = useState<"Y" | "N">("Y")
  const [formVatType, setFormVatType] = useState<"I" | "E" | "N">("E")
  const [formCurrencyCode, setFormCurrencyCode] = useState("BHT")
  const [formExchangeRate, setFormExchangeRate] = useState<number>(1.0)
  const [formProductLostPct, setFormProductLostPct] = useState<number>(0.0)
  const [formRemark1, setFormRemark1] = useState("")
  const [formRemark2, setFormRemark2] = useState("")
  const [formRemark3, setFormRemark3] = useState("")
  const [formEntryUser, setFormEntryUser] = useState("Admin")
  const [formItems, setFormItems] = useState<OrderLineItem[]>([makeEmptyLine(1, "W00")])
  const [itemSearchText, setItemSearchText] = useState("")

  // ── Print Preview Modal (ARM110P) ──
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null)
  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [modalLoading, setModalLoading] = useState(false)

  // ── F2 / F4 Lookup Dialogs (SFLCNO, SFLPRD, SFLDET, SFLSER, SFLCTY, SFLWHS, SFLCOL) ──
  const [customerLookupOpen, setCustomerLookupOpen] = useState(false)
  const [customerLookupList, setCustomerLookupList] = useState<CustomerLookupItem[]>([])
  const [customerSearch, setCustomerSearch] = useState("")
  const [loadingCustomers, setLoadingCustomers] = useState(false)

  const [productLookupOpen, setProductLookupOpen] = useState(false)
  const [productLookupList, setProductLookupList] = useState<ProductLookupItem[]>([])
  const [productSearch, setProductSearch] = useState("")
  const [loadingProducts, setLoadingProducts] = useState(false)
  const [activeItemLineId, setActiveItemLineId] = useState<string | null>(null)

  const [frameLookupOpen, setFrameLookupOpen] = useState(false)
  const [frameLookupList, setFrameLookupList] = useState<FrameLookupItem[]>([])
  const [frameSearch, setFrameSearch] = useState("")
  const [loadingFrames, setLoadingFrames] = useState(false)

  // Generic Code Lookup Modal (Salesman DT, Route AC, Warehouse WH, Color IC, Currency CU)
  const [codeLookupType, setCodeLookupType] = useState<
    "SALESMAN" | "ROUTE" | "WAREHOUSE" | "COLOR" | "CURRENCY" | null
  >(null)
  const [codeLookupSearch, setCodeLookupSearch] = useState("")
  const [activeColorLineId, setActiveColorLineId] = useState<string | null>(null)

  // Load ARM110 master lookups from BIKCDE
  useEffect(() => {
    fetch("/api/v1/general-sales/lookups/arm110-options")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return
        if (data.departments?.length > 0) setDepartments(data.departments)
        if (data.account_types?.length > 0) setAccountTypes(data.account_types)
        if (data.salesmen?.length > 0) setSalesmen(data.salesmen)
        if (data.routes?.length > 0) setRoutes(data.routes)
        if (data.warehouses?.length > 0) setWarehouses(data.warehouses)
        if (data.currencies?.length > 0) setCurrencies(data.currencies)
        if (data.colors?.length > 0) setColors(data.colors)
      })
      .catch(() => {})
  }, [])

  // Derived Names for Display Fields (AS/400 SCRN05)
  const accountTypeDisplay = useMemo(() => {
    const key = `${formCompanyCode}${formDepartmentCode}`
    const hyphenKey = `${formCompanyCode}-${formDepartmentCode}`
    const foundAt = accountTypes.find((a) => a.code === key)
    if (foundAt) return `${hyphenKey} — ${foundAt.name}`
    const foundDep = departments.find((d) => d.code === formDepartmentCode)
    return foundDep ? `${hyphenKey} — แผนก${foundDep.name}` : hyphenKey
  }, [formCompanyCode, formDepartmentCode, accountTypes, departments])

  const salesmanNameDisplay = useMemo(() => {
    const code = formSalesmanCode.trim()
    if (!code) return ""
    const found = salesmen.find((s) => s.code.toUpperCase() === code.toUpperCase())
    return found ? found.name : ""
  }, [formSalesmanCode, salesmen])

  const routeNameDisplay = useMemo(() => {
    const code = formRouteCode.trim()
    if (!code) return ""
    const found = routes.find((r) => r.code.toUpperCase() === code.toUpperCase())
    return found ? found.name : ""
  }, [formRouteCode, routes])

  const warehouseNameDisplay = useMemo(() => {
    const code = formWarehouse.trim()
    if (!code) return ""
    const found = warehouses.find((w) => w.code.toUpperCase() === code.toUpperCase())
    return found ? found.name : ""
  }, [formWarehouse, warehouses])

  const currencyNameDisplay = useMemo(() => {
    const code = formCurrencyCode.trim()
    if (!code) return "บาท"
    const found = currencies.find((c) => c.code.toUpperCase() === code.toUpperCase())
    return found ? found.name : "บาท"
  }, [formCurrencyCode, currencies])

  // Fetch Sales Orders from API
  const fetchOrders = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/general-sales/orders", window.location.origin)
      url.searchParams.set("limit", "500")
      if (filterCompany !== "ALL") url.searchParams.set("company_code", filterCompany)
      if (filterBranch !== "ALL") url.searchParams.set("branch_code", filterBranch)
      if (departmentFilter !== "ALL") url.searchParams.set("department_code", departmentFilter)
      if (soStatusFilter !== "ALL") url.searchParams.set("so_status", soStatusFilter)
      if (searchQuery.trim()) url.searchParams.set("search", searchQuery.trim())
      if (dateFrom.trim()) url.searchParams.set("date_from", dateFrom.trim())
      if (dateTo.trim()) url.searchParams.set("date_to", dateTo.trim())

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch orders")
      const data = await res.json()
      setOrders(data.items || [])
    } catch (err) {
      console.error(err)
      setOrders([])
    } finally {
      setLoading(false)
    }
  }, [filterCompany, filterBranch, departmentFilter, soStatusFilter, searchQuery, dateFrom, dateTo])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  useEffect(() => {
    setPage(1)
    setSelectedRowIndex(0)
  }, [filterCompany, filterBranch, departmentFilter, soStatusFilter, searchQuery, dateFrom, dateTo])

  // Fetch Next Order No from BIKNB1 ('101')
  const fetchNextDocNo = useCallback(async (cmp: string, brn: string, dt: string) => {
    try {
      const url = `/api/v1/general-sales/next-doc-no?company_code=${encodeURIComponent(cmp)}&branch_code=${encodeURIComponent(brn)}&doc_code=101&doc_date=${encodeURIComponent(dt)}`
      const res = await fetch(url)
      if (res.ok) {
        const data = await res.json()
        setNextOrderNoPreview(String(data.next_doc_no || ""))
      }
    } catch {}
  }, [])

  // Pagination (Strictly 10 rows per page)
  const totalPages = Math.max(1, Math.ceil(orders.length / PAGE_SIZE))
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return orders.slice(start, start + PAGE_SIZE)
  }, [orders, page])

  useEffect(() => {
    if (paginatedOrders.length > 0 && selectedRowIndex >= paginatedOrders.length) {
      setSelectedRowIndex(0)
    }
  }, [paginatedOrders, selectedRowIndex])

  const selectedOrderRow = useMemo(() => {
    if (paginatedOrders.length === 0) return null
    return paginatedOrders[selectedRowIndex] || paginatedOrders[0]
  }, [paginatedOrders, selectedRowIndex])

  const totalNetAmount = useMemo(() => {
    return orders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0)
  }, [orders])

  // Open New Sales Order Form (F1)
  const handleOpenNewOrder = async () => {
    const today = getTodayAS400Date()
    setIsEditMode(false)
    setIsReadOnly(false)
    setIsOrderCancelled(false)
    setEditingOrderNo(null)
    setFormCompanyCode("99")
    setFormBranchCode("00")
    setFormDepartmentCode(departmentFilter !== "ALL" ? departmentFilter : "01")
    setFormDate(today)
    setFormEtdDate(today)
    setFormCustomerCode("")
    setFormCustomerName("")
    setFormCustomerAddress1("")
    setFormCustomerAddress2("")
    setFormPaymentType("S")
    setFormCreditDays(30)
    setFormSalesmanCode("1001")
    setFormFrameNo("")
    setFormModelCode("")
    setFormJobDescription("")
    setFormDeliveryMethod("L")
    setFormRouteCode("01")
    setFormWarehouse("W00")
    setFormVatFlag("Y")
    setFormVatType("E")
    setFormCurrencyCode("BHT")
    setFormExchangeRate(1.0)
    setFormProductLostPct(0.0)
    setFormRemark1("")
    setFormRemark2("")
    setFormRemark3("")
    setFormEntryUser("Admin")
    setFormItems([makeEmptyLine(1, "W00")])
    setItemSearchText("")
    await fetchNextDocNo("99", "00", today)
    setViewMode("form")
  }

  // Open Edit / Read-Only Form from Row (Double-click or Edit button)
  const handleOpenOrderForm = async (orderNo: number) => {
    try {
      const res = await fetch(`/api/v1/general-sales/orders/${orderNo}`)
      if (!res.ok) throw new Error("Failed to fetch order detail")
      const data = await res.json()
      const h = data.header || {}
      const canEditOrder = Boolean(data.can_edit)
      const cancelledFlag = Boolean(h.is_cancelled || h.STSOM1 === "I" || h.STSOM1 === "C")

      setIsEditMode(true)
      setIsReadOnly(!canEditOrder)
      setIsOrderCancelled(cancelledFlag)
      setEditingOrderNo(Number(h.ORDOM1 || orderNo))
      setNextOrderNoPreview(String(h.ORDOM1 || orderNo))
      setFormCompanyCode((h.CMPOM1 || "99").trim())
      setFormBranchCode((h.BRNOM1 || "00").trim())
      setFormDepartmentCode((h.DEPOM1 || "01").trim())
      setFormDate(h.order_date_formatted || getTodayAS400Date())
      setFormEtdDate(h.etd_date_formatted || h.order_date_formatted || getTodayAS400Date())
      setFormCustomerCode(formatCustomerCodeWithHyphen(h.CNOOM1))
      setFormCustomerName(h.customer_name || "")
      setFormCustomerAddress1((h.customer_address1 || "").trim())
      setFormCustomerAddress2((h.customer_address2 || "").trim())
      setFormPaymentType((h.PTYOM1 || "C").trim() || "C")
      setFormCreditDays(h.CRTOM1 !== undefined && h.CRTOM1 !== null ? Number(h.CRTOM1) : 30)
      setFormSalesmanCode((h.DTLOM1 || "1001").trim() || "1001")
      setFormFrameNo((h.SEROM1 || "").trim())
      setFormModelCode((h.STYOM1 || "").trim())
      setFormJobDescription((h.job_description || "").trim())
      setFormDeliveryMethod((h.SPROM1 || "L").trim() || "L")
      setFormRouteCode((h.STOOM1 || h.SHPOM1 || "01").trim() || "01")
      const hdrWhs = (h.WHSOM1 || "W00").trim() || "W00"
      setFormWarehouse(hdrWhs)
      const pshFlag = ((h.PSHOM1 || "Y").trim().toUpperCase() === "N" ? "N" : "Y") as "Y" | "N"
      setFormVatFlag(pshFlag)
      setFormVatType(pshFlag === "N" ? "N" : "E")
      setFormCurrencyCode((h.CYTOM1 || "BHT").trim() || "BHT")
      setFormExchangeRate(Number(h.CYROM1) || 1.0)
      setFormProductLostPct(Number(h.LSTOM1) || 0.0)
      setFormRemark1((h.RE1OM1 || "").trim())
      setFormRemark2((h.RE2OM1 || "").trim())
      setFormRemark3((h.RE3OM1 || "").trim())
      setFormEntryUser((h.USROM1 || "Admin").trim())

      if (data.items && data.items.length > 0) {
        setFormItems(
          data.items.map((it: any, idx: number) => {
            const oq = Number(it.order_qty) || 1
            const q2 = Number(it.qty2) || 0
            const bq = it.balance_qty !== undefined ? Number(it.balance_qty) : oq
            const up = Number(it.unit_price) || 0
            const up2 = Number(it.price2) || 0
            return {
              id: `line-${idx + 1}-${Date.now()}`,
              seq_no: Number(it.seq_no) || idx + 1,
              product_code: it.product_code || "",
              product_name: it.product_name || "",
              color_code: it.color_code || "",
              warehouse: it.warehouse || hdrWhs,
              order_qty: oq,
              qty2: q2,
              balance_qty: bq,
              unit_price: up,
              unit_price_str: formatPriceInput(up),
              price2: up2,
              price2_str: formatPriceInput(up2),
              discount_pct: Number(it.discount_pct) || 0,
              note: it.ref_note1 || "",
              status: it.status || "A",
              is_locked: !canEditOrder || bq < oq,
            }
          })
        )
      } else {
        setFormItems([makeEmptyLine(1, hdrWhs)])
      }
      setItemSearchText("")
      setSelectedOrder(data)
      setViewMode("form")
    } catch (e) {
      console.error(e)
      alert("ไม่สามารถดึงรายละเอียดใบคำสั่งซื้อได้")
    }
  }

  // Cancel Current Order from Form View (F21 or deleting the last item row)
  const handleCancelCurrentOrder = useCallback(async () => {
    if (!editingOrderNo || isReadOnly) return
    const confirmed = window.confirm(
      `ยืนยันการขอยกเลิกใบคำสั่งซื้อลูกค้าเลขที่ #${formatDocNo(editingOrderNo)} ใช่หรือไม่?\n(เมื่อยกเลิกแล้ว เอกสารจะเปลี่ยนสถานะเป็น "ยกเลิก" และยังคงเปิดดูข้อมูลได้)`
    )
    if (!confirmed) return

    setSubmittingOrder(true)
    try {
      const res = await fetch(`/api/v1/general-sales/orders/${editingOrderNo}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cancelled_by: "Admin",
          reason: "01",
        }),
      })
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || "ไม่สามารถยกเลิกใบคำสั่งซื้อได้")
      }
      await fetchOrders()
      await handleOpenOrderForm(editingOrderNo)
    } catch (err: any) {
      console.error(err)
      setFormError(`เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setSubmittingOrder(false)
    }
  }, [editingOrderNo, isReadOnly, fetchOrders])

  // Open Print Preview Modal (ARM110P)
  const handleOpenPrintPreview = async (orderNo: number) => {
    setModalLoading(true)
    setPrintModalOpen(true)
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

  // Customer Lookup (F2 / F4 — SFLCNO)
  const handleOpenCustomerLookup = async () => {
    if (isReadOnly) return
    setCustomerLookupOpen(true)
    setLoadingCustomers(true)
    try {
      const res = await fetch("/api/v1/general-sales/lookups/customers?limit=200")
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

  const handleSelectCustomer = (c: CustomerLookupItem) => {
    setFormCustomerCode(c.customer_code_formatted || formatCustomerCodeWithHyphen(c.customer_code))
    setFormCustomerName(c.customer_name)
    setFormCustomerAddress1(c.address1 || c.address || "")
    setFormCustomerAddress2(c.address2 || "")
    const crDays = c.credit_days !== undefined ? c.credit_days : 30
    setFormCreditDays(crDays)
    if (c.salesman_code) setFormSalesmanCode(c.salesman_code)
    if (c.delivery_method) setFormDeliveryMethod(c.delivery_method)
    if (c.route_code) setFormRouteCode(c.route_code.padStart(2, "0"))
    if (c.currency_code) setFormCurrencyCode(c.currency_code)
    setCustomerLookupOpen(false)
  }

  const handleCustomerCodeBlur = async () => {
    if (isReadOnly) return
    const rawCode = formCustomerCode.trim()
    const cleanCode = normalizeCustomerCode(rawCode)
    if (!cleanCode) {
      setFormCustomerName("")
      setFormCustomerAddress1("")
      setFormCustomerAddress2("")
      return
    }
    try {
      const res = await fetch(`/api/v1/general-sales/lookups/customers?search=${encodeURIComponent(cleanCode)}&limit=10`)
      if (res.ok) {
        const data: CustomerLookupItem[] = await res.json()
        if (data && data.length > 0) {
          const match =
            data.find(
              (item) =>
                normalizeCustomerCode(item.customer_code) === cleanCode ||
                (item.customer_code_formatted || "").toUpperCase() === rawCode.toUpperCase()
            ) || data[0]
          setFormCustomerCode(match.customer_code_formatted || formatCustomerCodeWithHyphen(match.customer_code))
          setFormCustomerName(match.customer_name)
          setFormCustomerAddress1(match.address1 || match.address || "")
          setFormCustomerAddress2(match.address2 || "")
          const crDays = match.credit_days !== undefined ? match.credit_days : 30
          setFormCreditDays(crDays)
          if (match.salesman_code) setFormSalesmanCode(match.salesman_code)
          if (match.delivery_method) setFormDeliveryMethod(match.delivery_method)
          if (match.route_code) setFormRouteCode(match.route_code.padStart(2, "0"))
          if (match.currency_code) setFormCurrencyCode(match.currency_code)
        }
      }
    } catch (e) {
      console.error(e)
    }
  }

  // Frame No. Lookup (F2 — SFLSER from BIKSTY)
  const handleOpenFrameLookup = async () => {
    if (isReadOnly) return
    setFrameLookupOpen(true)
    setLoadingFrames(true)
    try {
      const res = await fetch("/api/v1/general-sales/lookups/frames?limit=200")
      if (res.ok) {
        const data = await res.json()
        setFrameLookupList(data)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingFrames(false)
    }
  }

  const handleSelectFrame = (f: FrameLookupItem) => {
    setFormFrameNo(f.frame_no)
    if (f.model_code) setFormModelCode(f.model_code)
    if (f.job_description) setFormJobDescription(f.job_description)
    setFrameLookupOpen(false)
  }

  const handleFrameNoBlur = async () => {
    if (isReadOnly) return
    const ser = formFrameNo.trim()
    if (!ser) return
    try {
      const res = await fetch(`/api/v1/general-sales/lookups/frames?search=${encodeURIComponent(ser)}&limit=5`)
      if (res.ok) {
        const data: FrameLookupItem[] = await res.json()
        if (data && data.length > 0) {
          const match = data.find((x) => x.frame_no.toUpperCase() === ser.toUpperCase())
          if (match) {
            setFormFrameNo(match.frame_no)
            if (match.model_code) setFormModelCode(match.model_code)
            if (match.job_description && !formJobDescription.trim()) {
              setFormJobDescription(match.job_description)
            }
          }
        }
      }
    } catch (e) {
      console.error(e)
    }
  }

  // Product Lookup (F2 / F4 — SFLPRD)
  const handleOpenProductLookup = async (lineId: string) => {
    if (isReadOnly) return
    setActiveItemLineId(lineId)
    setProductLookupOpen(true)
    setLoadingProducts(true)
    try {
      const res = await fetch("/api/v1/general-sales/lookups/products?limit=200")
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

  const handleSelectProduct = (p: ProductLookupItem) => {
    if (!activeItemLineId) return
    const up = Number(p.unit_price) || 0
    setFormItems((prev) =>
      prev.map((item) => {
        if (item.id === activeItemLineId) {
          return {
            ...item,
            product_code: p.product_code,
            product_name: p.product_name,
            warehouse: formWarehouse || p.warehouse || "W00",
            unit_price: up,
            unit_price_str: formatPriceInput(up),
          }
        }
        return item
      })
    )
    setProductLookupOpen(false)
    setActiveItemLineId(null)
  }

  const handleProductCodeBlur = async (lineId: string, code: string) => {
    if (isReadOnly) return
    const c = code.trim()
    if (!c) return
    try {
      const res = await fetch(`/api/v1/general-sales/lookups/products?search=${encodeURIComponent(c)}&limit=5`)
      if (res.ok) {
        const data: ProductLookupItem[] = await res.json()
        if (data && data.length > 0) {
          const match = data.find((p) => p.product_code.toUpperCase() === c.toUpperCase()) || data[0]
          setFormItems((prev) =>
            prev.map((item) => {
              if (item.id === lineId) {
                const up = match.unit_price > 0 ? match.unit_price : item.unit_price
                return {
                  ...item,
                  product_code: match.product_code,
                  product_name: match.product_name,
                  warehouse: item.warehouse || formWarehouse || match.warehouse || "W00",
                  unit_price: up,
                  unit_price_str: formatPriceInput(up),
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

  const handleAddLineItem = () => {
    if (isReadOnly) return
    setFormItems((prev) => [...prev, makeEmptyLine(prev.length + 1, formWarehouse || "W00")])
  }

  const handleRemoveLineItem = (id: string) => {
    if (isReadOnly) return
    if (formItems.length <= 1) {
      if (isEditMode && editingOrderNo) {
        handleCancelCurrentOrder()
      } else {
        setFormItems([makeEmptyLine(1, formWarehouse || "W00")])
      }
      return
    }
    setFormItems((prev) =>
      prev
        .filter((item) => item.id !== id)
        .map((item, idx) => ({ ...item, seq_no: idx + 1 }))
    )
  }

  const handleUpdateItemLine = (id: string, field: keyof OrderLineItem, value: any, priceStr?: string) => {
    if (isReadOnly) return
    setFormItems((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          if (item.is_locked) return item
          const next = { ...item, [field]: value }
          if (field === "order_qty" && !isEditMode) {
            next.balance_qty = Number(value) || 0
          }
          if (field === "unit_price" && priceStr !== undefined) {
            next.unit_price_str = priceStr
          }
          if (field === "price2" && priceStr !== undefined) {
            next.price2_str = priceStr
          }
          return next
        }
        return item
      })
    )
  }

  // Form Totals (Supports Qty #1 * Price #1 + Qty #2 * Price #2, Discount %, Currency Rate, and VAT Y/N)
  const calculatedTotals = useMemo(() => {
    let grossSum = 0
    let discountTotal = 0
    const rate = Number(formExchangeRate) > 0 ? Number(formExchangeRate) : 1.0
    formItems
      .filter((it) => (it.status || "A") !== "I")
      .forEach((it) => {
        const gross1 = (Number(it.order_qty) || 0) * (Number(it.unit_price) || 0)
        const gross2 = (Number(it.qty2) || 0) * (Number(it.price2) || 0)
        const gross = (gross1 + gross2) * rate
        const disc = gross * ((Number(it.discount_pct) || 0) / 100)
        grossSum += gross
        discountTotal += disc
      })
    const afterDiscount = Math.max(0, grossSum - discountTotal)
    if (formVatFlag === "N" || formVatType === "N") {
      return { beforeVat: afterDiscount, discountTotal, vat: 0, grandTotal: afterDiscount }
    } else if (formVatType === "I") {
      const vat = Math.round(((afterDiscount * 7) / 107) * 100) / 100
      const beforeVat = Math.round((afterDiscount - vat) * 100) / 100
      return { beforeVat, discountTotal, vat, grandTotal: afterDiscount }
    } else {
      const vat = Math.round(afterDiscount * 0.07 * 100) / 100
      const grandTotal = Math.round((afterDiscount + vat) * 100) / 100
      return { beforeVat: afterDiscount, discountTotal, vat, grandTotal }
    }
  }, [formItems, formVatFlag, formVatType, formExchangeRate])

  // Save Order (POST or PUT)
  const handleSaveSalesOrder = async () => {
    if (isReadOnly) return
    setFormError(null)
    const cleanCustCode = normalizeCustomerCode(formCustomerCode)
    if (!cleanCustCode) {
      setFormError("กรุณาระบุรหัสลูกค้า / ชื่อลูกค้า")
      return
    }
    const validItems = formItems.filter(
      (it) => it.product_code.trim() && (it.status || "A") !== "I"
    )
    if (validItems.length === 0) {
      setFormError("กรุณาระบุรายการสินค้าในใบสั่งขายอย่างน้อย 1 รายการ")
      return
    }

    setSubmittingOrder(true)
    try {
      const payload = {
        order_date: formDate,
        etd_date: formEtdDate || formDate,
        eta_date: formEtdDate || formDate,
        company_code: formCompanyCode,
        branch_code: formBranchCode,
        department_code: formDepartmentCode,
        customer_code: cleanCustCode,
        payment_type: formPaymentType,
        credit_days: Number(formCreditDays) || 0,
        salesman_code: formSalesmanCode.trim() || "1001",
        frame_no: formFrameNo.trim() || undefined,
        model_code: formModelCode.trim() || undefined,
        job_description: formJobDescription.trim() || undefined,
        delivery_method: formDeliveryMethod,
        route_code: formRouteCode.trim() || "01",
        warehouse: formWarehouse.trim() || "W00",
        partial_shipment: formVatFlag,
        vat_flag: formVatFlag,
        vat_included: formVatFlag === "N" ? "N" : formVatType,
        currency_code: formCurrencyCode.trim() || "BHT",
        exchange_rate: Number(formExchangeRate) || 1.0,
        product_lost_pct: Number(formProductLostPct) || 0.0,
        reference_note: formRemark1.trim() || undefined,
        remark1: formRemark1.trim() || undefined,
        remark2: formRemark2.trim() || undefined,
        remark3: formRemark3.trim() || undefined,
        items: formItems
          .filter((it) => it.product_code.trim())
          .map((it) => ({
            product_code: it.product_code.trim(),
            color_code: it.color_code.trim() || undefined,
            warehouse: it.warehouse.trim() || formWarehouse || "W00",
            order_qty: Number(it.order_qty) || 0,
            qty2: Number(it.qty2) || 0,
            unit_price: Number(it.unit_price) || 0,
            price2: Number(it.price2) || 0,
            discount_pct: Number(it.discount_pct) || 0,
            note: it.note.trim() || undefined,
            status: it.status || "A",
          })),
        user_id: "Admin",
      }

      let res: Response
      if (isEditMode && editingOrderNo) {
        res = await fetch(`/api/v1/general-sales/orders/${editingOrderNo}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      } else {
        res = await fetch("/api/v1/general-sales/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || "ไม่สามารถบันทึกใบคำสั่งซื้อได้")
      }

      const resData = await res.json()
      const savedNo = editingOrderNo || resData.order_no
      await fetchOrders()
      setViewMode("list")
      if (savedNo) {
        await handleOpenPrintPreview(Number(savedNo))
      }
    } catch (err: any) {
      console.error(err)
      setFormError(`เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setSubmittingOrder(false)
    }
  }

  // Keyboard navigation & Function Keys
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (customerLookupOpen) setCustomerLookupOpen(false)
        else if (productLookupOpen) setProductLookupOpen(false)
        else if (frameLookupOpen) setFrameLookupOpen(false)
        else if (codeLookupType) setCodeLookupType(null)
        else if (printModalOpen) setPrintModalOpen(false)
        else if (viewMode === "form") setViewMode("list")
        else router.push("/general-sales")
        return
      }
      if (e.key === "Escape") {
        if (customerLookupOpen) setCustomerLookupOpen(false)
        else if (productLookupOpen) setProductLookupOpen(false)
        else if (frameLookupOpen) setFrameLookupOpen(false)
        else if (codeLookupType) setCodeLookupType(null)
        else if (printModalOpen) setPrintModalOpen(false)
        else if (viewMode === "form") setViewMode("list")
        return
      }

      if (
        customerLookupOpen ||
        productLookupOpen ||
        frameLookupOpen ||
        codeLookupType ||
        printModalOpen
      )
        return

      if (viewMode === "form") {
        if (e.key === "F2" && !isReadOnly) {
          e.preventDefault()
          handleOpenCustomerLookup()
        } else if (e.key === "F21" && isEditMode && !isReadOnly && editingOrderNo) {
          e.preventDefault()
          handleCancelCurrentOrder()
        }
        return
      }

      // List Mode Hotkeys
      if (e.key === "F1" || e.key === "F6") {
        e.preventDefault()
        handleOpenNewOrder()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchOrders()
      } else if (e.key === "ArrowDown") {
        e.preventDefault()
        setSelectedRowIndex((prev) =>
          prev < paginatedOrders.length - 1 ? prev + 1 : prev
        )
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setSelectedRowIndex((prev) => (prev > 0 ? prev - 1 : 0))
      } else if (e.key === "Enter") {
        const tag = (e.target as HTMLElement)?.tagName
        if (tag !== "INPUT" && tag !== "SELECT" && selectedOrderRow) {
          e.preventDefault()
          handleOpenOrderForm(selectedOrderRow.order_no)
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    viewMode,
    isEditMode,
    isReadOnly,
    editingOrderNo,
    customerLookupOpen,
    productLookupOpen,
    frameLookupOpen,
    codeLookupType,
    printModalOpen,
    paginatedOrders,
    selectedOrderRow,
    fetchOrders,
    handleCancelCurrentOrder,
    router,
  ])

  const filteredCustomers = useMemo(() => {
    if (!customerSearch.trim()) return customerLookupList
    const q = customerSearch.trim().toLowerCase()
    const qClean = q.replace(/-/g, "")
    return customerLookupList.filter(
      (c) =>
        c.customer_code.toLowerCase().includes(q) ||
        c.customer_code.toLowerCase().includes(qClean) ||
        (c.customer_code_formatted || "").toLowerCase().includes(q) ||
        c.customer_name.toLowerCase().includes(q)
    )
  }, [customerLookupList, customerSearch])

  const filteredProducts = useMemo(() => {
    if (!productSearch.trim()) return productLookupList
    const q = productSearch.trim().toLowerCase()
    return productLookupList.filter(
      (p) =>
        p.product_code.toLowerCase().includes(q) ||
        p.product_name.toLowerCase().includes(q)
    )
  }, [productLookupList, productSearch])

  const filteredFrames = useMemo(() => {
    if (!frameSearch.trim()) return frameLookupList
    const q = frameSearch.trim().toLowerCase()
    return frameLookupList.filter(
      (f) =>
        f.frame_no.toLowerCase().includes(q) ||
        f.model_code.toLowerCase().includes(q) ||
        f.job_description.toLowerCase().includes(q) ||
        f.customer_name.toLowerCase().includes(q)
    )
  }, [frameLookupList, frameSearch])

  const activeCodeLookupItems = useMemo(() => {
    let list: CodeOptionItem[] = []
    if (codeLookupType === "SALESMAN") list = salesmen
    else if (codeLookupType === "ROUTE") list = routes
    else if (codeLookupType === "WAREHOUSE") list = warehouses
    else if (codeLookupType === "COLOR") list = colors
    else if (codeLookupType === "CURRENCY") list = currencies
    if (!codeLookupSearch.trim()) return list
    const q = codeLookupSearch.trim().toLowerCase()
    return list.filter(
      (x) => x.code.toLowerCase().includes(q) || x.name.toLowerCase().includes(q)
    )
  }, [codeLookupType, codeLookupSearch, salesmen, routes, warehouses, colors, currencies])

  const displayedFormItems = useMemo(() => {
    if (!itemSearchText.trim()) return formItems
    const q = itemSearchText.trim().toLowerCase()
    return formItems.filter(
      (it) =>
        it.product_code.toLowerCase().includes(q) ||
        it.product_name.toLowerCase().includes(q) ||
        it.note.toLowerCase().includes(q)
    )
  }, [formItems, itemSearchText])

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-background text-slate-800 dark:text-slate-200 overflow-hidden select-none">
      {/* ========================================================================= */}
      {/* SCREEN 1: หน้ารายการใบคำสั่งซื้อลูกค้า (List View — Full-Width)              */}
      {/* ========================================================================= */}
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          {/* Top Title Banner */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-red-600/10 text-red-600 rounded">
                <ShoppingCart className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground tracking-tight">
                    ผังงาน-ใบคำสั่งซื้อลูกค้า (ARM110C — Customer Sales Orders Workflow)
                  </span>
                  <Badge
                    variant="outline"
                    className="font-mono text-[10px] text-red-600 bg-red-500/10 border-red-500/30"
                  >
                    ARM110C
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{orders.length}</strong> รายการ · ยอดรวมสะสม{" "}
                  <strong className="font-mono text-foreground">{formatCurrency(totalNetAmount)}</strong> บาท
                </div>
              </div>
            </div>
          </div>

          {/* 2-Row Filter Bar (APM110 Gold Standard) */}
          <div className="bg-card border-b border-border p-2.5 text-xs shrink-0">
            {/* Row 1: บริษัท, สาขา, แผนก, ประเภทเอกสาร */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 mb-2">
              <div className="flex items-center gap-2">
                <span className="w-16 font-medium text-muted-foreground text-right shrink-0">บริษัท</span>
                <select
                  value={filterCompany}
                  onChange={(e) => setFilterCompany(e.target.value)}
                  className="flex-1 h-7 bg-background border border-border rounded px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-red-500"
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
                  className="flex-1 h-7 bg-background border border-border rounded px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-red-500"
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
                  className="flex-1 h-7 bg-background border border-border rounded px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-red-500"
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
                <span className="w-20 font-medium text-muted-foreground text-right shrink-0">ประเภทเอกสาร</span>
                <select
                  value={filterDocCode}
                  onChange={(e) => setFilterDocCode(e.target.value)}
                  className="flex-1 h-7 bg-background border border-border rounded px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-red-500"
                >
                  <option value="101">101 — ใบคำสั่งซื้อลูกค้า (Sales Order)</option>
                </select>
              </div>
            </div>

            {/* Row 2: ช่วงระหว่างวันที่, สถานะใบสั่งขาย (S.O. Status), ประเภท/เลขที่เอกสาร + ค้นหา */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 border-t border-border">
              <div className="flex items-center gap-2 shrink-0">
                <span className="w-24 font-medium text-muted-foreground text-right shrink-0">ช่วงระหว่างวันที่</span>
                <div className="w-28">
                  <AS400DatePicker value={dateFrom} onChange={setDateFrom} className="w-full text-xs h-7" />
                </div>
                <span className="text-muted-foreground shrink-0">ถึง</span>
                <div className="w-28">
                  <AS400DatePicker value={dateTo} onChange={setDateTo} className="w-full text-xs h-7" />
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs shrink-0 flex items-center gap-1">
                  <span>สถานะใบสั่งขาย</span>
                  <span className="text-[10px] text-slate-400 font-normal">(S.O. Status)</span>
                </span>
                <select
                  value={soStatusFilter}
                  onChange={(e) => setSoStatusFilter(e.target.value)}
                  className="h-7 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold cursor-pointer shadow-xs"
                >
                  <option value="ALL">ทั้งหมด (All)</option>
                  <option value="EDITABLE">ค้างส่ง / แก้ไขได้ (Outstanding)</option>
                  <option value="APPROVED">อนุมัติรอส่ง (Approved)</option>
                  <option value="DELIVERED">ส่งของแล้ว / ล็อก (Delivered)</option>
                  <option value="CANCELLED">ยกเลิก (Cancelled)</option>
                </select>
              </div>

              <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                <span className="font-medium text-muted-foreground shrink-0">ประเภท/เลขที่เอกสาร</span>
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") fetchOrders()
                    }}
                    className="h-7 pl-8 text-xs bg-background"
                  />
                </div>
                <Button
                  size="sm"
                  onClick={fetchOrders}
                  className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium"
                >
                  ค้นหา...
                </Button>
              </div>
            </div>
          </div>

          {/* Subfile Table Container (10 Rows Per Page) */}
          <div className="flex-1 overflow-auto min-h-0">
            <Table className="text-xs border-collapse">
              <TableHeader className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-800/95 backdrop-blur-xs border-b">
                <TableRow className="h-8 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-semibold text-slate-700 dark:text-slate-300">#</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-slate-700 dark:text-slate-300">สถานะ</TableHead>
                  <TableHead className="w-28 text-center font-semibold text-slate-700 dark:text-slate-300">ประเภทใบสั่งขาย</TableHead>
                  <TableHead className="w-24 text-center font-semibold text-slate-700 dark:text-slate-300">เลขที่ใบสั่งขาย</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-slate-700 dark:text-slate-300">วันที่</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-slate-700 dark:text-slate-300">กำหนดส่ง</TableHead>
                  <TableHead className="font-semibold text-slate-700 dark:text-slate-300">รหัสสินค้า / ลูกค้า</TableHead>
                  <TableHead className="w-16 text-center font-semibold text-slate-700 dark:text-slate-300">เครดิต</TableHead>
                  <TableHead className="w-24 text-center font-semibold text-slate-700 dark:text-slate-300">สถานะส่งของ</TableHead>
                  <TableHead className="w-28 text-right font-semibold text-slate-700 dark:text-slate-300">ก่อนภาษี</TableHead>
                  <TableHead className="w-28 text-right font-semibold text-slate-700 dark:text-slate-300">หลังภาษี</TableHead>
                  <TableHead className="w-28 text-center font-semibold text-slate-700 dark:text-slate-300">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={12} className="text-center py-16 text-xs text-muted-foreground">
                      <RefreshCw className="h-4 w-4 animate-spin inline-block mr-1.5" />
                      กำลังโหลดข้อมูลใบคำสั่งซื้อลูกค้า...
                    </TableCell>
                  </TableRow>
                ) : paginatedOrders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="text-center py-16 text-xs text-muted-foreground">
                      ไม่พบรายการใบคำสั่งซื้อลูกค้าตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedOrders.map((ord, idx) => {
                    const globalIdx = (page - 1) * PAGE_SIZE + idx + 1
                    const isSelected = selectedRowIndex === idx
                    const isCancelled = ord.status === "I" || ord.status === "C" || ord.is_cancelled
                    const beforeVat =
                      ord.before_vat !== undefined
                        ? Number(ord.before_vat)
                        : Math.round(((Number(ord.total_amount) || 0) / 1.07) * 100) / 100
                    const afterVat = Number(ord.total_amount) || 0

                    return (
                      <TableRow
                        key={ord.order_no}
                        onClick={() => setSelectedRowIndex(idx)}
                        onDoubleClick={() => handleOpenOrderForm(ord.order_no)}
                        title="ดับเบิลคลิกแถวเพื่อดูหรือแก้ไขข้อมูลใบคำสั่งซื้อ"
                        className={cn(
                          "h-10 border-b border-border/50 cursor-pointer transition-colors",
                          isSelected
                            ? "bg-red-50/70 dark:bg-red-950/25 font-medium"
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
                          <span className="px-2 py-0.5 rounded border border-purple-200 bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 text-[10px] font-medium">
                            ใบสั่งขาย (101)
                          </span>
                        </TableCell>

                        <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400">
                          {formatDocNo(ord.order_no)}
                        </TableCell>

                        <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300">
                          {ord.order_date_formatted || "-"}
                        </TableCell>

                        <TableCell className="text-center font-mono text-slate-500">
                          {ord.etd_date_formatted || ord.order_date_formatted || "-"}
                        </TableCell>

                        <TableCell className="py-1">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[280px]">
                            <span className="font-mono text-slate-600 dark:text-slate-400 mr-1.5">
                              {formatCustomerCodeWithHyphen(ord.customer_code)}
                            </span>
                            {ord.customer_name}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono truncate max-w-[280px]">
                            รหัสสินค้า: {ord.product_code || "-"} (สั่ง {ord.total_order_qty} / ค้างส่ง {ord.total_balance_qty})
                          </div>
                        </TableCell>

                        <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300">
                          {ord.credit_days ?? 30} วัน
                        </TableCell>

                        <TableCell className="text-center">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded text-[10px] font-semibold border",
                              ord.so_status_label === "ส่งของแล้ว"
                                ? "bg-slate-100 text-slate-700 border-slate-300"
                                : ord.so_status_label === "อนุมัติรอส่ง"
                                ? "bg-blue-50 text-blue-700 border-blue-200"
                                : ord.so_status_label === "ยกเลิก" || ord.so_status_label === "ยกเลิกแล้ว"
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : "bg-amber-50 text-amber-800 border-amber-300"
                            )}
                          >
                            {ord.so_status_label || (ord.is_approved ? "อนุมัติรอส่ง" : "รออนุมัติ")}
                          </span>
                        </TableCell>

                        <TableCell className="text-right font-mono text-slate-700 dark:text-slate-300">
                          {formatCurrency(beforeVat)}
                        </TableCell>

                        <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                          {formatCurrency(afterVat)}
                        </TableCell>

                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenOrderForm(ord.order_no)
                              }}
                              className={cn(
                                "h-6 px-2 text-[11px] gap-1",
                                ord.can_edit
                                  ? "border-blue-300 text-blue-700 hover:bg-blue-50"
                                  : "border-slate-300 text-slate-600 hover:bg-slate-50"
                              )}
                            >
                              {ord.can_edit ? (
                                <>
                                  <Edit3 className="w-3 h-3" /> แก้ไข
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3 h-3" /> ดูข้อมูล
                                </>
                              )}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenPrintPreview(ord.order_no)
                              }}
                              className="h-6 w-6 p-0 text-slate-600 hover:text-blue-700"
                              title="พิมพ์ใบคำสั่งซื้อ (ARM110P)"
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

          {/* Bottom Pinned Pagination & Action Bar */}
          <div className="border-t bg-muted/5 shrink-0">
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">
                  ทั้งหมด: <strong className="text-foreground font-mono">{orders.length}</strong> รายการ (แสดงหน้าละ{" "}
                  {PAGE_SIZE} แถว) · ยอดรวมสะสม{" "}
                  <strong className="text-slate-800 dark:text-slate-200 font-mono">
                    {formatCurrency(totalNetAmount)}
                  </strong>{" "}
                  บาท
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
              <span className="text-[11px] text-muted-foreground">
                (ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={handleOpenNewOrder}
                  className="h-7 text-[11px] px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-xs"
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> เพิ่มใบสั่งขาย (F1)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => router.push("/general-sales")}
                  className="h-7 text-xs bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300"
                >
                  <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SCREEN 2: ฟอร์มบันทึก/แก้ไขข้อมูลใบคำสั่งซื้อลูกค้า (Full-Width Form View)    */}
      {/* ========================================================================= */}
      {viewMode === "form" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          {/* Form Title Bar */}
          <div className="bg-card border-b border-border px-4 py-1.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-7 text-xs gap-1 border-slate-300"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าเดิม
              </Button>
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isReadOnly
                  ? `ดูรายละเอียดใบคำสั่งซื้อลูกค้า #${formatDocNo(editingOrderNo || nextOrderNoPreview)}`
                  : isEditMode && editingOrderNo
                  ? `แก้ไขข้อมูลใบคำสั่งซื้อลูกค้า #${formatDocNo(editingOrderNo)}`
                  : "บันทึกข้อมูลใบคำสั่งซื้อลูกค้าใหม่ (Issue Customer Order As Request)"}
              </span>
              <span className="text-xs text-slate-500 font-mono">[ARM110C]</span>
              {isOrderCancelled ? (
                <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                  ยกเลิก
                </span>
              ) : isReadOnly ? (
                <Badge
                  variant="outline"
                  className="text-[11px] font-bold text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border-red-300"
                >
                  ส่งของแล้ว / แก้ไขไม่ได้
                </Badge>
              ) : (
                <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                  ปกติ
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {editingOrderNo && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenPrintPreview(editingOrderNo)}
                  className="h-7 text-xs gap-1 border-blue-300 text-blue-700 hover:bg-blue-50"
                >
                  <Printer className="w-3.5 h-3.5" /> พิมพ์เอกสาร
                </Button>
              )}
              {isEditMode && !isReadOnly && editingOrderNo && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={submittingOrder}
                  onClick={handleCancelCurrentOrder}
                  className="h-7 text-xs gap-1 border-rose-300 text-rose-700 hover:bg-rose-50 font-semibold"
                >
                  <XCircle className="w-3.5 h-3.5" /> ขอยกเลิก (F21)
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => router.push("/general-sales")}
                className="h-7 text-xs bg-slate-100 hover:bg-slate-200 border-slate-300"
              >
                ออก (F3)
              </Button>
            </div>
          </div>

          {/* Card 1: ข้อมูลหัวข้อเอกสารและเงื่อนไขการสั่งขาย (AS/400 SCRN03 & SCRN05) */}
          <div className="px-3 sm:px-4 pt-2 pb-1 shrink-0">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs p-2.5 space-y-2 text-xs">
              <div className="flex items-center justify-between pb-1 border-b border-slate-200 dark:border-slate-800">
                <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-blue-600" />
                  <span>1. ข้อมูลหัวข้อเอกสารและเงื่อนไขการสั่งขาย</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className="text-[11px] font-mono text-blue-600 border-blue-300 bg-blue-50/50"
                  >
                    101 — ใบคำสั่งซื้อลูกค้า (Sales Order)
                  </Badge>
                </div>
              </div>

              {/* Row 1: บริษัท, สาขา, แผนก, ประเภทการขาย (Account Type), เลขที่ใบสั่งซื้อ, วันที่สั่งซื้อ */}
              <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">รหัสบริษัท</label>
                  <Input
                    disabled
                    value="99 — บ.ระยองอีซูซุเซลส์ จก."
                    className="h-7 text-xs font-bold bg-slate-50 dark:bg-slate-800 text-red-700 dark:text-red-400 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">รหัสสาขา</label>
                  <Input
                    disabled
                    value="00 — สำนักงานใหญ่"
                    className="h-7 text-xs font-bold bg-slate-50 dark:bg-slate-800 text-red-700 dark:text-red-400 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">แผนก (Department)</label>
                  <select
                    value={formDepartmentCode}
                    disabled={isReadOnly}
                    onChange={(e) => setFormDepartmentCode(e.target.value)}
                    className={cn(
                      "h-7 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-100",
                      isReadOnly && "bg-slate-50 cursor-not-allowed text-red-700 dark:text-red-400 font-bold"
                    )}
                  >
                    {departments.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">ประเภทการขาย (Account Type)</label>
                  <Input
                    disabled
                    value={accountTypeDisplay}
                    className="h-7 text-xs font-bold bg-slate-50 dark:bg-slate-800 text-red-700 dark:text-red-400 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">เลขที่ใบสั่งซื้อ</label>
                  <Input
                    disabled
                    value={
                      editingOrderNo || nextOrderNoPreview
                        ? formatDocNo(editingOrderNo || nextOrderNoPreview)
                        : "110001"
                    }
                    className="h-7 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 border-slate-300 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div className="flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">วันที่สั่งซื้อ (DD/MM/YY)</label>
                  <AS400DatePicker
                    value={formDate}
                    disabled={isReadOnly}
                    onChange={(v) => {
                      setFormDate(v)
                      if (!isEditMode) fetchNextDocNo(formCompanyCode, formBranchCode, v)
                    }}
                    className="text-xs"
                  />
                </div>
              </div>

              {/* Row 2: รหัสลูกค้า / ชื่อลูกค้า, ที่อยู่ลูกค้า (2 บรรทัด), ประเภทการชำระ (S/C), เครดิต (วัน), พนักงานขาย (F2) */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                <div className="md:col-span-4 flex flex-col gap-0.5">
                  <div className="flex items-center justify-between">
                    <label className="font-medium text-slate-600 dark:text-slate-400">
                      รหัสลูกค้า / ชื่อลูกค้า <span className="text-rose-500">*</span>
                    </label>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={handleOpenCustomerLookup}
                        className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                      >
                        ค้นหาลูกค้า (F2)
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    <Input
                      maxLength={8}
                      disabled={isReadOnly}
                      value={formCustomerCode}
                      onChange={(e) => setFormCustomerCode(e.target.value.toUpperCase())}
                      onBlur={handleCustomerCodeBlur}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault()
                          handleCustomerCodeBlur()
                        } else if (e.key === "F2" || e.key === "F4") {
                          e.preventDefault()
                          handleOpenCustomerLookup()
                        }
                      }}
                      className={cn(
                        "h-7 w-24 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                        isReadOnly && "text-red-700 dark:text-red-400 bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      )}
                    />
                    <Input
                      disabled
                      value={formCustomerName}
                      className="h-7 flex-1 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                </div>

                <div className="md:col-span-3 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">ที่อยู่ลูกค้า</label>
                  <Input
                    disabled
                    value={
                      [formCustomerAddress1, formCustomerAddress2].filter(Boolean).join(" ") || "-"
                    }
                    title={[formCustomerAddress1, formCustomerAddress2].filter(Boolean).join(" ")}
                    className="h-7 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">ประเภทการชำระ (S/C)</label>
                  <select
                    value={formPaymentType}
                    disabled={isReadOnly}
                    onChange={(e) => setFormPaymentType(e.target.value)}
                    className={cn(
                      "h-7 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs disabled:opacity-100",
                      isReadOnly && "bg-slate-50 text-red-700 dark:text-red-400 font-bold"
                    )}
                  >
                    <option value="S">S — เงินสด (Cash)</option>
                    <option value="C">C — เงินเชื่อ (Credit)</option>
                  </select>
                </div>

                <div className="md:col-span-1 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">เครดิต (วัน)</label>
                  <Input
                    type="number"
                    disabled={isReadOnly}
                    value={formCreditDays}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 0
                      setFormCreditDays(val)
                    }}
                    className={cn(
                      "h-7 text-xs font-mono text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                      isReadOnly &&
                        "text-red-700 dark:text-red-400 font-bold bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  />
                </div>

                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <div className="flex items-center justify-between">
                    <label className="font-medium text-slate-600 dark:text-slate-400">พนักงานขาย</label>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          setCodeLookupSearch("")
                          setCodeLookupType("SALESMAN")
                        }}
                        className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                      >
                        ค้นหา (F2)
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <Input
                      maxLength={5}
                      disabled={isReadOnly}
                      value={formSalesmanCode}
                      onChange={(e) => setFormSalesmanCode(e.target.value.toUpperCase())}
                      className={cn(
                        "h-7 w-16 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                        isReadOnly && "text-red-700 dark:text-red-400 bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      )}
                    />
                    <Input
                      disabled
                      value={salesmanNameDisplay}
                      className="h-7 flex-1 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                </div>
              </div>

              {/* Row 3: เลขตัวถัง (Frame No.) + รุ่น (Model) + รายละเอียดงาน (Job Description) + วิธีการขนส่ง + เส้นทางขนส่ง (Route) + วันกำหนดส่ง */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                <div className="md:col-span-3 flex flex-col gap-0.5">
                  <div className="flex items-center justify-between">
                    <label className="font-medium text-slate-600 dark:text-slate-400">
                      เลขตัวถัง (Frame No.) / รุ่น (Model)
                    </label>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={handleOpenFrameLookup}
                        className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                      >
                        ค้นหาคัสซี (F2)
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <Input
                      maxLength={20}
                      disabled={isReadOnly}
                      value={formFrameNo}
                      onChange={(e) => setFormFrameNo(e.target.value.toUpperCase())}
                      onBlur={handleFrameNoBlur}
                      className={cn(
                        "h-7 flex-1 text-xs font-mono uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                        isReadOnly && "text-red-700 dark:text-red-400 font-bold bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      )}
                    />
                    <Input
                      maxLength={20}
                      disabled={isReadOnly}
                      value={formModelCode}
                      onChange={(e) => setFormModelCode(e.target.value.toUpperCase())}
                      className={cn(
                        "h-7 w-24 text-xs font-mono uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                        isReadOnly && "text-red-700 dark:text-red-400 font-bold bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      )}
                    />
                  </div>
                </div>

                <div className="md:col-span-3 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">
                    รายละเอียดงาน (Job Description)
                  </label>
                  <Input
                    maxLength={40}
                    disabled={isReadOnly}
                    value={formJobDescription}
                    onChange={(e) => setFormJobDescription(e.target.value)}
                    className={cn(
                      "h-7 text-xs bg-white dark:bg-slate-800 disabled:opacity-100",
                      isReadOnly && "text-red-700 dark:text-red-400 font-bold bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  />
                </div>

                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">วิธีการส่งของ (Ship Per)</label>
                  <select
                    value={formDeliveryMethod}
                    disabled={isReadOnly}
                    onChange={(e) => setFormDeliveryMethod(e.target.value)}
                    className={cn(
                      "h-7 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs disabled:opacity-100",
                      isReadOnly && "bg-slate-50 text-red-700 dark:text-red-400 font-bold"
                    )}
                  >
                    <option value="L">L — รถยนต์ขนส่ง (Land)</option>
                    <option value="S">S — ทางเรือ (Sea)</option>
                    <option value="A">A — ทางอากาศ (Air)</option>
                  </select>
                </div>

                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <div className="flex items-center justify-between">
                    <label className="font-medium text-slate-600 dark:text-slate-400">เส้นทางขนส่ง</label>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          setCodeLookupSearch("")
                          setCodeLookupType("ROUTE")
                        }}
                        className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                      >
                        ค้นหา (F2)
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <Input
                      maxLength={4}
                      disabled={isReadOnly}
                      value={formRouteCode}
                      onChange={(e) => setFormRouteCode(e.target.value.toUpperCase())}
                      className={cn(
                        "h-7 w-14 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                        isReadOnly && "text-red-700 dark:text-red-400 bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      )}
                    />
                    <Input
                      disabled
                      value={routeNameDisplay}
                      className="h-7 flex-1 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                </div>

                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">วันกำหนดส่ง (Ship Date)</label>
                  <AS400DatePicker
                    value={formEtdDate}
                    disabled={isReadOnly}
                    onChange={setFormEtdDate}
                    className="text-xs"
                  />
                </div>
              </div>

              {/* Row 4: คลังสินค้า (F2), คิดภาษี (VAT Y/N), สกุลเงิน/อัตราแลกเปลี่ยน, % สูญเสีย, หมายเหตุ 1, 2, 3 */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <div className="flex items-center justify-between">
                    <label className="font-medium text-slate-600 dark:text-slate-400">คลังสินค้า</label>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          setCodeLookupSearch("")
                          setCodeLookupType("WAREHOUSE")
                        }}
                        className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                      >
                        ค้นหา (F2)
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <Input
                      maxLength={3}
                      disabled={isReadOnly}
                      value={formWarehouse}
                      onChange={(e) => setFormWarehouse(e.target.value.toUpperCase())}
                      className={cn(
                        "h-7 w-14 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                        isReadOnly && "text-red-700 dark:text-red-400 bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      )}
                    />
                    <Input
                      disabled
                      value={warehouseNameDisplay}
                      className="h-7 flex-1 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                </div>

                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">การคิดภาษี (VAT)</label>
                  <select
                    value={formVatFlag === "N" ? "N" : formVatType}
                    disabled={isReadOnly}
                    onChange={(e) => {
                      const v = e.target.value as "I" | "E" | "N"
                      if (v === "N") {
                        setFormVatFlag("N")
                        setFormVatType("N")
                      } else {
                        setFormVatFlag("Y")
                        setFormVatType(v)
                      }
                    }}
                    className={cn(
                      "h-7 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs font-medium disabled:opacity-100",
                      isReadOnly && "bg-slate-50 text-red-700 dark:text-red-400 font-bold"
                    )}
                  >
                    <option value="E">Y — คิดภาษี 7% (แยกนอก)</option>
                    <option value="I">Y — คิดภาษี 7% (รวมใน)</option>
                    <option value="N">N — ไม่คิดภาษี (No VAT)</option>
                  </select>
                </div>

                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <div className="flex items-center justify-between">
                    <label className="font-medium text-slate-600 dark:text-slate-400">สกุลเงิน / อัตรา</label>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          setCodeLookupSearch("")
                          setCodeLookupType("CURRENCY")
                        }}
                        className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                      >
                        F2
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <Input
                      maxLength={3}
                      disabled={isReadOnly}
                      value={formCurrencyCode}
                      onChange={(e) => setFormCurrencyCode(e.target.value.toUpperCase())}
                      className={cn(
                        "h-7 w-12 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                        isReadOnly && "text-red-700 dark:text-red-400 bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      )}
                    />
                    <Input
                      type="number"
                      step="0.0001"
                      disabled={isReadOnly}
                      value={formExchangeRate}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setFormExchangeRate(parseFloat(e.target.value) || 1.0)}
                      className={cn(
                        "h-7 w-16 text-xs font-mono text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                        isReadOnly && "text-red-700 dark:text-red-400 font-bold bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      )}
                    />
                    <Input
                      disabled
                      value={currencyNameDisplay}
                      className="h-7 flex-1 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                </div>

                <div className="md:col-span-1 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">% สูญเสีย</label>
                  <Input
                    type="number"
                    step="0.01"
                    disabled={isReadOnly}
                    value={formProductLostPct}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setFormProductLostPct(parseFloat(e.target.value) || 0)}
                    className={cn(
                      "h-7 text-xs font-mono text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                      isReadOnly && "text-red-700 dark:text-red-400 font-bold bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  />
                </div>

                <div className="md:col-span-5 grid grid-cols-3 gap-1.5">
                  <div className="flex flex-col gap-0.5">
                    <label className="font-medium text-slate-600 dark:text-slate-400">หมายเหตุ 1</label>
                    <Input
                      maxLength={30}
                      disabled={isReadOnly}
                      value={formRemark1}
                      onChange={(e) => setFormRemark1(e.target.value)}
                      className={cn(
                        "h-7 text-xs bg-white dark:bg-slate-800 disabled:opacity-100",
                        isReadOnly && "text-red-700 dark:text-red-400 font-bold bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      )}
                    />
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <label className="font-medium text-slate-600 dark:text-slate-400">หมายเหตุ 2</label>
                    <Input
                      maxLength={30}
                      disabled={isReadOnly}
                      value={formRemark2}
                      onChange={(e) => setFormRemark2(e.target.value)}
                      className={cn(
                        "h-7 text-xs bg-white dark:bg-slate-800 disabled:opacity-100",
                        isReadOnly && "text-red-700 dark:text-red-400 font-bold bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      )}
                    />
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <label className="font-medium text-slate-600 dark:text-slate-400">หมายเหตุ 3</label>
                    <Input
                      maxLength={30}
                      disabled={isReadOnly}
                      value={formRemark3}
                      onChange={(e) => setFormRemark3(e.target.value)}
                      className={cn(
                        "h-7 text-xs bg-white dark:bg-slate-800 disabled:opacity-100",
                        isReadOnly && "text-red-700 dark:text-red-400 font-bold bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      )}
                    />
                  </div>
                </div>
              </div>

              {formError && (
                <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
            </div>
          </div>

          {/* Card 2: รายการสินค้าในใบสั่งขาย (AS/400 OT1SFL & SCRN06/SCRN07) */}
          <div className="flex-1 min-h-0 flex flex-col px-3 sm:px-4 pb-2">
            <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs overflow-hidden">
              <div className="px-4 py-1.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 text-blue-600" />
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    2. รายการสินค้าในใบสั่งขาย
                  </span>
                  <Badge variant="outline" className="font-mono text-xs">
                    {formItems.length} รายการ
                  </Badge>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-600 dark:text-slate-400">ค้นหา:</span>
                    <Input
                      value={itemSearchText}
                      onChange={(e) => setItemSearchText(e.target.value)}
                      className="h-7 text-xs w-44 bg-white dark:bg-slate-900 border-slate-300"
                    />
                  </div>
                  {!isReadOnly && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleAddLineItem}
                      className="h-7 text-xs px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
                    >
                      <Plus className="w-3.5 h-3.5 mr-1" /> เพิ่มรายการสินค้า
                    </Button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-auto min-h-0">
                <Table className="text-xs border-collapse">
                  <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b">
                    <TableRow className="h-8 hover:bg-transparent">
                      <TableHead className="w-10 text-center font-semibold">ลำดับ</TableHead>
                      <TableHead className="w-32 font-semibold">รหัสสินค้า</TableHead>
                      <TableHead className="font-semibold">ชื่อสินค้า</TableHead>
                      <TableHead className="w-20 text-center font-semibold">รหัสสี</TableHead>
                      <TableHead className="w-14 text-center font-semibold">คลัง</TableHead>
                      <TableHead className="w-18 text-right font-semibold">จำนวน (#1)</TableHead>
                      <TableHead className="w-18 text-right font-semibold">จำนวน (#2)</TableHead>
                      <TableHead className="w-16 text-right font-semibold">ค้างส่ง</TableHead>
                      <TableHead className="w-24 text-right font-semibold">ราคา/หน่วย (#1)</TableHead>
                      <TableHead className="w-24 text-right font-semibold">ราคา/หน่วย (#2)</TableHead>
                      <TableHead className="w-16 text-right font-semibold">ส่วนลด%</TableHead>
                      <TableHead className="w-28 text-right font-semibold">จำนวนเงิน (บาท)</TableHead>
                      <TableHead className="w-32 font-semibold">คำอธิบายรายการ</TableHead>
                      <TableHead className="w-18 text-center font-semibold">สถานะ</TableHead>
                      {!isReadOnly && <TableHead className="w-10 text-center font-semibold">ลบ</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {displayedFormItems.map((item, idx) => {
                      const isRowLocked = Boolean(isReadOnly || item.is_locked)
                      const gross =
                        (Number(item.order_qty) || 0) * (Number(item.unit_price) || 0) +
                        (Number(item.qty2) || 0) * (Number(item.price2) || 0)
                      const lineTotal = gross * (1 - (Number(item.discount_pct) || 0) / 100)

                      return (
                        <TableRow
                          key={item.id}
                          className={cn(
                            "h-9 border-b border-border/50",
                            isRowLocked && "bg-red-50/20 dark:bg-red-950/10"
                          )}
                        >
                          <TableCell className="text-center font-mono text-muted-foreground">
                            {idx + 1}
                          </TableCell>

                          <TableCell className="px-1 py-1">
                            <div className="relative flex items-center">
                              <Input
                                maxLength={20}
                                disabled={isRowLocked}
                                value={item.product_code}
                                onChange={(e) =>
                                  handleUpdateItemLine(
                                    item.id,
                                    "product_code",
                                    e.target.value.toUpperCase()
                                  )
                                }
                                onBlur={(e) => handleProductCodeBlur(item.id, e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "F2" || e.key === "F4") {
                                    e.preventDefault()
                                    handleOpenProductLookup(item.id)
                                  }
                                }}
                                className={cn(
                                  "h-7 text-xs font-mono font-bold uppercase pr-6 bg-white dark:bg-slate-800",
                                  isRowLocked &&
                                    "text-red-700 dark:text-red-400 font-bold bg-red-50/40 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                )}
                              />
                              {!isRowLocked && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenProductLookup(item.id)}
                                  className="absolute right-1.5 text-slate-400 hover:text-blue-600"
                                  title="ค้นหาสินค้า (F2)"
                                >
                                  <Search className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </TableCell>

                          <TableCell className="px-1 py-1">
                            <Input
                              disabled
                              value={item.product_name}
                              className="h-7 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            />
                          </TableCell>

                          <TableCell className="px-1 py-1">
                            <div className="relative flex items-center">
                              <Input
                                maxLength={4}
                                disabled={isRowLocked}
                                value={item.color_code}
                                onChange={(e) =>
                                  handleUpdateItemLine(item.id, "color_code", e.target.value.toUpperCase())
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "F2" || e.key === "F4") {
                                    e.preventDefault()
                                    setActiveColorLineId(item.id)
                                    setCodeLookupSearch("")
                                    setCodeLookupType("COLOR")
                                  }
                                }}
                                className={cn(
                                  "h-7 text-xs font-mono text-center uppercase pr-5 bg-white dark:bg-slate-800 disabled:opacity-100",
                                  isRowLocked &&
                                    "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                )}
                              />
                              {!isRowLocked && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveColorLineId(item.id)
                                    setCodeLookupSearch("")
                                    setCodeLookupType("COLOR")
                                  }}
                                  className="absolute right-1 text-slate-400 hover:text-blue-600"
                                  title="ค้นหารหัสสี (F2)"
                                >
                                  <Search className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </TableCell>

                          <TableCell className="px-1 py-1">
                            <Input
                              maxLength={3}
                              disabled={isRowLocked}
                              value={item.warehouse}
                              onChange={(e) =>
                                handleUpdateItemLine(item.id, "warehouse", e.target.value.toUpperCase())
                              }
                              className={cn(
                                "h-7 text-xs font-mono text-center uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                                isRowLocked &&
                                  "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                              )}
                            />
                          </TableCell>

                          <TableCell className="px-1 py-1">
                            <Input
                              type="number"
                              min="0"
                              disabled={isRowLocked}
                              value={item.order_qty}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                handleUpdateItemLine(
                                  item.id,
                                  "order_qty",
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              className={cn(
                                "h-7 text-xs font-mono font-bold text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                                isRowLocked &&
                                  "text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                              )}
                            />
                          </TableCell>

                          <TableCell className="px-1 py-1">
                            <Input
                              type="number"
                              min="0"
                              disabled={isRowLocked}
                              value={item.qty2}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                handleUpdateItemLine(
                                  item.id,
                                  "qty2",
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              className={cn(
                                "h-7 text-xs font-mono text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                                isRowLocked &&
                                  "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                              )}
                            />
                          </TableCell>

                          <TableCell className="px-1 py-1">
                            <Input
                              disabled
                              value={item.balance_qty}
                              className="h-7 text-xs font-mono font-bold text-right text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            />
                          </TableCell>

                          <TableCell className="px-1 py-1">
                            <Input
                              type="text"
                              disabled={isRowLocked}
                              value={item.unit_price_str ?? formatPriceInput(item.unit_price)}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => {
                                const raw = e.target.value
                                const num = parseFloat(raw.replace(/,/g, "")) || 0
                                handleUpdateItemLine(item.id, "unit_price", num, raw)
                              }}
                              onBlur={() => {
                                const num = Number(item.unit_price || 0)
                                handleUpdateItemLine(item.id, "unit_price", num, formatPriceInput(num))
                              }}
                              className={cn(
                                "h-7 text-xs font-mono font-bold text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                                isRowLocked &&
                                  "text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                              )}
                            />
                          </TableCell>

                          <TableCell className="px-1 py-1">
                            <Input
                              type="text"
                              disabled={isRowLocked}
                              value={item.price2_str ?? formatPriceInput(item.price2)}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => {
                                const raw = e.target.value
                                const num = parseFloat(raw.replace(/,/g, "")) || 0
                                handleUpdateItemLine(item.id, "price2", num, raw)
                              }}
                              onBlur={() => {
                                const num = Number(item.price2 || 0)
                                handleUpdateItemLine(item.id, "price2", num, formatPriceInput(num))
                              }}
                              className={cn(
                                "h-7 text-xs font-mono text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                                isRowLocked &&
                                  "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                              )}
                            />
                          </TableCell>

                          <TableCell className="px-1 py-1">
                            <Input
                              type="number"
                              min="0"
                              max="100"
                              disabled={isRowLocked}
                              value={item.discount_pct}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                handleUpdateItemLine(
                                  item.id,
                                  "discount_pct",
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              className={cn(
                                "h-7 text-xs font-mono text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                                isRowLocked &&
                                  "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                              )}
                            />
                          </TableCell>

                          <TableCell
                            className={cn(
                              "text-right font-mono font-bold px-2",
                              isRowLocked
                                ? "text-red-700 dark:text-red-400"
                                : "text-slate-900 dark:text-slate-100"
                            )}
                          >
                            {formatCurrency(lineTotal)}
                          </TableCell>

                          <TableCell className="px-1 py-1">
                            <Input
                              maxLength={25}
                              disabled={isRowLocked}
                              value={item.note}
                              onChange={(e) => handleUpdateItemLine(item.id, "note", e.target.value)}
                              className={cn(
                                "h-7 text-xs bg-white dark:bg-slate-800 disabled:opacity-100",
                                isRowLocked &&
                                  "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                              )}
                            />
                          </TableCell>

                          <TableCell className="px-1 py-1 text-center">
                            <select
                              value={item.status || "A"}
                              disabled={isRowLocked}
                              onChange={(e) => handleUpdateItemLine(item.id, "status", e.target.value)}
                              className={cn(
                                "h-7 text-xs font-semibold rounded border px-1.5 w-full disabled:opacity-100",
                                item.status === "I"
                                  ? "bg-rose-50 text-rose-700 border-rose-300"
                                  : "bg-emerald-50 text-emerald-700 border-emerald-300"
                              )}
                            >
                              <option value="A">ปกติ</option>
                              <option value="I">ยกเลิก</option>
                            </select>
                          </TableCell>

                          {!isReadOnly && (
                            <TableCell className="text-center px-1 py-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={isRowLocked}
                                onClick={() => handleRemoveLineItem(item.id)}
                                title={
                                  formItems.length <= 1 && isEditMode
                                    ? "ลบรายการสุดท้ายเพื่อขอยกเลิกใบคำสั่งซื้อนี้"
                                    : "ลบรายการสินค้า"
                                }
                                className="h-6 w-6 p-0 text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </TableCell>
                          )}
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Summary Card below Table */}
              <div className="shrink-0 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 px-4 py-2">
                <div className="flex flex-col md:flex-row items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-600 dark:text-slate-400 text-xs">
                      จำนวนเงินตัวอักษร:
                    </span>
                    <span className="font-bold text-blue-700 dark:text-blue-300 text-xs sm:text-sm">
                      ( {thaiBahtText(calculatedTotals.grandTotal)} )
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full md:w-auto text-xs">
                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                      <span className="text-[10px] text-slate-500">มูลค่าสินค้าก่อนภาษี</span>
                      <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                        {formatCurrency(calculatedTotals.beforeVat)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                      <span className="text-[10px] text-slate-500">ส่วนลด</span>
                      <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                        {formatCurrency(calculatedTotals.discountTotal)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                      <span className="text-[10px] text-slate-500">
                        ภาษีมูลค่าเพิ่ม ({formVatFlag === "N" ? "0%" : "7%"})
                      </span>
                      <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                        {formatCurrency(calculatedTotals.vat)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-right">
                      <span className="text-[10px] font-bold text-blue-800 dark:text-blue-300">
                        รวมเงินทั้งสิ้น
                      </span>
                      <span className="font-mono font-black text-sm text-blue-700 dark:text-blue-300">
                        {formatCurrency(calculatedTotals.grandTotal)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Form Bottom Bar */}
          <div className="shrink-0 border-t bg-card px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setViewMode("list")}
              className="h-7 text-xs gap-1.5 border-slate-300"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าเดิม
            </Button>

            <div className="text-[11px] text-muted-foreground font-mono hidden sm:block">
              ผู้บันทึก : {formEntryUser} ({formDate}) | สถานะ :{" "}
              {isOrderCancelled ? "ยกเลิก" : isReadOnly ? "ส่งของแล้ว" : "ปกติ"}
            </div>

            <div className="flex items-center gap-2">
              {editingOrderNo && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenPrintPreview(editingOrderNo)}
                  className="h-7 text-xs gap-1 border-blue-300 text-blue-700 hover:bg-blue-50"
                >
                  <Printer className="w-3.5 h-3.5" /> พิมพ์เอกสาร
                </Button>
              )}
              {isEditMode && !isReadOnly && editingOrderNo && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={submittingOrder}
                  onClick={handleCancelCurrentOrder}
                  className="h-7 text-xs gap-1 border-rose-300 text-rose-700 hover:bg-rose-50 font-semibold"
                >
                  <XCircle className="w-3.5 h-3.5" /> ขอยกเลิก (F21)
                </Button>
              )}
              {!isReadOnly && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    disabled={submittingOrder}
                    onClick={handleSaveSalesOrder}
                    className="h-7 text-xs px-3 bg-blue-600 hover:bg-blue-700 text-white gap-1 font-medium"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {submittingOrder ? "กำลังบันทึก..." : "บันทึก"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setViewMode("list")}
                    className="h-7 text-xs border-slate-300"
                  >
                    ยกเลิก
                  </Button>
                </>
              )}
              <Button
                type="button"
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

      {/* ── Print Preview Modal (ARM110P) ── */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent
          showClose={false}
          className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-background border shadow-2xl rounded-lg"
        >
          <DialogHeader className="px-4 py-2.5 border-b bg-muted/30 shrink-0">
            <DialogTitle className="text-sm font-semibold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-600" />
                แบบพิมพ์ใบคำสั่งซื้อจากลูกค้าเลขที่:{" "}
                <strong className="font-mono text-blue-700 text-base">
                  {formatDocNo(selectedOrder?.header?.ORDOM1)}
                </strong>
                <Badge variant="outline" className="font-mono text-[10px]">
                  ARM110P
                </Badge>
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1 border-slate-300"
                  onClick={() =>
                    printElement(
                      "printable-area",
                      `ใบคำสั่งซื้อจากลูกค้า - เลขที่ ${formatDocNo(selectedOrder?.header?.ORDOM1)}`
                    )
                  }
                >
                  <Printer className="h-3.5 w-3.5" /> สั่งพิมพ์ (F8)
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => setPrintModalOpen(false)}
                >
                  ปิด (Esc)
                </Button>
              </div>
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-4 bg-slate-100/90 dark:bg-slate-900/90">
            {modalLoading ? (
              <div className="py-20 text-center text-xs text-muted-foreground">
                กำลังโหลดแบบพิมพ์ใบคำสั่งซื้อ...
              </div>
            ) : selectedOrder ? (
              <div
                id="printable-area"
                className="bg-white text-slate-900 p-8 shadow-xl rounded-sm max-w-[210mm] mx-auto text-xs font-sans border border-slate-200"
              >
                <div className="text-center border-b border-slate-400 pb-3 mb-3">
                  <div className="text-base font-bold text-slate-900">
                    บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)
                  </div>
                  <div className="text-[11px] text-slate-600">RAYONG ISUZU SALES CO., LTD.</div>
                  <div className="text-sm font-bold mt-2 underline">
                    ใบคำสั่งซื้อจากลูกค้า / CUSTOMER SALES ORDER (ARM110P)
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 border border-slate-300 p-3 rounded mb-3 bg-slate-50/50">
                  <div className="space-y-1">
                    <div>
                      <span className="inline-block w-24 text-slate-600">เลขที่คำสั่งซื้อ:</span>
                      <strong className="font-mono text-blue-800">{formatDocNo(selectedOrder.header?.ORDOM1)}</strong>
                    </div>
                    <div>
                      <span className="inline-block w-24 text-slate-600">วันที่สั่งซื้อ:</span>
                      <span className="font-mono">{selectedOrder.header?.order_date_formatted}</span>
                    </div>
                    <div>
                      <span className="inline-block w-24 text-slate-600">รหัสลูกค้า:</span>
                      <strong className="font-mono text-red-700">
                        {formatCustomerCodeWithHyphen(selectedOrder.header?.CNOOM1)}
                      </strong>
                    </div>
                    <div>
                      <span className="inline-block w-24 text-slate-600">ชื่อลูกค้า:</span>
                      <strong className="text-slate-900">{selectedOrder.header?.customer_name}</strong>
                    </div>
                    {(selectedOrder.header?.customer_address1 || selectedOrder.header?.customer_address2) && (
                      <div>
                        <span className="inline-block w-24 text-slate-600">ที่อยู่:</span>
                        <span className="text-slate-700">
                          {[selectedOrder.header?.customer_address1, selectedOrder.header?.customer_address2]
                            .filter(Boolean)
                            .join(" ")}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div>
                      <span className="inline-block w-28 text-slate-600">บริษัท / สาขา:</span>
                      <span>99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สนญ.)</span>
                    </div>
                    <div>
                      <span className="inline-block w-28 text-slate-600">แผนกงาน:</span>
                      <span>{selectedOrder.header?.DEPOM1 || "01"}</span>
                    </div>
                    <div>
                      <span className="inline-block w-28 text-slate-600">เงื่อนไขชำระเงิน:</span>
                      <span>
                        {selectedOrder.header?.PTYOM1 === "S" ? "เงินสด (S)" : "เงินเชื่อ (C)"} · เครดิต{" "}
                        {selectedOrder.header?.CRTOM1 ?? 30} วัน
                      </span>
                    </div>
                    {selectedOrder.header?.SEROM1 && (
                      <div>
                        <span className="inline-block w-28 text-slate-600">เลขตัวถัง / รุ่น:</span>
                        <span className="font-mono">
                          {selectedOrder.header?.SEROM1} {selectedOrder.header?.STYOM1 || ""}
                        </span>
                      </div>
                    )}
                    <div>
                      <span className="inline-block w-28 text-slate-600">สถานะใบสั่งขาย:</span>
                      <strong>{selectedOrder.header?.is_cancelled ? "ยกเลิก" : "ปกติ"}</strong>
                    </div>
                  </div>
                </div>

                <div className="border border-slate-300 rounded overflow-hidden mb-3">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-100 border-b border-slate-300">
                      <tr className="h-7 text-[11px] text-slate-700">
                        <th className="py-1 px-2 text-center w-10">ลำดับ</th>
                        <th className="py-1 px-2 font-mono w-28">รหัสสินค้า</th>
                        <th className="py-1 px-2">รายการสินค้า</th>
                        <th className="py-1 px-2 text-center w-14">คลัง</th>
                        <th className="py-1 px-2 text-right w-16">จำนวน</th>
                        <th className="py-1 px-2 text-right w-16">ค้างส่ง</th>
                        <th className="py-1 px-2 text-right w-24">ราคา/หน่วย</th>
                        <th className="py-1 px-2 text-right w-28">จำนวนเงิน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {selectedOrder.items?.map((it: any, i: number) => (
                        <tr key={i} className="h-7">
                          <td className="py-1 px-2 text-center font-mono">{it.seq_no}</td>
                          <td className="py-1 px-2 font-mono font-medium">{it.product_code}</td>
                          <td className="py-1 px-2">{it.product_name}</td>
                          <td className="py-1 px-2 text-center font-mono">{it.warehouse || "W00"}</td>
                          <td className="py-1 px-2 text-right font-mono">{it.order_qty}</td>
                          <td className="py-1 px-2 text-right font-mono">{it.balance_qty}</td>
                          <td className="py-1 px-2 text-right font-mono">{formatCurrency(it.unit_price)}</td>
                          <td className="py-1 px-2 text-right font-mono font-semibold">
                            {formatCurrency(it.total_amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {(selectedOrder.header?.RE1OM1 ||
                  selectedOrder.header?.RE2OM1 ||
                  selectedOrder.header?.RE3OM1) && (
                  <div className="border border-slate-300 p-2.5 rounded mb-3 bg-slate-50/30 text-[11px]">
                    <span className="font-semibold text-slate-600 mr-2">หมายเหตุ:</span>
                    <span>
                      {[
                        selectedOrder.header?.RE1OM1,
                        selectedOrder.header?.RE2OM1,
                        selectedOrder.header?.RE3OM1,
                      ]
                        .filter(Boolean)
                        .join(" / ")}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4 border border-slate-300 p-3 rounded mb-4 bg-slate-50/50">
                  <div>
                    <span className="text-slate-500 text-[11px] block">จำนวนเงินตัวอักษร:</span>
                    <strong className="text-slate-800">( {thaiBahtText(selectedOrder.total_amount)} )</strong>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-600 mr-3">ยอดเงินรวมทั้งสิ้น:</span>
                    <strong className="font-mono text-base text-emerald-800">
                      {formatCurrency(selectedOrder.total_amount)} บาท
                    </strong>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Customer F2 Search Dialog (SFLCNO) ── */}
      <Dialog open={customerLookupOpen} onOpenChange={setCustomerLookupOpen}>
        <DialogContent
          showClose={false}
          className="max-w-3xl max-h-[82vh] flex flex-col p-4 bg-background border shadow-2xl rounded-lg"
        >
          <DialogHeader className="pb-2 border-b shrink-0">
            <DialogTitle className="text-sm font-semibold flex items-center justify-between">
              <span>ค้นหาและเลือกลูกค้า (F2)</span>
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs flex-1 overflow-hidden flex flex-col">
            <Input
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              className="h-7 text-xs bg-background"
              autoFocus
            />
            <div className="border border-border rounded overflow-hidden flex-1 overflow-y-auto">
              <Table>
                <TableHeader className="bg-muted/70 sticky top-0">
                  <TableRow className="h-7 border-b">
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-28 font-mono">รหัสลูกค้า</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px]">ชื่อลูกค้า</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px]">ที่อยู่</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-16 text-right">เครดิต</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingCustomers ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-xs text-muted-foreground">
                        กำลังค้นหาลูกค้า...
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
                          {c.customer_code_formatted || formatCustomerCodeWithHyphen(c.customer_code)}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2 font-medium">{c.customer_name}</TableCell>
                        <TableCell className="h-8 py-1 px-2 text-muted-foreground truncate max-w-[240px]">
                          {c.address || "-"}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2 text-right font-mono">{c.credit_days} วัน</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
          <div className="flex justify-end pt-2 border-t">
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setCustomerLookupOpen(false)}>
              ปิดหน้าต่าง (Esc)
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Frame No. F2 Search Dialog (SFLSER) ── */}
      <Dialog open={frameLookupOpen} onOpenChange={setFrameLookupOpen}>
        <DialogContent
          showClose={false}
          className="max-w-3xl max-h-[80vh] flex flex-col p-4 bg-background border shadow-2xl rounded-lg"
        >
          <DialogHeader className="pb-2 border-b shrink-0">
            <DialogTitle className="text-sm font-semibold flex items-center justify-between">
              <span>ค้นหาเลขตัวถัง / คัสซี และรุ่นรถ (F2)</span>
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs flex-1 overflow-hidden flex flex-col">
            <Input
              value={frameSearch}
              onChange={(e) => setFrameSearch(e.target.value)}
              className="h-7 text-xs bg-background"
              autoFocus
            />
            <div className="border border-border rounded overflow-hidden flex-1 overflow-y-auto">
              <Table>
                <TableHeader className="bg-muted/70 sticky top-0">
                  <TableRow className="h-7 border-b">
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-44 font-mono">เลขตัวถัง (Frame No.)</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-28 font-mono">รุ่น (Model)</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px]">รายละเอียดงาน / ลูกค้า</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingFrames ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-8 text-xs text-muted-foreground">
                        กำลังค้นหาเลขตัวถัง...
                      </TableCell>
                    </TableRow>
                  ) : filteredFrames.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-8 text-xs text-muted-foreground">
                        ไม่พบข้อมูลเลขตัวถังที่ค้นหา
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredFrames.map((f) => (
                      <TableRow
                        key={f.frame_no}
                        className="h-8 border-b hover:bg-muted/50 cursor-pointer"
                        onClick={() => handleSelectFrame(f)}
                      >
                        <TableCell className="h-8 py-1 px-2 font-mono font-bold text-blue-700">
                          {f.frame_no}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2 font-mono font-semibold">
                          {f.model_code || "-"}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2">
                          {f.job_description || f.customer_name || "-"}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
          <div className="flex justify-end pt-2 border-t">
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setFrameLookupOpen(false)}>
              ปิดหน้าต่าง (Esc)
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Generic Code F2 Search Dialog (Salesman, Route, Warehouse, Color, Currency) ── */}
      <Dialog open={codeLookupType !== null} onOpenChange={(open) => !open && setCodeLookupType(null)}>
        <DialogContent
          showClose={false}
          className="max-w-lg max-h-[80vh] flex flex-col p-4 bg-background border shadow-2xl rounded-lg"
        >
          <DialogHeader className="pb-2 border-b shrink-0">
            <DialogTitle className="text-sm font-semibold">
              {codeLookupType === "SALESMAN" && "ค้นหารหัสพนักงานขาย (F2)"}
              {codeLookupType === "ROUTE" && "ค้นหาเส้นทางขนส่ง (F2)"}
              {codeLookupType === "WAREHOUSE" && "ค้นหารหัสคลังสินค้า (F2)"}
              {codeLookupType === "COLOR" && "ค้นหารหัสสี (F2)"}
              {codeLookupType === "CURRENCY" && "ค้นหารหัสสกุลเงิน (F2)"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs flex-1 overflow-hidden flex flex-col">
            <Input
              value={codeLookupSearch}
              onChange={(e) => setCodeLookupSearch(e.target.value)}
              className="h-7 text-xs bg-background"
              autoFocus
            />
            <div className="border border-border rounded overflow-hidden flex-1 overflow-y-auto">
              <Table>
                <TableHeader className="bg-muted/70 sticky top-0">
                  <TableRow className="h-7 border-b">
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-24 font-mono">รหัส</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px]">คำอธิบาย</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeCodeLookupItems.map((item) => (
                    <TableRow
                      key={item.code}
                      className="h-8 border-b hover:bg-muted/50 cursor-pointer"
                      onClick={() => {
                        if (codeLookupType === "SALESMAN") {
                          setFormSalesmanCode(item.code)
                        } else if (codeLookupType === "ROUTE") {
                          setFormRouteCode(item.code)
                        } else if (codeLookupType === "WAREHOUSE") {
                          setFormWarehouse(item.code)
                        } else if (codeLookupType === "CURRENCY") {
                          setFormCurrencyCode(item.code)
                          if (item.val2 && item.val2 > 0) setFormExchangeRate(item.val2)
                        } else if (codeLookupType === "COLOR" && activeColorLineId) {
                          handleUpdateItemLine(activeColorLineId, "color_code", item.code)
                          setActiveColorLineId(null)
                        }
                        setCodeLookupType(null)
                      }}
                    >
                      <TableCell className="h-8 py-1 px-2 font-mono font-bold text-blue-700">
                        {item.code}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2 font-medium">{item.name}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
          <div className="flex justify-end pt-2 border-t">
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setCodeLookupType(null)}>
              ปิดหน้าต่าง (Esc)
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Product F2/F4 Search Dialog (SFLPRD) ── */}
      <Dialog open={productLookupOpen} onOpenChange={setProductLookupOpen}>
        <DialogContent
          showClose={false}
          className="max-w-2xl max-h-[80vh] flex flex-col p-4 bg-background border shadow-2xl rounded-lg"
        >
          <DialogHeader className="pb-2 border-b shrink-0">
            <DialogTitle className="text-sm font-semibold flex items-center justify-between">
              <span>ค้นหาและเลือกสินค้า (F2)</span>
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs flex-1 overflow-hidden flex flex-col">
            <Input
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              className="h-7 text-xs bg-background"
              autoFocus
            />
            <div className="border border-border rounded overflow-hidden flex-1 overflow-y-auto">
              <Table>
                <TableHeader className="bg-muted/70 sticky top-0">
                  <TableRow className="h-7 border-b">
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-28 font-mono">รหัสสินค้า</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px]">ชื่อสินค้า</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-24 text-right">ราคาขาย</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingProducts ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-8 text-xs text-muted-foreground">
                        กำลังค้นหาสินค้า...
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
                        <TableCell className="h-8 py-1 px-2 font-medium">{p.product_name}</TableCell>
                        <TableCell className="h-8 py-1 px-2 text-right font-mono">
                          {formatCurrency(p.unit_price)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
          <div className="flex justify-end pt-2 border-t">
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setProductLookupOpen(false)}>
              ปิดหน้าต่าง (Esc)
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
