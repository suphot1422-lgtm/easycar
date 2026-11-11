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
  fiscal_year?: number
  order_no: number
  order_date: number
  order_date_formatted: string
  etd_date?: number
  etd_date_formatted?: string
  company_code: string
  branch_code: string
  department_code: string | null
  department_name?: string
  salesman_code?: string
  salesman_name?: string
  customer_code: string
  customer_name: string
  product_code: string | null
  product_name: string | null
  total_order_qty: number
  total_order_qty2?: number
  total_balance_qty: number
  total_balance_qty2?: number
  has_editable_line?: boolean
  has_shipped_line?: boolean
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
  is_existing?: boolean
  product_code: string
  product_name: string
  unit1: string
  unit2: string
  cvt_qty: number
  color_code: string
  color_name: string
  warehouse: string
  order_qty: number
  qty2: number
  prod_qty1: number
  prod_qty2: number
  balance_qty: number
  balance_qty2: number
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
  payment_type?: string
}

interface ProductLookupItem {
  product_code: string
  product_name: string
  name_th2?: string
  name_en?: string
  unit: string
  unit2?: string
  cvt_qty?: number
  unit_price: number
  price2?: number
  discount_pct?: number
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

const DEFAULT_COMPANIES: CodeOptionItem[] = [
  { code: "99", name: "บริษัท ระยองอีซูซุเซลส์ จำกัด" },
]

const DEFAULT_BRANCHES: CodeOptionItem[] = [
  { code: "00", name: "สำนักงานใหญ่" },
]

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

function formatOrderNo6(val: number | string | undefined | null): string {
  const s = String(val ?? "").trim()
  if (!s) return "000000"
  return s.padStart(6, "0")
}

function isCompleteOrEmptyDate(val: string): boolean {
  const s = (val || "").trim()
  return s === "" || /^\d{2}\/\d{2}\/\d{2}$/.test(s)
}

function getMonthYearFromDate(ddmmyy: string): string {
  const s = (ddmmyy || "").trim()
  if (/^\d{2}\/\d{2}\/\d{2}$/.test(s)) {
    const [, mm, yy] = s.split("/")
    return `${mm}/${yy}`
  }
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${mm}/${yy}`
}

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

function normalizeLineUnitsAndPrices(line: OrderLineItem, lostPct: number): OrderLineItem {
  if (line.is_locked) return line
  let q1 = Math.max(0, Math.round(Number(line.order_qty) || 0))
  let q2 = Math.max(0, Math.round(Number(line.qty2) || 0))
  const cvt = Math.max(0, Math.round(Number(line.cvt_qty) || 0))
  if (cvt > 1 && q2 >= cvt) {
    q1 += Math.floor(q2 / cvt)
    q2 = q2 % cvt
  } else if (cvt <= 1) {
    q2 = 0
  }

  let up1 = Math.max(0, Number(line.unit_price) || 0)
  let up2 = Math.max(0, Number(line.price2) || 0)
  if (cvt > 1) {
    if (up1 > 0 && up2 === 0) {
      up2 = Math.round((up1 / cvt) * 100) / 100
    } else if (up2 > 0 && up1 === 0) {
      up1 = Math.round(up2 * cvt * 100) / 100
    }
  } else {
    up2 = 0
  }

  const lst = Math.max(0, Number(lostPct) || 0)
  let qp1 = q1
  let qp2 = q2
  if (lst > 0) {
    if (cvt > 1) {
      const totalU2 = q1 * cvt + q2
      const prodTotalU2 = Math.round(totalU2 * (1 + lst / 100))
      qp1 = Math.floor(prodTotalU2 / cvt)
      qp2 = prodTotalU2 % cvt
    } else {
      qp1 = Math.round(q1 * (1 + lst / 100))
      qp2 = 0
    }
  }

  return {
    ...line,
    order_qty: q1,
    qty2: q2,
    prod_qty1: qp1,
    prod_qty2: qp2,
    balance_qty: line.is_existing ? line.balance_qty : q1,
    balance_qty2: line.is_existing ? line.balance_qty2 : q2,
    unit_price: up1,
    unit_price_str: formatPriceInput(up1),
    price2: up2,
    price2_str: formatPriceInput(up2),
  }
}

function makeEmptyLine(seq: number, defaultWhs = "W00"): OrderLineItem {
  return {
    id: `line-${seq}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    seq_no: seq,
    is_existing: false,
    product_code: "",
    product_name: "",
    unit1: "",
    unit2: "",
    cvt_qty: 0,
    color_code: "",
    color_name: "",
    warehouse: defaultWhs,
    order_qty: 1,
    qty2: 0,
    prod_qty1: 1,
    prod_qty2: 0,
    balance_qty: 1,
    balance_qty2: 0,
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
  const [totalSalesAmount, setTotalSalesAmount] = useState<number>(0)
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [departmentFilter, setDepartmentFilter] = useState("ALL")
  const [filterDocCode, setFilterDocCode] = useState("101")
  const [dateFrom, setDateFrom] = useState(getFirstDayOfMonthAS400Date)
  const [dateTo, setDateTo] = useState(getTodayAS400Date)
  const [soStatusFilter, setSoStatusFilter] = useState("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  // Master Lookups
  const [companies, setCompanies] = useState<CodeOptionItem[]>(DEFAULT_COMPANIES)
  const [branches, setBranches] = useState<CodeOptionItem[]>(DEFAULT_BRANCHES)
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

  // ── Screen 2: Full-Width Form Fields ──
  const [editingOrderNo, setEditingOrderNo] = useState<number | null>(null)
  const [editingFiscalYear, setEditingFiscalYear] = useState<number | null>(null)
  const [nextOrderNoPreview, setNextOrderNoPreview] = useState<string>("")
  const [submittingOrder, setSubmittingOrder] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [errorFields, setErrorFields] = useState<Set<string>>(new Set())

  const [formCompanyCode, setFormCompanyCode] = useState("99")
  const [formBranchCode, setFormBranchCode] = useState("00")
  const [formTxnMonth, setFormTxnMonth] = useState(() => getMonthYearFromDate(getTodayAS400Date()))
  const [formDepartmentCode, setFormDepartmentCode] = useState("62")
  const [formDate, setFormDate] = useState(getTodayAS400Date)
  const [formEtdDate, setFormEtdDate] = useState(getTodayAS400Date)
  const [formCustomerCode, setFormCustomerCode] = useState("")
  const [formCustomerName, setFormCustomerName] = useState("")
  const [formCustomerAddress1, setFormCustomerAddress1] = useState("")
  const [formCustomerAddress2, setFormCustomerAddress2] = useState("")
  const [formPaymentType, setFormPaymentType] = useState<"S" | "C">("C")
  const [formCreditDays, setFormCreditDays] = useState(30)
  const [formSalesmanCode, setFormSalesmanCode] = useState("1001")
  const [formFrameNo, setFormFrameNo] = useState("")
  const [formModelCode, setFormModelCode] = useState("")
  const [formJobDescription, setFormJobDescription] = useState("")
  const [formDeliveryMethod, setFormDeliveryMethod] = useState("L")
  const [formRouteCode, setFormRouteCode] = useState("01")
  const [formWarehouse, setFormWarehouse] = useState("W00")
  const [formVatFlag, setFormVatFlag] = useState<"Y" | "N">("Y")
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

  // Generic Code Lookup Modal (Branch, Department, Salesman, Route, Warehouse, Color, Currency)
  const [codeLookupType, setCodeLookupType] = useState<
    "BRANCH" | "DEPARTMENT" | "SALESMAN" | "ROUTE" | "WAREHOUSE" | "COLOR" | "CURRENCY" | null
  >(null)
  const [codeLookupSearch, setCodeLookupSearch] = useState("")
  const [activeColorLineId, setActiveColorLineId] = useState<string | null>(null)

  const clearFieldError = useCallback((field: string) => {
    setErrorFields((prev) => {
      if (!prev.has(field)) return prev
      const next = new Set(prev)
      next.delete(field)
      return next
    })
    setFormError(null)
  }, [])

  // Load ARM110 master lookups from BIKCDE
  useEffect(() => {
    fetch(`/api/v1/general-sales/lookups/arm110-options?company_code=${encodeURIComponent(formCompanyCode || "99")}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return
        if (data.companies?.length > 0) setCompanies(data.companies)
        if (data.branches?.length > 0) setBranches(data.branches)
        if (data.departments?.length > 0) setDepartments(data.departments)
        if (data.account_types?.length > 0) setAccountTypes(data.account_types)
        if (data.salesmen?.length > 0) setSalesmen(data.salesmen)
        if (data.routes?.length > 0) setRoutes(data.routes)
        if (data.warehouses?.length > 0) setWarehouses(data.warehouses)
        if (data.currencies?.length > 0) setCurrencies(data.currencies)
        if (data.colors?.length > 0) setColors(data.colors)
      })
      .catch(() => {})
  }, [formCompanyCode])

  // Derived Names for Display Fields
  const branchNameDisplay = useMemo(() => {
    const code = formBranchCode.trim()
    const found = branches.find((b) => b.code === code)
    return found ? found.name : "สำนักงานใหญ่"
  }, [formBranchCode, branches])

  const departmentNameDisplay = useMemo(() => {
    const code = formDepartmentCode.trim()
    const found = departments.find((d) => d.code === code)
    return found ? found.name : ""
  }, [formDepartmentCode, departments])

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

  // Fetch Sales Orders from API (guarded against partial date typing)
  const fetchOrders = useCallback(async () => {
    if (!isCompleteOrEmptyDate(dateFrom) || !isCompleteOrEmptyDate(dateTo)) {
      return
    }
    setLoading(true)
    setListError(null)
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
      if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลใบคำสั่งซื้อลูกค้าได้")
      const data = await res.json()
      setOrders(data.items || [])
      setTotalSalesAmount(Number(data.total_sales_amount ?? 0))
    } catch (err: any) {
      console.error(err)
      setOrders([])
      setTotalSalesAmount(0)
      setListError(err?.message || "เกิดข้อผิดพลาดในการโหลดรายการใบคำสั่งซื้อลูกค้า")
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
    if (!isCompleteOrEmptyDate(dt) || !dt.trim()) return
    try {
      const url = `/api/v1/general-sales/next-doc-no?company_code=${encodeURIComponent(cmp)}&branch_code=${encodeURIComponent(brn)}&doc_code=101&doc_date=${encodeURIComponent(dt)}`
      const res = await fetch(url)
      if (res.ok) {
        const data = await res.json()
        setNextOrderNoPreview(String(data.next_doc_no_6digit || formatOrderNo6(data.next_doc_no || "")))
      }
    } catch {}
  }, [])

  // Keep Next Doc No preview updated when Company/Branch/OrderDate change in Create mode
  useEffect(() => {
    if (viewMode === "form" && !isEditMode && isCompleteOrEmptyDate(formDate) && formDate.trim()) {
      fetchNextDocNo(formCompanyCode, formBranchCode, formDate)
    }
  }, [viewMode, isEditMode, formCompanyCode, formBranchCode, formDate, fetchNextDocNo])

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
    if (totalSalesAmount > 0) return totalSalesAmount
    return orders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0)
  }, [orders, totalSalesAmount])

  // Open New Sales Order Form (F1)
  const handleOpenNewOrder = async () => {
    const today = getTodayAS400Date()
    const cmp = filterCompany !== "ALL" ? filterCompany : "99"
    const brn = filterBranch !== "ALL" ? filterBranch : "00"
    const dep = departmentFilter !== "ALL" ? departmentFilter : "62"
    setFormError(null)
    setErrorFields(new Set())
    setIsEditMode(false)
    setIsReadOnly(false)
    setIsOrderCancelled(false)
    setEditingOrderNo(null)
    setEditingFiscalYear(null)
    setFormCompanyCode(cmp)
    setFormBranchCode(brn)
    setFormTxnMonth(getMonthYearFromDate(today))
    setFormDepartmentCode(dep)
    setFormDate(today)
    setFormEtdDate(today)
    setFormCustomerCode("")
    setFormCustomerName("")
    setFormCustomerAddress1("")
    setFormCustomerAddress2("")
    setFormPaymentType("C")
    setFormCreditDays(30)
    setFormSalesmanCode("1001")
    setFormFrameNo("")
    setFormModelCode("")
    setFormJobDescription("")
    setFormDeliveryMethod("L")
    setFormRouteCode("01")
    setFormWarehouse("W00")
    setFormVatFlag("Y")
    setFormCurrencyCode("BHT")
    setFormExchangeRate(1.0)
    setFormProductLostPct(0.0)
    setFormRemark1("")
    setFormRemark2("")
    setFormRemark3("")
    setFormEntryUser("Admin")
    setFormItems([makeEmptyLine(1, "W00")])
    setItemSearchText("")
    await fetchNextDocNo(cmp, brn, today)
    setViewMode("form")
  }

  // Open Edit / Read-Only Form from Row (Double-click or Edit button)
  const handleOpenOrderForm = async (orderNo: number, cmpOpt?: string, brnOpt?: string, yarOpt?: number) => {
    setListError(null)
    setFormError(null)
    setErrorFields(new Set())
    try {
      const qs = new URLSearchParams()
      if (cmpOpt && cmpOpt !== "ALL") qs.set("company_code", cmpOpt)
      else if (filterCompany !== "ALL") qs.set("company_code", filterCompany)
      if (brnOpt && brnOpt !== "ALL") qs.set("branch_code", brnOpt)
      else if (filterBranch !== "ALL") qs.set("branch_code", filterBranch)
      if (yarOpt) qs.set("fiscal_year", String(yarOpt))
      const qStr = qs.toString() ? `?${qs.toString()}` : ""

      const res = await fetch(`/api/v1/general-sales/orders/${orderNo}${qStr}`)
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || "ไม่สามารถดึงรายละเอียดใบคำสั่งซื้อลูกค้าได้")
      }
      const data = await res.json()
      const h = data.header || {}
      const canEditOrder = Boolean(data.can_edit)
      const cancelledFlag = Boolean(h.is_cancelled || h.STSOM1 === "I" || h.STSOM1 === "C")

      setIsEditMode(true)
      setIsReadOnly(!canEditOrder)
      setIsOrderCancelled(cancelledFlag)
      setEditingOrderNo(Number(h.ORDOM1 || orderNo))
      setEditingFiscalYear(h.YAROM1 ? Number(h.YAROM1) : null)
      setNextOrderNoPreview(h.order_no_formatted || formatOrderNo6(h.ORDOM1 || orderNo))
      setFormCompanyCode((h.CMPOM1 || "99").trim())
      setFormBranchCode((h.BRNOM1 || "00").trim())
      const ordDateFmt = h.order_date_formatted || getTodayAS400Date()
      setFormTxnMonth(h.txn_month || getMonthYearFromDate(ordDateFmt))
      setFormDepartmentCode((h.DEPOM1 || "62").trim())
      setFormDate(ordDateFmt)
      setFormEtdDate(h.etd_date_formatted || ordDateFmt)
      setFormCustomerCode(formatCustomerCodeWithHyphen(h.CNOOM1))
      setFormCustomerName(h.customer_name || "")
      setFormCustomerAddress1((h.customer_address1 || "").trim())
      setFormCustomerAddress2((h.customer_address2 || "").trim())
      const ptyVal = ((h.PTYOM1 || "C").trim().toUpperCase() === "S" ? "S" : "C") as "S" | "C"
      setFormPaymentType(ptyVal)
      setFormCreditDays(ptyVal === "S" ? 0 : h.CRTOM1 !== undefined && h.CRTOM1 !== null ? Number(h.CRTOM1) : 30)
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
      setFormCurrencyCode((h.CYTOM1 || "BHT").trim() || "BHT")
      setFormExchangeRate(Number(h.CYROM1) || 1.0)
      const lstPct = Number(h.LSTOM1) || 0.0
      setFormProductLostPct(lstPct)
      setFormRemark1((h.RE1OM1 || "").trim())
      setFormRemark2((h.RE2OM1 || "").trim())
      setFormRemark3((h.RE3OM1 || "").trim())
      setFormEntryUser((h.USROM1 || "Admin").trim())

      if (data.items && data.items.length > 0) {
        setFormItems(
          data.items.map((it: any, idx: number) => {
            const oq = Number(it.order_qty) || 0
            const q2 = Number(it.qty2) || 0
            const bq = it.balance_qty !== undefined ? Number(it.balance_qty) : oq
            const bq2 = it.balance_qty2 !== undefined ? Number(it.balance_qty2) : q2
            const up = Number(it.unit_price) || 0
            const up2 = Number(it.price2) || 0
            const rowLocked = !canEditOrder || Boolean(it.is_locked) || bq !== oq || bq2 !== q2
            return {
              id: `line-${idx + 1}-${Date.now()}`,
              seq_no: Number(it.seq_no) || idx + 1,
              is_existing: true,
              product_code: it.product_code || "",
              product_name: it.product_name || "",
              unit1: it.unit1 || it.unit || "",
              unit2: it.unit2 || "",
              cvt_qty: Number(it.cvt_qty) || 0,
              color_code: it.color_code || "",
              color_name: it.color_name || "",
              warehouse: it.warehouse || hdrWhs,
              order_qty: oq,
              qty2: q2,
              prod_qty1: Number(it.prod_qty1 ?? oq) || oq,
              prod_qty2: Number(it.prod_qty2 ?? q2) || q2,
              balance_qty: bq,
              balance_qty2: bq2,
              unit_price: up,
              unit_price_str: formatPriceInput(up),
              price2: up2,
              price2_str: formatPriceInput(up2),
              discount_pct: Number(it.discount_pct) || 0,
              note: it.ref_note1 || "",
              status: it.status || "A",
              is_locked: rowLocked,
            }
          })
        )
      } else {
        setFormItems([makeEmptyLine(1, hdrWhs)])
      }
      setItemSearchText("")
      setSelectedOrder(data)
      setViewMode("form")
    } catch (e: any) {
      console.error(e)
      setListError(e?.message || "ไม่สามารถดึงรายละเอียดใบคำสั่งซื้อลูกค้าได้")
    }
  }

  // Open Print Preview Modal
  const handleOpenPrintPreview = async (orderNo: number, cmpOpt?: string, brnOpt?: string, yarOpt?: number) => {
    setModalLoading(true)
    setPrintModalOpen(true)
    try {
      const qs = new URLSearchParams()
      if (cmpOpt && cmpOpt !== "ALL") qs.set("company_code", cmpOpt)
      else if (formCompanyCode) qs.set("company_code", formCompanyCode)
      if (brnOpt && brnOpt !== "ALL") qs.set("branch_code", brnOpt)
      else if (formBranchCode) qs.set("branch_code", formBranchCode)
      if (yarOpt) qs.set("fiscal_year", String(yarOpt))
      const qStr = qs.toString() ? `?${qs.toString()}` : ""
      const res = await fetch(`/api/v1/general-sales/orders/${orderNo}${qStr}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลสำหรับพิมพ์ใบสั่งขายได้")
      const data = await res.json()
      setSelectedOrder(data)
    } catch (err) {
      console.error(err)
      setSelectedOrder(null)
    } finally {
      setModalLoading(false)
    }
  }

  // Customer Lookup (F2)
  const handleOpenCustomerLookup = async () => {
    if (isReadOnly) return
    setCustomerLookupOpen(true)
    setLoadingCustomers(true)
    try {
      const res = await fetch(
        `/api/v1/general-sales/lookups/customers?company_code=${encodeURIComponent(formCompanyCode)}&department_code=${encodeURIComponent(formDepartmentCode)}&limit=200`
      )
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

  const applyCustomerMatch = useCallback(
    (c: CustomerLookupItem) => {
      clearFieldError("customer_code")
      setFormCustomerCode(c.customer_code_formatted || formatCustomerCodeWithHyphen(c.customer_code))
      setFormCustomerName(c.customer_name)
      setFormCustomerAddress1(c.address1 || c.address || "")
      setFormCustomerAddress2(c.address2 || "")
      const pty = (c.payment_type === "S" ? "S" : "C") as "S" | "C"
      setFormPaymentType(pty)
      const crDays = pty === "S" ? 0 : c.credit_days !== undefined && c.credit_days > 0 ? c.credit_days : 30
      setFormCreditDays(crDays)
      if (c.salesman_code) setFormSalesmanCode(c.salesman_code)
      if (c.delivery_method) setFormDeliveryMethod(c.delivery_method)
      if (c.route_code) setFormRouteCode(c.route_code.padStart(2, "0"))
      if (c.currency_code) setFormCurrencyCode(c.currency_code)
    },
    [clearFieldError]
  )

  const handleSelectCustomer = (c: CustomerLookupItem) => {
    applyCustomerMatch(c)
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
      const res = await fetch(
        `/api/v1/general-sales/lookups/customers?search=${encodeURIComponent(cleanCode)}&company_code=${encodeURIComponent(formCompanyCode)}&department_code=${encodeURIComponent(formDepartmentCode)}&limit=10`
      )
      if (res.ok) {
        const data: CustomerLookupItem[] = await res.json()
        const exact = data?.find(
          (item) =>
            normalizeCustomerCode(item.customer_code) === cleanCode ||
            (item.customer_code_formatted || "").toUpperCase() === rawCode.toUpperCase()
        )
        if (exact) {
          applyCustomerMatch(exact)
        } else {
          setFormCustomerName("")
          setFormCustomerAddress1("")
          setFormCustomerAddress2("")
          setErrorFields((prev) => new Set(prev).add("customer_code"))
          setFormError(`ไม่พบรหัสลูกค้า ${rawCode} ในระบบ กรุณากด F2 เพื่อค้นหารหัสลูกค้า`)
        }
      }
    } catch (e) {
      console.error(e)
    }
  }

  // Refresh department-specific credit days when department changes on an active customer
  const handleDepartmentChange = async (newDep: string) => {
    const cleanDep = newDep.trim().slice(0, 2)
    setFormDepartmentCode(cleanDep)
    clearFieldError("department_code")
    const cleanCust = normalizeCustomerCode(formCustomerCode)
    if (!cleanCust || isReadOnly) return
    try {
      const res = await fetch(
        `/api/v1/general-sales/lookups/customers?search=${encodeURIComponent(cleanCust)}&company_code=${encodeURIComponent(formCompanyCode)}&department_code=${encodeURIComponent(cleanDep)}&limit=5`
      )
      if (res.ok) {
        const data: CustomerLookupItem[] = await res.json()
        const exact = data?.find((item) => normalizeCustomerCode(item.customer_code) === cleanCust)
        if (exact && formPaymentType === "C") {
          setFormCreditDays(exact.credit_days > 0 ? exact.credit_days : 30)
        }
      }
    } catch {}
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

  // Product Lookup (F2 — SFLPRD)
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
    clearFieldError(`line_prd_${activeItemLineId}`)
    clearFieldError("items")
    const up = Number(p.unit_price) || 0
    const up2 = Number(p.price2) || 0
    const cvt = Number(p.cvt_qty) || 0
    const disc = Number(p.discount_pct) || 0
    setFormItems((prev) =>
      prev.map((item) => {
        if (item.id === activeItemLineId && !item.is_locked) {
          return normalizeLineUnitsAndPrices(
            {
              ...item,
              product_code: p.product_code,
              product_name: p.product_name,
              unit1: p.unit || "",
              unit2: p.unit2 || "",
              cvt_qty: cvt,
              warehouse: formWarehouse || p.warehouse || "W00",
              unit_price: up,
              unit_price_str: formatPriceInput(up),
              price2: up2,
              price2_str: formatPriceInput(up2),
              discount_pct: disc > 0 ? disc : item.discount_pct,
            },
            formProductLostPct
          )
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
      const res = await fetch(`/api/v1/general-sales/lookups/products?search=${encodeURIComponent(c)}&limit=10`)
      if (res.ok) {
        const data: ProductLookupItem[] = await res.json()
        const exact = data?.find((p) => p.product_code.toUpperCase() === c.toUpperCase())
        if (exact) {
          clearFieldError(`line_prd_${lineId}`)
          clearFieldError("items")
          setFormItems((prev) =>
            prev.map((item) => {
              if (item.id === lineId && !item.is_locked) {
                const up = exact.unit_price > 0 ? exact.unit_price : item.unit_price
                const up2 = (exact.price2 || 0) > 0 ? Number(exact.price2) : item.price2
                return normalizeLineUnitsAndPrices(
                  {
                    ...item,
                    product_code: exact.product_code,
                    product_name: exact.product_name,
                    unit1: exact.unit || "",
                    unit2: exact.unit2 || "",
                    cvt_qty: Number(exact.cvt_qty) || 0,
                    warehouse: item.warehouse || formWarehouse || exact.warehouse || "W00",
                    unit_price: up,
                    unit_price_str: formatPriceInput(up),
                    price2: up2,
                    price2_str: formatPriceInput(up2),
                  },
                  formProductLostPct
                )
              }
              return item
            })
          )
        } else {
          setErrorFields((prev) => new Set(prev).add(`line_prd_${lineId}`))
          setFormError(`ไม่พบรหัสสินค้า ${c} ในระบบ กรุณากด F2 เพื่อค้นหารหัสสินค้า`)
        }
      }
    } catch (e) {
      console.error(e)
    }
  }

  const handleNormalizeLine = useCallback(
    (lineId: string) => {
      if (isReadOnly) return
      setFormItems((prev) =>
        prev.map((it) => (it.id === lineId && !it.is_locked ? normalizeLineUnitsAndPrices(it, formProductLostPct) : it))
      )
    },
    [isReadOnly, formProductLostPct]
  )

  useEffect(() => {
    if (viewMode !== "form" || isReadOnly) return
    setFormItems((prev) =>
      prev.map((it) => (it.is_locked ? it : normalizeLineUnitsAndPrices(it, formProductLostPct)))
    )
  }, [formProductLostPct, viewMode, isReadOnly])

  const handleAddLineItem = () => {
    if (isReadOnly) return
    if (formItems.length >= 50) {
      setFormError("รายการสินค้าต่อ 1 ใบคำสั่งซื้อระบุได้สูงสุดไม่เกิน 50 รายการ")
      return
    }
    const maxSeq = formItems.reduce((m, x) => Math.max(m, x.seq_no), 0)
    setFormItems((prev) => [...prev, makeEmptyLine(maxSeq + 1, formWarehouse || "W00")])
  }

  const handleRemoveLineItem = (id: string) => {
    if (isReadOnly) return
    const target = formItems.find((x) => x.id === id)
    if (!target || target.is_locked) return
    if (formItems.length <= 1) {
      setFormItems([makeEmptyLine(1, formWarehouse || "W00")])
      return
    }
    setFormItems((prev) => {
      const remaining = prev.filter((item) => item.id !== id)
      let nextUnlockedSeq = 1
      const lockedSeqs = new Set(remaining.filter((r) => r.is_locked).map((r) => r.seq_no))
      return remaining.map((item) => {
        if (item.is_locked) return item
        while (lockedSeqs.has(nextUnlockedSeq)) nextUnlockedSeq += 1
        const assigned = nextUnlockedSeq
        nextUnlockedSeq += 1
        return { ...item, seq_no: assigned }
      })
    })
  }

  const handleUpdateItemLine = (id: string, field: keyof OrderLineItem, value: any, priceStr?: string) => {
    if (isReadOnly) return
    clearFieldError("items")
    clearFieldError(`line_prd_${id}`)
    clearFieldError(`line_qty_${id}`)
    setFormItems((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          if (item.is_locked) return item
          const next = { ...item, [field]: value }
          if (field === "color_code") {
            const colCode = String(value || "").trim().toUpperCase()
            const foundCol = colors.find((c) => c.code.toUpperCase() === colCode)
            next.color_name = foundCol ? foundCol.name : ""
          }
          if (field === "order_qty" && !next.is_existing) {
            next.balance_qty = Number(value) || 0
          }
          if (field === "qty2" && !next.is_existing) {
            next.balance_qty2 = Number(value) || 0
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

  // Form Totals (SCRN08: Qty #1/#2, Prod Qty #1/#2, Currency Subtotal, Discount, VAT 7%/0%, Net Total)
  const calculatedTotals = useMemo(() => {
    let grossCurrencySum = 0
    let discountCurrencyTotal = 0
    let totalOrderQty1 = 0
    let totalOrderQty2 = 0
    let totalProdQty1 = 0
    let totalProdQty2 = 0
    const rate = Number(formExchangeRate) > 0 ? Number(formExchangeRate) : 1.0

    formItems
      .filter((it) => it.product_code.trim() && (it.status || "A") !== "I")
      .forEach((it) => {
        const q1 = Number(it.order_qty) || 0
        const q2 = Number(it.qty2) || 0
        totalOrderQty1 += q1
        totalOrderQty2 += q2
        totalProdQty1 += Number(it.prod_qty1 ?? q1) || q1
        totalProdQty2 += Number(it.prod_qty2 ?? q2) || q2

        const gross1 = q1 * (Number(it.unit_price) || 0)
        const gross2 = q2 * (Number(it.price2) || 0)
        const lineGrossCurr = gross1 + gross2
        const lineDiscCurr = lineGrossCurr * ((Number(it.discount_pct) || 0) / 100)
        grossCurrencySum += lineGrossCurr
        discountCurrencyTotal += lineDiscCurr
      })

    const currencySubtotal = Math.max(0, Math.round((grossCurrencySum - discountCurrencyTotal) * 100) / 100)
    const discountTotal = Math.round(discountCurrencyTotal * rate * 100) / 100
    const beforeVat = Math.max(0, Math.round(currencySubtotal * rate * 100) / 100)

    if (formVatFlag === "N") {
      return {
        totalOrderQty1,
        totalOrderQty2,
        totalProdQty1,
        totalProdQty2,
        currencySubtotal,
        beforeVat,
        discountTotal,
        vat: 0,
        grandTotal: beforeVat,
      }
    }
    const vat = Math.round(beforeVat * 0.07 * 100) / 100
    const grandTotal = Math.round((beforeVat + vat) * 100) / 100
    return {
      totalOrderQty1,
      totalOrderQty2,
      totalProdQty1,
      totalProdQty2,
      currencySubtotal,
      beforeVat,
      discountTotal,
      vat,
      grandTotal,
    }
  }, [formItems, formVatFlag, formExchangeRate])

  // Save Order (POST or PUT) with Inline Soft-Red Validation
  const handleSaveSalesOrder = async () => {
    if (isReadOnly) return
    setFormError(null)
    const errs = new Set<string>()

    if (!isCompleteOrEmptyDate(formDate) || !formDate.trim()) {
      errs.add("order_date")
      setErrorFields(errs)
      setFormError("กรุณาระบุวันที่ใบสั่งขายให้ถูกต้อง (วว/ดด/ปป)")
      return
    }

    const expectedMonth = getMonthYearFromDate(formDate)
    if (formTxnMonth.trim() && formTxnMonth.trim() !== expectedMonth) {
      errs.add("txn_month")
      errs.add("order_date")
      setErrorFields(errs)
      setFormError(`ประจำเดือน (${formTxnMonth.trim()}) ไม่ตรงกับเดือนของวันที่ใบสั่งขาย (${expectedMonth})`)
      return
    }

    if (!isCompleteOrEmptyDate(formEtdDate) || !formEtdDate.trim()) {
      errs.add("etd_date")
      setErrorFields(errs)
      setFormError("กรุณาระบุกำหนดส่งสินค้าให้ถูกต้อง (วว/ดด/ปป)")
      return
    }

    const cleanCustCode = normalizeCustomerCode(formCustomerCode)
    if (!cleanCustCode) {
      errs.add("customer_code")
      setErrorFields(errs)
      setFormError("กรุณาระบุรหัสลูกค้า หรือกดปุ่ม F2 เพื่อค้นหารหัสลูกค้า")
      return
    }

    if (formPaymentType === "C") {
      const cr = Number(formCreditDays) || 0
      if (cr <= 0 || cr > 365) {
        errs.add("credit_days")
        setErrorFields(errs)
        setFormError("กรณีขายเชื่อ กรุณาระบุจำนวนวันเครดิตระหว่าง 1 ถึง 365 วัน")
        return
      }
    }

    const lstVal = Number(formProductLostPct) || 0
    if (lstVal < 0 || lstVal >= 100) {
      errs.add("product_lost_pct")
      setErrorFields(errs)
      setFormError("อัตราเผื่อสูญเสีย (%) ต้องอยู่ระหว่าง 0.00 ถึง 99.99")
      return
    }

    const nonEmptyLines = formItems.filter((it) => it.product_code.trim())
    const activeLines = nonEmptyLines.filter((it) => (it.status || "A") !== "I")
    if (activeLines.length === 0) {
      errs.add("items")
      if (formItems[0]) errs.add(`line_prd_${formItems[0].id}`)
      setErrorFields(errs)
      setFormError("กรุณาระบุรายการสินค้าในใบสั่งขายอย่างน้อย 1 รายการ")
      return
    }

    for (const ln of activeLines) {
      if ((Number(ln.order_qty) || 0) <= 0 && (Number(ln.qty2) || 0) <= 0) {
        errs.add(`line_qty_${ln.id}`)
        setErrorFields(errs)
        setFormError(`รายการลำดับที่ ${ln.seq_no} (${ln.product_code}) ต้องระบุจำนวนสั่งขายมากกว่า 0`)
        return
      }
    }

    setErrorFields(new Set())
    setSubmittingOrder(true)
    try {
      const normalizedLines = nonEmptyLines.map((it) =>
        it.is_locked ? it : normalizeLineUnitsAndPrices(it, lstVal)
      )
      const payload = {
        txn_month: formTxnMonth.trim() || expectedMonth,
        order_date: formDate,
        etd_date: formEtdDate || formDate,
        eta_date: formEtdDate || formDate,
        company_code: formCompanyCode,
        branch_code: formBranchCode,
        department_code: formDepartmentCode,
        customer_code: cleanCustCode,
        payment_type: formPaymentType,
        credit_days: formPaymentType === "S" ? 0 : Number(formCreditDays) || 30,
        salesman_code: formSalesmanCode.trim() || "1001",
        frame_no: formFrameNo.trim() || undefined,
        model_code: formModelCode.trim() || undefined,
        job_description: formJobDescription.trim() || undefined,
        delivery_method: formDeliveryMethod,
        route_code: formRouteCode.trim() || "01",
        warehouse: formWarehouse.trim() || "W00",
        partial_shipment: formVatFlag,
        vat_flag: formVatFlag,
        vat_included: formVatFlag === "N" ? "N" : "E",
        currency_code: formCurrencyCode.trim() || "BHT",
        exchange_rate: Number(formExchangeRate) || 1.0,
        product_lost_pct: lstVal,
        reference_note: formRemark1.trim() || undefined,
        remark1: formRemark1.trim() || undefined,
        remark2: formRemark2.trim() || undefined,
        remark3: formRemark3.trim() || undefined,
        items: normalizedLines.map((it) => ({
          seq_no: it.is_existing ? it.seq_no : undefined,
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
        throw new Error(errData.detail || "ไม่สามารถบันทึกใบคำสั่งซื้อลูกค้าได้")
      }

      const resData = await res.json()
      const savedNo = editingOrderNo || resData.order_no
      await fetchOrders()
      setViewMode("list")
      if (savedNo) {
        await handleOpenPrintPreview(Number(savedNo), formCompanyCode, formBranchCode, editingFiscalYear || undefined)
      }
    } catch (err: any) {
      console.error(err)
      setFormError(err?.message || "เกิดข้อผิดพลาดในการบันทึกใบคำสั่งซื้อลูกค้า")
    } finally {
      setSubmittingOrder(false)
    }
  }

  // Keyboard navigation & Function Keys (F1, F2, F3, F5, F12)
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
      if (e.key === "F12" || e.key === "Escape") {
        if (customerLookupOpen) {
          e.preventDefault()
          setCustomerLookupOpen(false)
        } else if (productLookupOpen) {
          e.preventDefault()
          setProductLookupOpen(false)
        } else if (frameLookupOpen) {
          e.preventDefault()
          setFrameLookupOpen(false)
        } else if (codeLookupType) {
          e.preventDefault()
          setCodeLookupType(null)
        } else if (printModalOpen) {
          e.preventDefault()
          setPrintModalOpen(false)
        } else if (viewMode === "form") {
          e.preventDefault()
          setViewMode("list")
        }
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
        if ((e.key === "F2" || e.key === "F4") && !isReadOnly) {
          e.preventDefault()
          handleOpenCustomerLookup()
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
          handleOpenOrderForm(
            selectedOrderRow.order_no,
            selectedOrderRow.company_code,
            selectedOrderRow.branch_code,
            selectedOrderRow.fiscal_year
          )
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    viewMode,
    isReadOnly,
    customerLookupOpen,
    productLookupOpen,
    frameLookupOpen,
    codeLookupType,
    printModalOpen,
    paginatedOrders,
    selectedOrderRow,
    fetchOrders,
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
        p.product_name.toLowerCase().includes(q) ||
        (p.name_en || "").toLowerCase().includes(q)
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
    if (codeLookupType === "BRANCH") list = branches
    else if (codeLookupType === "DEPARTMENT") list = departments
    else if (codeLookupType === "SALESMAN") list = salesmen
    else if (codeLookupType === "ROUTE") list = routes
    else if (codeLookupType === "WAREHOUSE") list = warehouses
    else if (codeLookupType === "COLOR") list = colors
    else if (codeLookupType === "CURRENCY") list = currencies
    if (!codeLookupSearch.trim()) return list
    const q = codeLookupSearch.trim().toLowerCase()
    return list.filter(
      (x) => x.code.toLowerCase().includes(q) || x.name.toLowerCase().includes(q)
    )
  }, [codeLookupType, codeLookupSearch, branches, departments, salesmen, routes, warehouses, colors, currencies])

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
    <div className="flex flex-col h-full bg-background text-slate-800 dark:text-slate-200 overflow-hidden select-none">
      {/* ========================================================================= */}
      {/* SCREEN 1: หน้ารายการใบคำสั่งซื้อลูกค้า                                       */}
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
                    ใบคำสั่งซื้อลูกค้า
                  </span>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{orders.length}</strong> รายการ · ยอดรวมสะสม{" "}
                  <strong className="font-mono text-foreground">{formatCurrency(totalNetAmount)}</strong> บาท
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={fetchOrders}
                className="h-7 px-2.5 text-xs gap-1"
              >
                <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
                รีเฟรช (F5)
              </Button>
            </div>
          </div>

          {/* 2-Row Filter Bar */}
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
                  {companies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                  <option value="ALL">ทุกบริษัท</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">สาขา</span>
                <select
                  value={filterBranch}
                  onChange={(e) => setFilterBranch(e.target.value)}
                  className="flex-1 h-7 bg-background border border-border rounded px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-red-500"
                >
                  {branches.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                  <option value="ALL">ทุกสาขา</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">แผนก</span>
                <select
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  className="flex-1 h-7 bg-background border border-border rounded px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-red-500"
                >
                  <option value="ALL">ทุกแผนก</option>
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
                  <option value="101">101 — ใบคำสั่งซื้อลูกค้า</option>
                </select>
              </div>
            </div>

            {/* Row 2: ช่วงระหว่างวันที่, สถานะใบสั่งขาย, ค้นหาเลขที่ใบสั่งขาย/ลูกค้า */}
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
                <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs shrink-0">
                  สถานะใบสั่งขาย
                </span>
                <select
                  value={soStatusFilter}
                  onChange={(e) => setSoStatusFilter(e.target.value)}
                  className="h-7 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold cursor-pointer shadow-xs"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="EDITABLE">แก้ไขได้</option>
                  <option value="OUTSTANDING">ค้างส่ง</option>
                  <option value="APPROVED">อนุมัติรอส่ง</option>
                  <option value="PARTIAL">ส่งบางส่วน</option>
                  <option value="DELIVERED">ส่งของแล้ว</option>
                  <option value="CANCELLED">ยกเลิก</option>
                </select>
              </div>

              <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                <span className="font-medium text-muted-foreground shrink-0">เลขที่ใบสั่งขาย / ลูกค้า</span>
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") fetchOrders()
                    }}
                    maxLength={30}
                    className="h-7 pl-8 text-xs bg-background"
                  />
                </div>
                <Button
                  size="sm"
                  onClick={fetchOrders}
                  className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium"
                >
                  ค้นหา
                </Button>
              </div>
            </div>

            {listError && (
              <div className="mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{listError}</span>
              </div>
            )}
          </div>

          {/* Subfile Table Container (10 Rows Per Page) */}
          <div className="flex-1 overflow-auto min-h-0">
            <Table className="text-xs border-collapse">
              <TableHeader className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-800/95 backdrop-blur-xs border-b">
                <TableRow className="h-8 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-semibold text-slate-700 dark:text-slate-300">#</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-slate-700 dark:text-slate-300">สถานะ</TableHead>
                  <TableHead className="w-24 text-center font-semibold text-slate-700 dark:text-slate-300">เลขที่ใบสั่งขาย</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-slate-700 dark:text-slate-300">วันที่</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-slate-700 dark:text-slate-300">กำหนดส่ง</TableHead>
                  <TableHead className="w-32 font-semibold text-slate-700 dark:text-slate-300">แผนก</TableHead>
                  <TableHead className="font-semibold text-slate-700 dark:text-slate-300">รหัสลูกค้า / ชื่อลูกค้า</TableHead>
                  <TableHead className="w-28 font-semibold text-slate-700 dark:text-slate-300">พนักงานขาย</TableHead>
                  <TableHead className="w-16 text-center font-semibold text-slate-700 dark:text-slate-300">เครดิต</TableHead>
                  <TableHead className="w-24 text-center font-semibold text-slate-700 dark:text-slate-300">สถานะส่งของ</TableHead>
                  <TableHead className="w-28 text-right font-semibold text-slate-700 dark:text-slate-300">ก่อนภาษี</TableHead>
                  <TableHead className="w-28 text-right font-semibold text-slate-700 dark:text-slate-300">รวมสุทธิ</TableHead>
                  <TableHead className="w-28 text-center font-semibold text-slate-700 dark:text-slate-300">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={13} className="text-center py-16 text-xs text-muted-foreground">
                      <RefreshCw className="h-4 w-4 animate-spin inline-block mr-1.5" />
                      กำลังโหลดข้อมูลใบคำสั่งซื้อลูกค้า...
                    </TableCell>
                  </TableRow>
                ) : paginatedOrders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={13} className="text-center py-16 text-xs text-muted-foreground">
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
                        key={`${ord.company_code}-${ord.branch_code}-${ord.fiscal_year || 26}-${ord.order_no}`}
                        onClick={() => setSelectedRowIndex(idx)}
                        onDoubleClick={() =>
                          handleOpenOrderForm(ord.order_no, ord.company_code, ord.branch_code, ord.fiscal_year)
                        }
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

                        <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400 whitespace-nowrap">
                          {formatOrderNo6(ord.order_no)}
                        </TableCell>

                        <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {ord.order_date_formatted || "-"}
                        </TableCell>

                        <TableCell className="text-center font-mono text-slate-500 whitespace-nowrap">
                          {ord.etd_date_formatted || ord.order_date_formatted || "-"}
                        </TableCell>

                        <TableCell className="truncate max-w-[140px] text-slate-700 dark:text-slate-300">
                          {ord.department_code ? (
                            <span>
                              <strong className="font-mono">{ord.department_code}</strong>
                              {ord.department_name ? ` — ${ord.department_name}` : ""}
                            </span>
                          ) : (
                            "-"
                          )}
                        </TableCell>

                        <TableCell className="py-1">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[280px]">
                            <span className="font-mono text-slate-600 dark:text-slate-400 mr-1.5">
                              {formatCustomerCodeWithHyphen(ord.customer_code)}
                            </span>
                            {ord.customer_name}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono truncate max-w-[280px]">
                            {ord.product_code || "-"} (สั่ง {ord.total_order_qty} / ค้างส่ง {ord.total_balance_qty})
                          </div>
                        </TableCell>

                        <TableCell className="truncate max-w-[120px] text-slate-700 dark:text-slate-300">
                          {ord.salesman_code ? (
                            <span>
                              <strong className="font-mono">{ord.salesman_code}</strong>
                              {ord.salesman_name ? ` — ${ord.salesman_name}` : ""}
                            </span>
                          ) : (
                            "-"
                          )}
                        </TableCell>

                        <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {ord.payment_type === "S" ? "เงินสด" : `${ord.credit_days ?? 30} วัน`}
                        </TableCell>

                        <TableCell className="text-center whitespace-nowrap">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded text-[10px] font-semibold border",
                              ord.so_status_label === "ส่งของแล้ว"
                                ? "bg-slate-100 text-slate-700 border-slate-300"
                                : ord.so_status_label === "ส่งบางส่วน"
                                ? "bg-indigo-50 text-indigo-700 border-indigo-200"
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

                        <TableCell className="text-right font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {formatCurrency(beforeVat)}
                        </TableCell>

                        <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatCurrency(afterVat)}
                        </TableCell>

                        <TableCell className="text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenOrderForm(
                                  ord.order_no,
                                  ord.company_code,
                                  ord.branch_code,
                                  ord.fiscal_year
                                )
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
                                handleOpenPrintPreview(
                                  ord.order_no,
                                  ord.company_code,
                                  ord.branch_code,
                                  ord.fiscal_year
                                )
                              }}
                              className="h-6 w-6 p-0 text-slate-600 hover:text-blue-700"
                              title="พิมพ์ใบคำสั่งซื้อลูกค้า"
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
                ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล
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
                <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้ารายการ (F12)
              </Button>
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isReadOnly
                  ? `รายละเอียดใบคำสั่งซื้อลูกค้า เลขที่ ${formatOrderNo6(editingOrderNo || nextOrderNoPreview)}`
                  : isEditMode && editingOrderNo
                  ? `แก้ไขใบคำสั่งซื้อลูกค้า เลขที่ ${formatOrderNo6(editingOrderNo)}`
                  : "บันทึกใบคำสั่งซื้อลูกค้าใหม่"}
              </span>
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
                  onClick={() =>
                    handleOpenPrintPreview(
                      editingOrderNo,
                      formCompanyCode,
                      formBranchCode,
                      editingFiscalYear || undefined
                    )
                  }
                  className="h-7 text-xs gap-1 border-blue-300 text-blue-700 hover:bg-blue-50"
                >
                  <Printer className="w-3.5 h-3.5" /> พิมพ์ใบสั่งขาย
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

          {/* Card 1: ข้อมูลหัวเอกสารและเงื่อนไขการสั่งขาย */}
          <div className="px-3 sm:px-4 pt-2 pb-1 shrink-0">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs p-2.5 space-y-2 text-xs">
              <div className="flex items-center justify-between pb-1 border-b border-slate-200 dark:border-slate-800">
                <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-blue-600" />
                  <span>1. ข้อมูลหัวเอกสารและเงื่อนไขการสั่งขาย</span>
                </div>
                <div className="flex items-center gap-2">
                  {!isEditMode && nextOrderNoPreview && (
                    <Badge
                      variant="outline"
                      className="text-[11px] font-mono text-emerald-700 border-emerald-300 bg-emerald-50/70"
                    >
                      เลขถัดไป: {formatOrderNo6(nextOrderNoPreview)}
                    </Badge>
                  )}
                  <Badge
                    variant="outline"
                    className="text-[11px] font-mono text-blue-600 border-blue-300 bg-blue-50/50"
                  >
                    101 — ใบคำสั่งซื้อลูกค้า
                  </Badge>
                </div>
              </div>

              {/* Row 1: บริษัท, สาขา, ประจำเดือน, แผนก, ประเภทการขาย, เลขที่ใบสั่งขาย, วันที่ใบสั่งขาย */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">บริษัท</label>
                  <select
                    value={formCompanyCode}
                    disabled={isEditMode || isReadOnly}
                    onChange={(e) => setFormCompanyCode(e.target.value)}
                    className={cn(
                      "h-7 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs disabled:opacity-100",
                      (isEditMode || isReadOnly) &&
                        "bg-slate-50 cursor-not-allowed text-red-700 dark:text-red-400 font-bold"
                    )}
                  >
                    {companies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <div className="flex items-center justify-between">
                    <label className="font-medium text-slate-600 dark:text-slate-400">สาขา</label>
                    {!isEditMode && !isReadOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          setCodeLookupSearch("")
                          setCodeLookupType("BRANCH")
                        }}
                        className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                      >
                        ค้นหา (F2)
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <Input
                      maxLength={2}
                      disabled={isEditMode || isReadOnly}
                      value={formBranchCode}
                      onChange={(e) => setFormBranchCode(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if ((e.key === "F2" || e.key === "F4") && !isEditMode && !isReadOnly) {
                          e.preventDefault()
                          setCodeLookupSearch("")
                          setCodeLookupType("BRANCH")
                        }
                      }}
                      className={cn(
                        "h-7 w-12 text-xs font-mono font-bold text-center uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
                        (isEditMode || isReadOnly) &&
                          "text-red-700 dark:text-red-400 bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      )}
                    />
                    <Input
                      disabled
                      value={branchNameDisplay}
                      className="h-7 flex-1 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                </div>

                <div className="md:col-span-1 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">ประจำเดือน</label>
                  <Input
                    maxLength={5}
                    disabled={isEditMode || isReadOnly}
                    value={formTxnMonth}
                    onChange={(e) => {
                      clearFieldError("txn_month")
                      setFormTxnMonth(e.target.value)
                    }}
                    className={cn(
                      "h-7 text-xs font-mono font-bold text-center bg-white dark:bg-slate-800 disabled:opacity-100",
                      (isEditMode || isReadOnly) &&
                        "text-red-700 dark:text-red-400 bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                      errorFields.has("txn_month") &&
                        "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                    )}
                  />
                </div>

                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <div className="flex items-center justify-between">
                    <label className="font-medium text-slate-600 dark:text-slate-400">แผนก</label>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          setCodeLookupSearch("")
                          setCodeLookupType("DEPARTMENT")
                        }}
                        className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                      >
                        ค้นหา (F2)
                      </button>
                    )}
                  </div>
                  <select
                    value={formDepartmentCode}
                    disabled={isReadOnly}
                    onChange={(e) => handleDepartmentChange(e.target.value)}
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

                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">ประเภทการขาย</label>
                  <Input
                    disabled
                    value={accountTypeDisplay}
                    className="h-7 text-xs font-bold bg-slate-50 dark:bg-slate-800 text-red-700 dark:text-red-400 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div className="md:col-span-1 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">เลขที่ใบสั่งขาย</label>
                  <Input
                    disabled
                    value={
                      isEditMode && editingOrderNo
                        ? formatOrderNo6(editingOrderNo)
                        : "(รันเลขอัตโนมัติ)"
                    }
                    className="h-7 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 border-slate-300 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">วันที่ใบสั่งขาย</label>
                  <AS400DatePicker
                    value={formDate}
                    disabled={isReadOnly}
                    onChange={(v) => {
                      clearFieldError("order_date")
                      clearFieldError("txn_month")
                      setFormDate(v)
                      if (/^\d{2}\/\d{2}\/\d{2}$/.test(v.trim())) {
                        setFormTxnMonth(getMonthYearFromDate(v))
                        if (!isEditMode) fetchNextDocNo(formCompanyCode, formBranchCode, v)
                      }
                    }}
                    className={cn(
                      "text-xs",
                      errorFields.has("order_date") &&
                        "[&_input]:!bg-rose-50 dark:[&_input]:!bg-rose-950/50 [&_input]:!border-rose-400 [&_input]:ring-1 [&_input]:ring-rose-300 [&_input]:text-rose-700"
                    )}
                  />
                </div>
              </div>

              {/* Row 2: รหัสลูกค้า / ชื่อลูกค้า, ที่อยู่ลูกค้า 1 & 2, การชำระเงิน, เครดิต (วัน), พนักงานขาย */}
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
                      onChange={(e) => {
                        clearFieldError("customer_code")
                        setFormCustomerCode(e.target.value.toUpperCase())
                      }}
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
                        isReadOnly &&
                          "text-red-700 dark:text-red-400 bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                        errorFields.has("customer_code") &&
                          "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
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
                  <div className="grid grid-cols-2 gap-1">
                    <Input
                      disabled
                      value={formCustomerAddress1 || "-"}
                      title={formCustomerAddress1}
                      className="h-7 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                    <Input
                      disabled
                      value={formCustomerAddress2 || "-"}
                      title={formCustomerAddress2}
                      className="h-7 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                </div>

                <div className="md:col-span-2 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">การชำระเงิน</label>
                  <select
                    value={formPaymentType}
                    disabled={isReadOnly}
                    onChange={(e) => {
                      const v = e.target.value as "S" | "C"
                      clearFieldError("credit_days")
                      setFormPaymentType(v)
                      if (v === "S") setFormCreditDays(0)
                      else if (formCreditDays <= 0) setFormCreditDays(30)
                    }}
                    className={cn(
                      "h-7 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs disabled:opacity-100",
                      isReadOnly && "bg-slate-50 text-red-700 dark:text-red-400 font-bold"
                    )}
                  >
                    <option value="S">เงินสด</option>
                    <option value="C">เงินเชื่อ</option>
                  </select>
                </div>

                <div className="md:col-span-1 flex flex-col gap-0.5">
                  <label className="font-medium text-slate-600 dark:text-slate-400">เครดิต (วัน)</label>
                  <Input
                    type="number"
                    min="0"
                    max="365"
                    disabled={isReadOnly || formPaymentType === "S"}
                    value={formCreditDays}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      clearFieldError("credit_days")
                      const val = parseInt(e.target.value) || 0
                      setFormCreditDays(val)
                    }}
                    className={cn(
                      "h-7 text-xs font-mono text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                      (isReadOnly || formPaymentType === "S") &&
                        "text-red-700 dark:text-red-400 font-bold bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                      errorFields.has("credit_days") &&
                        "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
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
                      maxLength={4}
                      disabled={isReadOnly}
                      value={formSalesmanCode}
                      onChange={(e) => setFormSalesmanCode(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if ((e.key === "F2" || e.key === "F4") && !isReadOnly) {
                          e.preventDefault()
                          setCodeLookupSearch("")
                          setCodeLookupType("SALESMAN")
                        }
                      }}
                      className={cn(
                        "h-7 w-14 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-800 disabled:opacity-100",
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

              {/* Row 3: เลขตัวถัง / คัสซี + รุ่นรถ + รายละเอียดงาน + วิธีขนส่ง + เส้นทางขนส่ง + กำหนดส่งสินค้า */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                <div className="md:col-span-3 flex flex-col gap-0.5">
                  <div className="flex items-center justify-between">
                    <label className="font-medium text-slate-600 dark:text-slate-400">
                      เลขตัวถัง / รุ่นรถ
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
                      onKeyDown={(e) => {
                        if ((e.key === "F2" || e.key === "F4") && !isReadOnly) {
                          e.preventDefault()
                          handleOpenFrameLookup()
                        }
                      }}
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
                    รายละเอียดงาน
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
                  <label className="font-medium text-slate-600 dark:text-slate-400">วิธีขนส่ง</label>
                  <select
                    value={formDeliveryMethod}
                    disabled={isReadOnly}
                    onChange={(e) => setFormDeliveryMethod(e.target.value)}
                    className={cn(
                      "h-7 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs disabled:opacity-100",
                      isReadOnly && "bg-slate-50 text-red-700 dark:text-red-400 font-bold"
                    )}
                  >
                    <option value="L">ทางบก</option>
                    <option value="S">ทางเรือ</option>
                    <option value="A">ทางอากาศ</option>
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
                      onKeyDown={(e) => {
                        if ((e.key === "F2" || e.key === "F4") && !isReadOnly) {
                          e.preventDefault()
                          setCodeLookupSearch("")
                          setCodeLookupType("ROUTE")
                        }
                      }}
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
                  <label className="font-medium text-slate-600 dark:text-slate-400">กำหนดส่งสินค้า</label>
                  <AS400DatePicker
                    value={formEtdDate}
                    disabled={isReadOnly}
                    onChange={(v) => {
                      clearFieldError("etd_date")
                      setFormEtdDate(v)
                    }}
                    className={cn(
                      "text-xs",
                      errorFields.has("etd_date") &&
                        "[&_input]:!bg-rose-50 dark:[&_input]:!bg-rose-950/50 [&_input]:!border-rose-400 [&_input]:ring-1 [&_input]:ring-rose-300 [&_input]:text-rose-700"
                    )}
                  />
                </div>
              </div>

              {/* Row 4: คลังสินค้า, การคิดภาษี, สกุลเงิน/อัตราแลกเปลี่ยน, % เผื่อสูญเสีย, หมายเหตุ 1-3 */}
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
                      onKeyDown={(e) => {
                        if ((e.key === "F2" || e.key === "F4") && !isReadOnly) {
                          e.preventDefault()
                          setCodeLookupSearch("")
                          setCodeLookupType("WAREHOUSE")
                        }
                      }}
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
                  <label className="font-medium text-slate-600 dark:text-slate-400">การคิดภาษี</label>
                  <select
                    value={formVatFlag}
                    disabled={isReadOnly}
                    onChange={(e) => setFormVatFlag(e.target.value as "Y" | "N")}
                    className={cn(
                      "h-7 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs font-medium disabled:opacity-100",
                      isReadOnly && "bg-slate-50 text-red-700 dark:text-red-400 font-bold"
                    )}
                  >
                    <option value="Y">คิดภาษีมูลค่าเพิ่ม 7%</option>
                    <option value="N">ไม่คิดภาษี</option>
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
                        ค้นหา (F2)
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <Input
                      maxLength={3}
                      disabled={isReadOnly}
                      value={formCurrencyCode}
                      onChange={(e) => setFormCurrencyCode(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if ((e.key === "F2" || e.key === "F4") && !isReadOnly) {
                          e.preventDefault()
                          setCodeLookupSearch("")
                          setCodeLookupType("CURRENCY")
                        }
                      }}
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
                  <label className="font-medium text-slate-600 dark:text-slate-400">% เผื่อสูญเสีย</label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    max="99.99"
                    disabled={isReadOnly}
                    value={formProductLostPct}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      clearFieldError("product_lost_pct")
                      setFormProductLostPct(parseFloat(e.target.value) || 0)
                    }}
                    className={cn(
                      "h-7 text-xs font-mono text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                      isReadOnly && "text-red-700 dark:text-red-400 font-bold bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                      errorFields.has("product_lost_pct") &&
                        "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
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

          {/* Card 2: รายการสินค้าในใบสั่งขาย */}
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
                    <span className="text-slate-600 dark:text-slate-400">ค้นหาในตาราง:</span>
                    <Input
                      value={itemSearchText}
                      onChange={(e) => setItemSearchText(e.target.value)}
                      maxLength={30}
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
                      <TableHead className="w-18 text-center font-semibold">สถานะ</TableHead>
                      <TableHead className="w-32 font-semibold">รหัสสินค้า</TableHead>
                      <TableHead className="font-semibold">ชื่อสินค้า / หน่วยนับ</TableHead>
                      <TableHead className="w-24 text-center font-semibold">รหัสสี</TableHead>
                      <TableHead className="w-14 text-center font-semibold">คลัง</TableHead>
                      <TableHead className="w-18 text-right font-semibold">จำนวน (#1)</TableHead>
                      <TableHead className="w-18 text-right font-semibold">จำนวน (#2)</TableHead>
                      <TableHead className="w-16 text-right font-semibold">ค้างส่ง</TableHead>
                      <TableHead className="w-24 text-right font-semibold">ราคา/หน่วย (#1)</TableHead>
                      <TableHead className="w-24 text-right font-semibold">ราคา/หน่วย (#2)</TableHead>
                      <TableHead className="w-16 text-right font-semibold">ส่วนลด (%)</TableHead>
                      <TableHead className="w-28 text-right font-semibold">จำนวนเงิน</TableHead>
                      <TableHead className="w-32 font-semibold">หมายเหตุรายการ</TableHead>
                      {!isReadOnly && <TableHead className="w-10 text-center font-semibold">ลบ</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {displayedFormItems.map((item) => {
                      const isRowLocked = Boolean(isReadOnly || item.is_locked)
                      const hasUnit2 = Number(item.cvt_qty) > 1
                      const prdErr = errorFields.has(`line_prd_${item.id}`)
                      const qtyErr = errorFields.has(`line_qty_${item.id}`)
                      const rate = Number(formExchangeRate) > 0 ? Number(formExchangeRate) : 1.0
                      const gross =
                        (Number(item.order_qty) || 0) * (Number(item.unit_price) || 0) +
                        (Number(item.qty2) || 0) * (Number(item.price2) || 0)
                      const lineTotal = gross * (1 - (Number(item.discount_pct) || 0) / 100) * rate

                      return (
                        <TableRow
                          key={item.id}
                          className={cn(
                            "h-9 border-b border-border/50",
                            isRowLocked && "bg-red-50/20 dark:bg-red-950/10"
                          )}
                        >
                          <TableCell className="text-center font-mono text-muted-foreground">
                            {item.seq_no}
                          </TableCell>

                          {/* Column #2: สถานะรายการ (ปกติ / ยกเลิก) */}
                          <TableCell className="px-1 py-1 text-center">
                            {isRowLocked ? (
                              item.status === "I" || item.status === "C" ? (
                                <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                                  ยกเลิก
                                </span>
                              ) : (
                                <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                                  ปกติ
                                </span>
                              )
                            ) : (
                              <select
                                value={item.status || "A"}
                                onChange={(e) => handleUpdateItemLine(item.id, "status", e.target.value)}
                                className={cn(
                                  "h-7 text-[11px] font-semibold rounded-full border px-1.5 w-full",
                                  item.status === "I"
                                    ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400"
                                    : "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400"
                                )}
                              >
                                <option value="A">ปกติ</option>
                                <option value="I">ยกเลิก</option>
                              </select>
                            )}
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
                                    "text-red-700 dark:text-red-400 font-bold bg-red-50/40 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                                  prdErr &&
                                    "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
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
                            <div className="flex items-center gap-1">
                              <Input
                                disabled
                                value={item.product_name}
                                className="h-7 flex-1 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                              />
                              {(item.unit1 || item.unit2) && (
                                <span className="shrink-0 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  {item.unit1 || "-"}
                                  {hasUnit2 ? ` / ${item.unit2} (1:${item.cvt_qty})` : ""}
                                </span>
                              )}
                            </div>
                          </TableCell>

                          <TableCell className="px-1 py-1">
                            <div className="relative flex items-center" title={item.color_name || undefined}>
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
                              step="1"
                              disabled={isRowLocked}
                              value={item.order_qty}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                handleUpdateItemLine(
                                  item.id,
                                  "order_qty",
                                  Math.max(0, parseInt(e.target.value) || 0)
                                )
                              }
                              onBlur={() => handleNormalizeLine(item.id)}
                              className={cn(
                                "h-7 text-xs font-mono font-bold text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                                isRowLocked &&
                                  "text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                                qtyErr &&
                                  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                              )}
                            />
                          </TableCell>

                          <TableCell className="px-1 py-1">
                            <Input
                              type="number"
                              min="0"
                              step="1"
                              disabled={isRowLocked || !hasUnit2}
                              value={item.qty2}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                handleUpdateItemLine(
                                  item.id,
                                  "qty2",
                                  Math.max(0, parseInt(e.target.value) || 0)
                                )
                              }
                              onBlur={() => handleNormalizeLine(item.id)}
                              className={cn(
                                "h-7 text-xs font-mono text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                                (isRowLocked || !hasUnit2) &&
                                  "text-red-700 dark:text-red-400 font-bold bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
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
                              onBlur={() => handleNormalizeLine(item.id)}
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
                              disabled={isRowLocked || !hasUnit2}
                              value={item.price2_str ?? formatPriceInput(item.price2)}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => {
                                const raw = e.target.value
                                const num = parseFloat(raw.replace(/,/g, "")) || 0
                                handleUpdateItemLine(item.id, "price2", num, raw)
                              }}
                              onBlur={() => handleNormalizeLine(item.id)}
                              className={cn(
                                "h-7 text-xs font-mono text-right bg-white dark:bg-slate-800 disabled:opacity-100",
                                (isRowLocked || !hasUnit2) &&
                                  "text-red-700 dark:text-red-400 font-bold bg-slate-50 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                              )}
                            />
                          </TableCell>

                          <TableCell className="px-1 py-1">
                            <Input
                              type="number"
                              min="0"
                              max="99.99"
                              step="0.01"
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
                              "text-right font-mono font-bold px-2 whitespace-nowrap",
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

                          {!isReadOnly && (
                            <TableCell className="text-center px-1 py-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={isRowLocked}
                                onClick={() => handleRemoveLineItem(item.id)}
                                title={isRowLocked ? "รายการที่ส่งของแล้วไม่สามารถลบได้" : "ลบรายการสินค้า"}
                                className="h-6 w-6 p-0 text-red-600 hover:bg-red-50 disabled:opacity-30"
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
                <div className="flex flex-col xl:flex-row items-start xl:items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-600 dark:text-slate-400 text-xs">
                        จำนวนเงินตัวอักษร:
                      </span>
                      <span className="font-bold text-blue-700 dark:text-blue-300 text-xs sm:text-sm">
                        ( {thaiBahtText(calculatedTotals.grandTotal)} )
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 w-full xl:w-auto text-xs">
                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                      <span className="text-[10px] text-slate-500">รวมจำนวนสั่ง (#1 / #2)</span>
                      <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                        {calculatedTotals.totalOrderQty1} / {calculatedTotals.totalOrderQty2}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                      <span className="text-[10px] text-slate-500">รวมเผื่อผลิต (#1 / #2)</span>
                      <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                        {calculatedTotals.totalProdQty1} / {calculatedTotals.totalProdQty2}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                      <span className="text-[10px] text-slate-500">รวมเงินก่อนภาษี</span>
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
              <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้ารายการ (F12)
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
                  onClick={() =>
                    handleOpenPrintPreview(
                      editingOrderNo,
                      formCompanyCode,
                      formBranchCode,
                      editingFiscalYear || undefined
                    )
                  }
                  className="h-7 text-xs gap-1 border-blue-300 text-blue-700 hover:bg-blue-50"
                >
                  <Printer className="w-3.5 h-3.5" /> พิมพ์ใบสั่งขาย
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
                    {submittingOrder ? "กำลังบันทึก..." : "บันทึกใบสั่งขาย"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setViewMode("list")}
                    className="h-7 text-xs border-slate-300"
                  >
                    ย้อนกลับ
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

      {/* ── Print Preview Modal ── */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent
          showClose={false}
          className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-background border shadow-2xl rounded-lg"
        >
          <DialogHeader className="px-4 py-2.5 border-b bg-muted/30 shrink-0">
            <DialogTitle className="text-sm font-semibold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-600" />
                แบบพิมพ์ใบคำสั่งซื้อจากลูกค้า เลขที่:{" "}
                <strong className="font-mono text-blue-700 text-base">
                  {formatOrderNo6(selectedOrder?.header?.ORDOM1)}
                </strong>
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1 border-slate-300"
                  onClick={() =>
                    printElement(
                      "printable-area",
                      `ใบคำสั่งซื้อจากลูกค้า - เลขที่ ${formatOrderNo6(selectedOrder?.header?.ORDOM1)}`
                    )
                  }
                >
                  <Printer className="h-3.5 w-3.5" /> สั่งพิมพ์
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => setPrintModalOpen(false)}
                >
                  ปิดหน้าต่าง (Esc)
                </Button>
              </div>
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-4 bg-slate-100/90 dark:bg-slate-900/90">
            {modalLoading ? (
              <div className="py-20 text-center text-xs text-muted-foreground">
                กำลังโหลดแบบพิมพ์ใบคำสั่งซื้อลูกค้า...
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
                  <div className="text-sm font-bold mt-1.5 underline">
                    ใบคำสั่งซื้อจากลูกค้า
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 border border-slate-300 p-3 rounded mb-3 bg-slate-50/50">
                  <div className="space-y-1">
                    <div>
                      <span className="inline-block w-24 text-slate-600">เลขที่ใบสั่งขาย:</span>
                      <strong className="font-mono text-blue-800">
                        {formatOrderNo6(selectedOrder.header?.ORDOM1)}
                      </strong>
                    </div>
                    <div>
                      <span className="inline-block w-24 text-slate-600">วันที่ใบสั่งขาย:</span>
                      <span className="font-mono">{selectedOrder.header?.order_date_formatted}</span>
                    </div>
                    <div>
                      <span className="inline-block w-24 text-slate-600">กำหนดส่งสินค้า:</span>
                      <span className="font-mono">
                        {selectedOrder.header?.etd_date_formatted || selectedOrder.header?.order_date_formatted}
                      </span>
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
                      <span>
                        {(selectedOrder.header?.CMPOM1 || "99").trim()} /{" "}
                        {(selectedOrder.header?.BRNOM1 || "00").trim()}
                      </span>
                    </div>
                    <div>
                      <span className="inline-block w-28 text-slate-600">ประเภทการขาย:</span>
                      <span className="font-mono font-semibold">
                        {(selectedOrder.header?.CMPOM1 || "99").trim()}-
                        {(selectedOrder.header?.DEPOM1 || "62").trim()}
                        {selectedOrder.header?.department_name
                          ? ` (${selectedOrder.header.department_name})`
                          : ""}
                      </span>
                    </div>
                    <div>
                      <span className="inline-block w-28 text-slate-600">การชำระเงิน:</span>
                      <span>
                        {selectedOrder.header?.PTYOM1 === "S"
                          ? "เงินสด"
                          : `เงินเชื่อ · เครดิต ${selectedOrder.header?.CRTOM1 ?? 30} วัน`}
                      </span>
                    </div>
                    <div>
                      <span className="inline-block w-28 text-slate-600">วิธีส่ง / เส้นทาง:</span>
                      <span>
                        {selectedOrder.header?.SPROM1 === "S"
                          ? "ทางเรือ"
                          : selectedOrder.header?.SPROM1 === "A"
                          ? "ทางอากาศ"
                          : "ทางบก"}{" "}
                        · เส้นทาง {(selectedOrder.header?.STOOM1 || "01").trim()}
                      </span>
                    </div>
                    {selectedOrder.header?.SEROM1 && (
                      <div>
                        <span className="inline-block w-28 text-slate-600">เลขตัวถัง / รุ่นรถ:</span>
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
                        <th className="py-1 px-2 text-right w-24">จำนวนสั่ง</th>
                        <th className="py-1 px-2 text-right w-18">ค้างส่ง</th>
                        <th className="py-1 px-2 text-right w-24">ราคา/หน่วย</th>
                        <th className="py-1 px-2 text-right w-28">จำนวนเงิน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {selectedOrder.items?.map((it: any, i: number) => {
                        const shippedMark = it.is_locked ? "*" : ""
                        const qtyLabel =
                          Number(it.qty2) > 0
                            ? `${it.order_qty} ${it.unit1 || ""} / ${it.qty2} ${it.unit2 || ""}`
                            : `${it.order_qty} ${it.unit1 || ""}`.trim()
                        return (
                          <tr key={i} className="h-7">
                            <td className="py-1 px-2 text-center font-mono">
                              {it.seq_no}
                              {shippedMark}
                            </td>
                            <td className="py-1 px-2 font-mono font-medium">{it.product_code}</td>
                            <td className="py-1 px-2">
                              {it.product_name}
                              {it.color_code ? ` (สี ${it.color_code})` : ""}
                            </td>
                            <td className="py-1 px-2 text-center font-mono">{it.warehouse || "W00"}</td>
                            <td className="py-1 px-2 text-right font-mono">{qtyLabel}</td>
                            <td className="py-1 px-2 text-right font-mono">{it.balance_qty}</td>
                            <td className="py-1 px-2 text-right font-mono">{formatCurrency(it.unit_price)}</td>
                            <td className="py-1 px-2 text-right font-mono font-semibold">
                              {formatCurrency(it.total_amount)}
                            </td>
                          </tr>
                        )
                      })}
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

                <div className="grid grid-cols-12 gap-4 border border-slate-300 p-3 rounded mb-6 bg-slate-50/50 items-end">
                  <div className="col-span-7">
                    <span className="text-slate-500 text-[11px] block">จำนวนเงินตัวอักษร:</span>
                    <strong className="text-slate-800">( {thaiBahtText(selectedOrder.total_amount)} )</strong>
                    <div className="text-[10px] text-slate-500 mt-1">
                      หมายเหตุ: เครื่องหมาย * หมายถึงรายการที่มีการตัดส่งสินค้าแล้ว
                    </div>
                  </div>
                  <div className="col-span-5 space-y-1 text-right">
                    <div className="flex justify-between">
                      <span className="text-slate-600">รวมเงินก่อนภาษี:</span>
                      <span className="font-mono font-semibold">
                        {formatCurrency(selectedOrder.before_vat ?? selectedOrder.total_amount)} บาท
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">
                        ภาษีมูลค่าเพิ่ม ({selectedOrder.vat_pct ?? 7}%):
                      </span>
                      <span className="font-mono font-semibold">
                        {formatCurrency(selectedOrder.vat_amount ?? 0)} บาท
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-slate-300 pt-1">
                      <span className="font-bold text-slate-800">รวมเงินทั้งสิ้น:</span>
                      <strong className="font-mono text-sm text-blue-800">
                        {formatCurrency(selectedOrder.total_amount)} บาท
                      </strong>
                    </div>
                  </div>
                </div>

                {/* 3 Signature Boxes */}
                <div className="grid grid-cols-3 gap-6 pt-4 text-center text-[11px]">
                  <div className="border-t border-dashed border-slate-400 pt-2">
                    <div className="font-semibold text-slate-700">ผู้จัดทำ</div>
                    <div className="text-slate-500 mt-4">วันที่ ......../......../........</div>
                  </div>
                  <div className="border-t border-dashed border-slate-400 pt-2">
                    <div className="font-semibold text-slate-700">ผู้อนุมัติ</div>
                    <div className="text-slate-500 mt-4">วันที่ ......../......../........</div>
                  </div>
                  <div className="border-t border-dashed border-slate-400 pt-2">
                    <div className="font-semibold text-slate-700">ผู้รับคำสั่งซื้อ</div>
                    <div className="text-slate-500 mt-4">วันที่ ......../......../........</div>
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
                  ) : filteredCustomers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-xs text-muted-foreground">
                        ไม่พบรายชื่อลูกค้าที่ค้นหา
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
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-44 font-mono">เลขตัวถัง / คัสซี</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-28 font-mono">รหัสรุ่น</TableHead>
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
              {codeLookupType === "BRANCH" && "ค้นหารหัสสาขา (F2)"}
              {codeLookupType === "DEPARTMENT" && "ค้นหารหัสแผนก (F2)"}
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
                  {activeCodeLookupItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={2} className="text-center py-8 text-xs text-muted-foreground">
                        ไม่พบข้อมูลรหัสที่ค้นหา
                      </TableCell>
                    </TableRow>
                  ) : activeCodeLookupItems.map((item) => (
                    <TableRow
                      key={item.code}
                      className="h-8 border-b hover:bg-muted/50 cursor-pointer"
                      onClick={() => {
                        if (codeLookupType === "BRANCH") {
                          setFormBranchCode(item.code)
                          clearFieldError("branch_code")
                        } else if (codeLookupType === "DEPARTMENT") {
                          handleDepartmentChange(item.code)
                        } else if (codeLookupType === "SALESMAN") {
                          setFormSalesmanCode(item.code)
                          clearFieldError("salesman_code")
                        } else if (codeLookupType === "ROUTE") {
                          setFormRouteCode(item.code)
                          clearFieldError("route_code")
                        } else if (codeLookupType === "WAREHOUSE") {
                          setFormWarehouse(item.code)
                          clearFieldError("warehouse")
                        } else if (codeLookupType === "CURRENCY") {
                          setFormCurrencyCode(item.code)
                          clearFieldError("currency_code")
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
          className="max-w-3xl max-h-[80vh] flex flex-col p-4 bg-background border shadow-2xl rounded-lg"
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
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-24 text-center">หน่วยนับ</TableHead>
                    <TableHead className="h-7 py-1 px-2 text-[11px] w-24 text-right">ราคาขาย</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingProducts ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-xs text-muted-foreground">
                        กำลังค้นหาสินค้า...
                      </TableCell>
                    </TableRow>
                  ) : filteredProducts.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-xs text-muted-foreground">
                        ไม่พบรายการสินค้าที่ค้นหา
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
                        <TableCell className="h-8 py-1 px-2 text-center text-muted-foreground">
                          {[p.unit, p.unit2].filter(Boolean).join(" / ") || "-"}
                        </TableCell>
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
