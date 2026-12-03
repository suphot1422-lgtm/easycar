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
  Check,
  Edit3,
  ShoppingCart,
  Eye,
  AlertCircle,
  XCircle,
} from "lucide-react"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { ChassisLookupModal, lookupExactChassis } from "@/components/lookups/ChassisLookupModal"
import { ColorLookupModal } from "@/components/lookups/ColorLookupModal"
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
import { formatCurrency, cn } from "@/lib/utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  PAGE_SIZE,
  SalesOrder,
  OrderLineItem,
  OrderDeliveryRow,
  CustomerLookupItem,
  ProductLookupItem,
  CodeOptionItem,
  CodeLookupType,
  VatFlag,
  DEFAULT_COMPANIES,
  DEFAULT_BRANCHES,
  DEFAULT_DEPARTMENTS,
  DEFAULT_ACCOUNT_TYPES,
  DEFAULT_SALESMEN,
  DEFAULT_ROUTES,
  DEFAULT_WAREHOUSES,
  DEFAULT_CURRENCIES,
  formatOrderNo6,
  isCompleteOrEmptyDate,
  getMonthYearFromDate,
  formatCustomerCodeWithHyphen,
  normalizeCustomerCode,
  formatPriceInput,
  getTodayFormatted,
  getFirstDayOfMonthFormatted,
  calculateDueDate,
  normalizeLineUnitsAndPrices,
  makeEmptyLine,
} from "./types"
import { Arm110HeaderCard } from "./Arm110HeaderCard"
import { Arm110ItemsCard } from "./Arm110ItemsCard"
import { Arm110Modals, Arm110CancelModal, Arm110CancelTarget } from "./Arm110Modals"
import { Arm110PrintModal } from "./Arm110PrintModal"

export default function Arm110CustomerSalesOrderPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const handleExitProgram = useCallback(() => {
    clearGuard()
    router.push("/general-sales")
  }, [clearGuard, router])

  // View State
  const [viewMode, setViewMode] = useState<"list" | "form">("list")

  // List Filter State (Default: 1st of current month -> Today)
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [departmentFilter, setDepartmentFilter] = useState("ALL")
  const [filterDocCode, setFilterDocCode] = useState("101")
  const [dateFrom, setDateFrom] = useState(() => getFirstDayOfMonthFormatted())
  const [dateTo, setDateTo] = useState(() => getTodayFormatted())
  const [docStatusFilter, setDocStatusFilter] = useState<"ALL" | "A" | "I">("ALL")
  const [actionFilter, setActionFilter] = useState<"ALL" | "EDITABLE" | "LOCKED">("ALL")
  const [soStatusFilter, setSoStatusFilter] = useState("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  const [orders, setOrders] = useState<SalesOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState(0)

  // Master Lookup Options
  const [companies, setCompanies] = useState<CodeOptionItem[]>(DEFAULT_COMPANIES)
  const [branches, setBranches] = useState<CodeOptionItem[]>(DEFAULT_BRANCHES)
  const [departments, setDepartments] = useState<CodeOptionItem[]>(DEFAULT_DEPARTMENTS)
  const [accountTypes, setAccountTypes] = useState<CodeOptionItem[]>(DEFAULT_ACCOUNT_TYPES)
  const [salesmen, setSalesmen] = useState<CodeOptionItem[]>(DEFAULT_SALESMEN)
  const [routes, setRoutes] = useState<CodeOptionItem[]>(DEFAULT_ROUTES)
  const [warehouses, setWarehouses] = useState<CodeOptionItem[]>(DEFAULT_WAREHOUSES)
  const [currencies, setCurrencies] = useState<CodeOptionItem[]>(DEFAULT_CURRENCIES)
  const [colors, setColors] = useState<CodeOptionItem[]>([])
  const [vatRate, setVatRate] = useState<number>(7)

  // Form Mode State
  const [isEditMode, setIsEditMode] = useState(false)
  const [isReadOnly, setIsReadOnly] = useState(false)
  const [canCancelOrder, setCanCancelOrder] = useState(false)
  const [isOrderCancelled, setIsOrderCancelled] = useState(false)
  const [isPrintedOrder, setIsPrintedOrder] = useState(false)
  const [editingOrderNo, setEditingOrderNo] = useState<number | null>(null)
  const [editingFiscalYear, setEditingFiscalYear] = useState<number | null>(null)
  const [nextOrderNoPreview, setNextOrderNoPreview] = useState<number | null>(null)

  // Form Header Fields
  const [formCompanyCode, setFormCompanyCode] = useState("99")
  const [formBranchCode, setFormBranchCode] = useState("00")
  const [formTxnMonth, setFormTxnMonth] = useState(() => getMonthYearFromDate(getTodayFormatted()))
  const [formDepartmentCode, setFormDepartmentCode] = useState("00")
  const [formDesignSampleNo, setFormDesignSampleNo] = useState<number>(0)
  const [formDate, setFormDate] = useState(() => getTodayFormatted())
  const [formEtdDate, setFormEtdDate] = useState(() => getTodayFormatted())
  const [formEtaDate, setFormEtaDate] = useState("")
  const [formCustomerCode, setFormCustomerCode] = useState("")
  const [formCustomerName, setFormCustomerName] = useState("")
  const [formCustomerAddress1, setFormCustomerAddress1] = useState("")
  const [formCustomerAddress2, setFormCustomerAddress2] = useState("")
  const [formPaymentType, setFormPaymentType] = useState<"S" | "C">("S")
  const [formCreditDays, setFormCreditDays] = useState<number>(0)
  const [formSalesmanCode, setFormSalesmanCode] = useState("")
  const [formFrameNo, setFormFrameNo] = useState("")
  const [formModelCode, setFormModelCode] = useState("")
  const [formJobDescription, setFormJobDescription] = useState("")
  const [formDeliveryMethod, setFormDeliveryMethod] = useState("L")
  const [formRouteCode, setFormRouteCode] = useState("01")
  const [formWarehouse, setFormWarehouse] = useState("MKS")
  const [formVatFlag, setFormVatFlag] = useState<VatFlag>("Y")
  const [formCurrencyCode, setFormCurrencyCode] = useState("BHT")
  const [formExchangeRate, setFormExchangeRate] = useState<number>(1.0)
  const [formProductLostPct, setFormProductLostPct] = useState<number>(0)
  const [formRemark1, setFormRemark1] = useState("")
  const [formRemark2, setFormRemark2] = useState("")
  const [formRemark3, setFormRemark3] = useState("")
  const [formEntryUser, setFormEntryUser] = useState("Admin")

  // Form Line Items & Deliveries
  const [formItems, setFormItems] = useState<OrderLineItem[]>(() => [makeEmptyLine(1, "MKS")])
  const [formDeliveries, setFormDeliveries] = useState<OrderDeliveryRow[]>([])
  const [itemSearchText, setItemSearchText] = useState("")
  const [submittingOrder, setSubmittingOrder] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [errorFields, setErrorFields] = useState<Set<string>>(new Set())

  // Print & Lookup Modal States
  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [modalLoading, setModalLoading] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState<any>(null)

  const [customerLookupOpen, setCustomerLookupOpen] = useState(false)
  const [customerSearch, setCustomerSearch] = useState("")
  const [customerList, setCustomerList] = useState<CustomerLookupItem[]>([])
  const [loadingCustomers, setLoadingCustomers] = useState(false)

  const [chassisModalOpen, setChassisModalOpen] = useState(false)
  const [activeChassisLineId, setActiveChassisLineId] = useState<string | null>(null)
  const [colorModalOpen, setColorModalOpen] = useState(false)
  const [cancelTarget, setCancelTarget] = useState<Arm110CancelTarget | null>(null)
  const [cancelReason, setCancelReason] = useState("")
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState<string | null>(null)

  const [productLookupOpen, setProductLookupOpen] = useState(false)
  const [activeProductLineId, setActiveProductLineId] = useState<string | null>(null)
  const [productSearch, setProductSearch] = useState("")
  const [productList, setProductList] = useState<ProductLookupItem[]>([])
  const [loadingProducts, setLoadingProducts] = useState(false)

  const [codeLookupType, setCodeLookupType] = useState<CodeLookupType>(null)
  const [codeLookupSearch, setCodeLookupSearch] = useState("")
  const [activeColorLineId, setActiveColorLineId] = useState<string | null>(null)
  const [activeWhsLineId, setActiveWhsLineId] = useState<string | null>(null)

  const clearFieldError = useCallback((key: string) => {
    setErrorFields((prev) => {
      if (!prev.has(key)) return prev
      const next = new Set(prev)
      next.delete(key)
      return next
    })
    setFormError(null)
  }, [])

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
        if (data.vat_rate && Number(data.vat_rate) > 0) setVatRate(Number(data.vat_rate))
      })
      .catch(() => { })
  }, [formCompanyCode])

  const branchNameDisplay = useMemo(() => {
    const found = branches.find((b) => b.code === formBranchCode.trim())
    return found ? found.name : "สำนักงานใหญ่"
  }, [formBranchCode, branches])

  const accountTypeDisplay = useMemo(() => {
    const key = `${formCompanyCode}${formDepartmentCode}`
    const hyphenKey = `${formCompanyCode}-${formDepartmentCode}`
    const foundAt = accountTypes.find((a) => a.code === key)
    if (foundAt) return `${hyphenKey} ${foundAt.name}`
    const foundDep = departments.find((d) => d.code === formDepartmentCode)
    return foundDep ? `${hyphenKey} ${foundDep.name}` : hyphenKey
  }, [formCompanyCode, formDepartmentCode, accountTypes, departments])

  const salesmanNameDisplay = useMemo(() => {
    const found = salesmen.find((s) => s.code === formSalesmanCode.trim())
    return found ? found.name : "-"
  }, [formSalesmanCode, salesmen])

  const routeNameDisplay = useMemo(() => {
    const found = routes.find((r) => r.code === formRouteCode.trim())
    return found ? found.name : "-"
  }, [formRouteCode, routes])

  const warehouseNameDisplay = useMemo(() => {
    const found = warehouses.find((w) => w.code === formWarehouse.trim())
    return found ? found.name : "-"
  }, [formWarehouse, warehouses])

  const currencyNameDisplay = useMemo(() => {
    const found = currencies.find((c) => c.code === formCurrencyCode.trim())
    return found ? found.name : "บาท"
  }, [formCurrencyCode, currencies])

  const fetchOrders = useCallback(async () => {
    if (!isCompleteOrEmptyDate(dateFrom) || !isCompleteOrEmptyDate(dateTo)) return
    setLoading(true)
    setListError(null)
    try {
      const url = new URL("/api/v1/general-sales/orders", window.location.origin)
      url.searchParams.set("limit", "200")
      if (filterCompany && filterCompany !== "ALL") url.searchParams.set("company_code", filterCompany)
      if (filterBranch && filterBranch !== "ALL") url.searchParams.set("branch_code", filterBranch)
      if (departmentFilter && departmentFilter !== "ALL") url.searchParams.set("department", departmentFilter)
      if (dateFrom.trim()) url.searchParams.set("date_from", dateFrom.trim())
      if (dateTo.trim()) url.searchParams.set("date_to", dateTo.trim())
      if (soStatusFilter && soStatusFilter !== "ALL") url.searchParams.set("so_status", soStatusFilter)
      if (searchQuery.trim()) url.searchParams.set("search", searchQuery.trim())

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลรายการใบคำสั่งซื้อลูกค้าได้")
      const data = await res.json()
      setOrders(Array.isArray(data.items) ? data.items : [])
      setPage(1)
      setSelectedRowIndex(0)
    } catch (err: any) {
      setListError(err.message || "เกิดข้อผิดพลาดในการโหลดรายการใบคำสั่งซื้อลูกค้า")
    } finally {
      setLoading(false)
    }
  }, [filterCompany, filterBranch, departmentFilter, dateFrom, dateTo, soStatusFilter, searchQuery])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  const fetchNextDocNo = useCallback(async (cmp: string, brn: string, dateVal: string) => {
    try {
      const q = new URLSearchParams({
        doc_code: "101",
        company_code: cmp || "99",
        branch_code: brn || "00",
        doc_date: dateVal || getTodayFormatted(),
      })
      const res = await fetch(`/api/v1/general-sales/next-doc-no?${q.toString()}`)
      if (res.ok) {
        const d = await res.json()
        if (d.next_doc_no) setNextOrderNoPreview(Number(d.next_doc_no))
      }
    } catch { }
  }, [])

  const handleOpenNewOrder = useCallback(() => {
    const today = getTodayFormatted()
    const cmp = filterCompany !== "ALL" ? filterCompany : "99"
    const brn = filterBranch !== "ALL" ? filterBranch : "00"
    const dep = departmentFilter !== "ALL" ? departmentFilter : "00"
    const defWhs = dep === "02" ? "PTS" : dep === "03" || dep === "05" ? "SVC" : dep === "01" || dep === "04" || dep === "11" ? "SLS" : "MKS"

    setIsEditMode(false)
    setIsReadOnly(false)
    setCanCancelOrder(false)
    setIsOrderCancelled(false)
    setIsPrintedOrder(false)
    setEditingOrderNo(null)
    setEditingFiscalYear(null)

    setFormCompanyCode(cmp)
    setFormBranchCode(brn)
    setFormTxnMonth(getMonthYearFromDate(today))
    setFormDepartmentCode(dep)
    setFormDesignSampleNo(0)
    setFormDate(today)
    setFormEtdDate(today)
    setFormEtaDate("")
    setFormCustomerCode("")
    setFormCustomerName("")
    setFormCustomerAddress1("")
    setFormCustomerAddress2("")
    // ORDNEW default: Cash ('S'), 0 credit days (updates automatically on customer selection)
    setFormPaymentType("S")
    setFormCreditDays(0)
    setFormSalesmanCode("")
    setFormFrameNo("")
    setFormModelCode("")
    setFormJobDescription("")
    setFormDeliveryMethod("L")
    setFormRouteCode(routes[0]?.code || "01")
    setFormWarehouse(defWhs)
    setFormVatFlag("Y")
    setFormCurrencyCode("BHT")
    setFormExchangeRate(1.0)
    setFormProductLostPct(0)
    setFormRemark1("")
    setFormRemark2("")
    setFormRemark3("")
    setFormEntryUser("Admin")
    setFormItems([makeEmptyLine(1, defWhs)])
    setFormDeliveries([])
    setItemSearchText("")
    setFormError(null)
    setErrorFields(new Set())
    fetchNextDocNo(cmp, brn, today)
    setViewMode("form")
  }, [filterCompany, filterBranch, departmentFilter, salesmen, routes, fetchNextDocNo])

  const handleOpenOrderForm = useCallback(
    async (orderNo: number, cmp?: string, brn?: string, yar?: number) => {
      setListError(null)
      try {
        const qp = new URLSearchParams()
        if (cmp) qp.set("company_code", cmp)
        if (brn) qp.set("branch_code", brn)
        if (yar !== undefined && yar !== null) qp.set("fiscal_year", String(yar))
        const qStr = qp.toString() ? `?${qp.toString()}` : ""
        const res = await fetch(`/api/v1/general-sales/orders/${orderNo}${qStr}`)
        if (!res.ok) throw new Error(`ไม่พบข้อมูลใบคำสั่งซื้อลูกค้าเลขที่ ${formatOrderNo6(orderNo)}`)
        const data = await res.json()
        const h = data.header || {}

        const canc = Boolean(h.is_cancelled || h.status === "I" || h.status === "C")
        const editable = Boolean(data.can_edit ?? h.can_edit) && !canc

        setIsEditMode(true)
        setIsReadOnly(!editable)
        setCanCancelOrder(Boolean(data.can_cancel ?? h.can_cancel) && !canc)
        setIsOrderCancelled(canc)
        setIsPrintedOrder(Boolean(h.is_printed || (h.PRTOM1 || "").trim() === "Y"))
        setEditingOrderNo(Number(h.ORDOM1 || orderNo))
        setEditingFiscalYear(Number(h.YAROM1 || yar || 26))

        setFormCompanyCode((h.CMPOM1 || "99").trim())
        setFormBranchCode((h.BRNOM1 || "00").trim())
        setFormTxnMonth(h.txn_month || getMonthYearFromDate(h.order_date_formatted || getTodayFormatted()))
        setFormDepartmentCode((h.DEPOM1 || "00").trim())
        setFormDesignSampleNo(Number(h.RSPOT1 ?? h.design_sample_no ?? 0))
        setFormDate(h.order_date_formatted || getTodayFormatted())
        setFormEtdDate(h.etd_date_formatted || h.order_date_formatted || getTodayFormatted())
        setFormEtaDate(h.eta_date_formatted || "")
        setFormCustomerCode(formatCustomerCodeWithHyphen(h.CNOOM1 || ""))
        setFormCustomerName(h.customer_name || "")
        setFormCustomerAddress1(h.customer_address1 || "")
        setFormCustomerAddress2(h.customer_address2 || "")
        const pty = (h.PTYOM1 || "C").trim().toUpperCase() === "S" ? "S" : "C"
        setFormPaymentType(pty)
        setFormCreditDays(pty === "S" ? 0 : Number(h.CRTOM1 ?? 30))
        setFormSalesmanCode((h.DTLOM1 || "").trim())
        setFormFrameNo((h.SEROM1 || "").trim())
        setFormModelCode((h.STYOM1 || "").trim())
        setFormJobDescription((h.job_description || "").trim())
        setFormDeliveryMethod((h.SPROM1 || "L").trim())
        setFormRouteCode((h.STOOM1 || "01").trim())
        setFormWarehouse((h.WHSOM1 || "MKS").trim())
        const rawVf = (h.PSHOM1 || "Y").trim().toUpperCase()
        setFormVatFlag(rawVf === "N" ? "N" : rawVf === "I" ? "I" : "Y")
        setFormCurrencyCode((h.CYTOM1 || "BHT").trim())
        setFormExchangeRate(Number(h.CYROM1 || 1.0))
        setFormProductLostPct(Number(h.LSTOM1 || 0))
        setFormRemark1(h.RE1OM1 || "")
        setFormRemark2(h.RE2OM1 || "")
        setFormRemark3(h.RE3OM1 || "")
        setFormEntryUser((h.USROM1 || "Admin").trim())

        const loadedItems: OrderLineItem[] = (Array.isArray(data.items) ? data.items : []).map(
          (it: any, i: number) => ({
            id: `existing-${it.seq_no || i + 1}-${Date.now()}-${i}`,
            seq_no: Number(it.seq_no || i + 1),
            is_existing: true,
            product_code: (it.product_code || "").trim(),
            product_name: (it.product_name || "").trim(),
            unit1: (it.unit1 || "").trim(),
            unit2: (it.unit2 || "").trim(),
            cvt_qty: Number(it.cvt_qty || 0),
            color_code: (it.color_code || "").trim(),
            color_name: (it.color_name || "").trim(),
            chassis_no: (it.chassis_no || "").trim(),
            engine_no: (it.engine_no || "").trim(),
            warehouse: (it.warehouse || h.WHSOM1 || "MKS").trim(),
            order_qty: Number(it.order_qty || 0),
            qty2: Number(it.qty2 || 0),
            prod_qty1: Number(it.prod_qty1 || 0),
            prod_qty2: Number(it.prod_qty2 || 0),
            balance_qty: Number(it.balance_qty || 0),
            balance_qty2: Number(it.balance_qty2 || 0),
            unit_price: Number(it.unit_price || 0),
            unit_price_str: formatPriceInput(Number(it.unit_price || 0)),
            price2: Number(it.price2 || 0),
            price2_str: Number(it.price2 || 0).toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 }),
            discount_pct: Number(it.discount_pct || 0),
            note: (it.ref_note1 || "").trim(),
            status: (it.status || "A").trim(),
            is_locked: Boolean(it.is_locked),
          })
        )
        setFormItems(loadedItems.length > 0 ? loadedItems : [makeEmptyLine(1, (h.WHSOM1 || "MKS").trim())])
        setFormDeliveries(Array.isArray(data.deliveries) ? data.deliveries : [])
        setItemSearchText("")
        setFormError(null)
        setErrorFields(new Set())
        setViewMode("form")
      } catch (err: any) {
        setListError(err.message || "ไม่สามารถเปิดใบคำสั่งซื้อลูกค้าได้")
      }
    },
    []
  )

  const handleOpenPrintPreview = useCallback(
    async (orderNo: number, cmp?: string, brn?: string, yar?: number) => {
      setPrintModalOpen(true)
      setModalLoading(true)
      setSelectedOrder(null)
      try {
        const qp = new URLSearchParams()
        if (cmp) qp.set("company_code", cmp)
        if (brn) qp.set("branch_code", brn)
        if (yar !== undefined && yar !== null) qp.set("fiscal_year", String(yar))
        const qStr = qp.toString() ? `?${qp.toString()}` : ""
        const res = await fetch(`/api/v1/general-sales/orders/${orderNo}${qStr}`)
        if (res.ok) {
          setSelectedOrder(await res.json())
        }
      } catch {
      } finally {
        setModalLoading(false)
      }
    },
    []
  )

  const handleExecutePrint = useCallback(async () => {
    const h = selectedOrder?.header
    if (!h?.ORDOM1) return
    try {
      const qp = new URLSearchParams({
        company_code: (h.CMPOM1 || "99").trim(),
        branch_code: (h.BRNOM1 || "00").trim(),
        fiscal_year: String(h.YAROM1 || 26),
        user_id: formEntryUser || "Admin",
      })
      await fetch(`/api/v1/general-sales/orders/${h.ORDOM1}/mark-printed?${qp.toString()}`, {
        method: "POST",
      })
      setIsPrintedOrder(true)
      fetchOrders()
    } catch { }
  }, [selectedOrder, formEntryUser, fetchOrders])

  const handleDepartmentChange = useCallback((dep: string) => {
    setFormDepartmentCode(dep)
    const whs = dep === "02" ? "PTS" : dep === "03" || dep === "05" ? "SVC" : dep === "01" || dep === "04" || dep === "11" ? "SLS" : "MKS"
    setFormWarehouse(whs)
  }, [])

  const applySelectedCustomer = useCallback(
    (c: CustomerLookupItem) => {
      clearFieldError("customer_code")
      setFormCustomerCode(c.customer_code_formatted || formatCustomerCodeWithHyphen(c.customer_code))
      setFormCustomerName(c.customer_name || "")
      setFormCustomerAddress1(c.address1 || c.address || "")
      setFormCustomerAddress2(c.address2 || "")
      const crDays = Number(c.credit_days ?? 0)
      const pty = c.payment_type === "S" || crDays <= 0 ? "S" : "C"
      setFormPaymentType(pty)
      setFormCreditDays(pty === "S" ? 0 : crDays)
      if (pty === "C" && crDays > 0 && formDate) {
        setFormEtdDate(calculateDueDate(formDate, crDays))
      }
      if (c.salesman_code) setFormSalesmanCode(c.salesman_code)
      if (c.route_code) setFormRouteCode(c.route_code)
      if (c.delivery_method) setFormDeliveryMethod(c.delivery_method)
      if (c.currency_code) setFormCurrencyCode(c.currency_code)
    },
    [clearFieldError, formDate]
  )

  const handleOpenCustomerLookup = useCallback(async () => {
    setCustomerLookupOpen(true)
    setCustomerSearch("")
    setLoadingCustomers(true)
    try {
      const res = await fetch(
        `/api/v1/general-sales/lookups/customers?company_code=${encodeURIComponent(formCompanyCode)}&department_code=${encodeURIComponent(formDepartmentCode)}&limit=500`
      )
      if (res.ok) setCustomerList(await res.json())
    } catch {
    } finally {
      setLoadingCustomers(false)
    }
  }, [formCompanyCode, formDepartmentCode])

  const handleCustomerCodeBlur = useCallback(async () => {
    const clean = normalizeCustomerCode(formCustomerCode)
    if (!clean) {
      setFormCustomerName("")
      setFormCustomerAddress1("")
      setFormCustomerAddress2("")
      return
    }
    try {
      const res = await fetch(
        `/api/v1/general-sales/lookups/customers?search=${encodeURIComponent(clean)}&company_code=${encodeURIComponent(formCompanyCode)}&department_code=${encodeURIComponent(formDepartmentCode)}&limit=10`
      )
      if (res.ok) {
        const list: CustomerLookupItem[] = await res.json()
        const exact = list.find((x) => normalizeCustomerCode(x.customer_code) === clean)
        if (exact) {
          applySelectedCustomer(exact)
        } else {
          setFormCustomerName("")
          setErrorFields((prev) => new Set(prev).add("customer_code"))
          setFormError(`ไม่พบรหัสลูกค้า '${formCustomerCode}' ในระบบ กรุณากด F2 เพื่อค้นหา`)
        }
      }
    } catch { }
  }, [formCustomerCode, formCompanyCode, formDepartmentCode, applySelectedCustomer])

  const handlePatchItemLine = useCallback(
    (id: string, patch: Partial<OrderLineItem>, shouldNormalize = false) => {
      if (patch.product_code !== undefined) clearFieldError(`line_prd_${id}`)
      if (patch.color_code !== undefined) clearFieldError(`line_col_${id}`)
      if (patch.warehouse !== undefined) clearFieldError(`line_whs_${id}`)
      if (patch.order_qty !== undefined || patch.qty2 !== undefined) clearFieldError(`line_qty_${id}`)
      if (patch.unit_price !== undefined || patch.price2 !== undefined) clearFieldError(`line_price_${id}`)

      setFormItems((prev) =>
        prev.map((it) => {
          if (it.id !== id || it.is_locked) return it
          const merged: OrderLineItem = { ...it, ...patch }
          const cvt = Math.max(1, Math.round(Number(merged.cvt_qty) || 1))
          if (patch.order_qty !== undefined || patch.qty2 !== undefined) {
            let q1 = Math.max(0, Math.round(Number(merged.order_qty) || 0))
            let q2 = cvt > 1 ? Math.max(0, Math.round(Number(merged.qty2) || 0)) : 0
            if (cvt > 1 && q2 >= cvt) {
              q1 += Math.floor(q2 / cvt)
              q2 = q2 % cvt
            }
            merged.order_qty = q1
            merged.qty2 = q2
            merged.balance_qty = q1
            merged.balance_qty2 = q2
          }
          if (patch.unit_price !== undefined && patch.price2 === undefined) {
            const p1 = Math.max(0, Math.round((Number(patch.unit_price) || 0) * 100) / 100)
            merged.unit_price = p1
            merged.unit_price_str = formatPriceInput(p1)
            const p2 = cvt > 1 ? Math.round((p1 / cvt) * 1000) / 1000 : 0
            merged.price2 = p2
            merged.price2_str = p2.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 })
          } else if (patch.price2 !== undefined && patch.unit_price === undefined) {
            const p2 = cvt > 1 ? Math.max(0, Math.round((Number(patch.price2) || 0) * 1000) / 1000) : 0
            merged.price2 = p2
            merged.price2_str = p2.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 })
            if (cvt > 1) {
              const p1 = Math.round(p2 * cvt * 100) / 100
              merged.unit_price = p1
              merged.unit_price_str = formatPriceInput(p1)
            }
          }
          return shouldNormalize ? normalizeLineUnitsAndPrices(merged, formProductLostPct) : merged
        })
      )
    },
    [clearFieldError, formProductLostPct]
  )

  const handleOpenFrameLookup = useCallback((lineId?: string) => {
    setActiveChassisLineId(lineId || null)
    setChassisModalOpen(true)
  }, [])

  const applyChassisToOrder = useCallback(
    (
      v: {
        chassis_no: string
        engine_no?: string
        product_code?: string
        model_name?: string
        product_name?: string
        color_code?: string
      },
      targetLineId?: string | null
    ) => {
      clearFieldError("frame_no")
      const chassisVal = (v.chassis_no || "").trim().toUpperCase()
      const engineVal = (v.engine_no || v.product_code || "").trim().toUpperCase()
      const colCode = (v.color_code || "").trim().toUpperCase()
      const cObj = colCode ? colors.find((c) => c.code === colCode) : undefined
      const desc = (v.model_name || v.product_name || "").trim()

      setFormItems((prev) => {
        const target =
          (targetLineId ? prev.find((it) => it.id === targetLineId && !it.is_locked) : undefined) ||
          prev.find((it) => !it.is_locked && !(it.chassis_no || "").trim()) ||
          prev.find((it) => !it.is_locked)
        if (!target) return prev
        if (target.seq_no === 1 || !formFrameNo.trim()) {
          setFormFrameNo(chassisVal)
          if (engineVal) setFormModelCode(engineVal)
          if (desc) setFormJobDescription(desc)
        }
        return prev.map((it) =>
          it.id === target.id
            ? {
                ...it,
                chassis_no: chassisVal,
                engine_no: engineVal || it.engine_no || "",
                ...(colCode && !it.color_code.trim()
                  ? { color_code: colCode, color_name: cObj?.name || it.color_name }
                  : {}),
              }
            : it
        )
      })
    },
    [clearFieldError, colors, formFrameNo]
  )

  const handleFrameNoBlur = useCallback(
    async (lineId?: string, rawCode?: string) => {
      const ser = (rawCode !== undefined ? rawCode : formFrameNo).trim()
      if (!ser) return
      const exact = await lookupExactChassis(ser)
      if (exact) {
        applyChassisToOrder(exact, lineId || null)
      }
    },
    [formFrameNo, applyChassisToOrder]
  )

  const handleOpenProductLookup = useCallback(async (lineId: string) => {
    setActiveProductLineId(lineId)
    setProductLookupOpen(true)
    setProductSearch("")
    setLoadingProducts(true)
    try {
      const res = await fetch("/api/v1/general-sales/lookups/products?limit=2000")
      if (res.ok) setProductList(await res.json())
    } catch {
    } finally {
      setLoadingProducts(false)
    }
  }, [])

  // Server-side debounced search for products when typing or clearing in lookup modal
  useEffect(() => {
    if (!productLookupOpen) return
    const q = productSearch.trim()
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const url = q
          ? `/api/v1/general-sales/lookups/products?search=${encodeURIComponent(q)}&limit=200`
          : `/api/v1/general-sales/lookups/products?limit=2000`
        const res = await fetch(url, { signal: controller.signal })
        if (res.ok) setProductList(await res.json())
      } catch {
      }
    }, q ? 180 : 0)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [productLookupOpen, productSearch])

  // Server-side debounced search for customers when typing or clearing in lookup modal
  useEffect(() => {
    if (!customerLookupOpen) return
    const q = customerSearch.trim()
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const url = q
          ? `/api/v1/general-sales/lookups/customers?search=${encodeURIComponent(q)}&company_code=${encodeURIComponent(formCompanyCode)}&department_code=${encodeURIComponent(formDepartmentCode)}&limit=500`
          : `/api/v1/general-sales/lookups/customers?company_code=${encodeURIComponent(formCompanyCode)}&department_code=${encodeURIComponent(formDepartmentCode)}&limit=500`
        const res = await fetch(url, { signal: controller.signal })
        if (res.ok) setCustomerList(await res.json())
      } catch {
      }
    }, q ? 180 : 0)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [customerLookupOpen, customerSearch, formCompanyCode, formDepartmentCode])

  const applyProductToLine = useCallback(
    (lineId: string, p: ProductLookupItem) => {
      clearFieldError(`line_prd_${lineId}`)
      clearFieldError(`line_price_${lineId}`)
      setFormItems((prev) =>
        prev.map((item) => {
          if (item.id !== lineId || item.is_locked) return item
          const next: OrderLineItem = {
            ...item,
            product_code: p.product_code,
            product_name: p.product_name,
            unit1: p.unit || "ชิ้น",
            unit2: p.unit2 || "",
            cvt_qty: Number(p.cvt_qty || 0),
            warehouse:
              (p.warehouse && (warehouses.length === 0 || warehouses.some((w) => w.code === p.warehouse))
                ? p.warehouse
                : "") ||
              formWarehouse ||
              "MKS",
            unit_price: Number(p.unit_price || 0),
            unit_price_str: formatPriceInput(Number(p.unit_price || 0)),
            price2: (Number(p.cvt_qty || 0) > 1 && Number(p.price2 || 0) === 0 && Number(p.unit_price || 0) > 0)
              ? Math.round((Number(p.unit_price || 0) / Number(p.cvt_qty || 1)) * 1000) / 1000
              : Number(p.price2 || 0),
            price2_str: Number(p.price2 || 0).toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 }),
            discount_pct: Number(p.discount_pct || 0),
          }
          return normalizeLineUnitsAndPrices(next, formProductLostPct)
        })
      )
    },
    [clearFieldError, formWarehouse, formProductLostPct, warehouses]
  )

  const handleProductCodeBlur = useCallback(
    async (lineId: string, code: string) => {
      const c = code.trim()
      if (!c) return
      try {
        const res = await fetch(`/api/v1/general-sales/lookups/products?search=${encodeURIComponent(c)}&limit=10`)
        if (res.ok) {
          const list: ProductLookupItem[] = await res.json()
          const exact = list.find((x) => x.product_code.trim().toUpperCase() === c.toUpperCase())
          if (exact) {
            applyProductToLine(lineId, exact)
          } else {
            setErrorFields((prev) => new Set(prev).add(`line_prd_${lineId}`))
            setFormError(`ไม่พบรหัสสินค้า '${c}' ในระบบ กรุณากด F2 เพื่อค้นหา`)
          }
        }
      } catch { }
    },
    [applyProductToLine]
  )

  useEffect(() => {
    setFormItems((prev) => prev.map((it) => normalizeLineUnitsAndPrices(it, formProductLostPct)))
  }, [formProductLostPct])

  const handleUpdateItemLine = useCallback(
    (id: string, field: keyof OrderLineItem, value: any, rawStr?: string) => {
      const patch: Partial<OrderLineItem> = { [field]: value }
      if (field === "unit_price" && rawStr !== undefined) patch.unit_price_str = rawStr
      if (field === "price2" && rawStr !== undefined) patch.price2_str = rawStr
      handlePatchItemLine(id, patch, false)
    },
    [handlePatchItemLine]
  )

  const handleCodeFieldBlur = useCallback(
    (fieldType: "BRANCH" | "SALESMAN" | "ROUTE" | "WAREHOUSE" | "CURRENCY", rawCode: string) => {
      const code = rawCode.trim().toUpperCase()
      if (!code) return
      if (fieldType === "BRANCH") {
        if (branches.length > 0 && !branches.some((b) => b.code === code)) {
          setErrorFields((prev) => new Set(prev).add("branch_code"))
          setFormError(`ไม่พบรหัสสาขา '${code}' ในระบบ กรุณากด F2 เพื่อค้นหา`)
        } else {
          clearFieldError("branch_code")
          if (!isEditMode) fetchNextDocNo(formCompanyCode, code, formDate)
        }
      } else if (fieldType === "SALESMAN") {
        if (salesmen.length > 0 && !salesmen.some((s) => s.code === code)) {
          setErrorFields((prev) => new Set(prev).add("salesman_code"))
          setFormError(`ไม่พบรหัสพนักงานขาย '${code}' ในระบบ กรุณากด F2 เพื่อค้นหา`)
        } else {
          clearFieldError("salesman_code")
        }
      } else if (fieldType === "ROUTE") {
        clearFieldError("route_code")
      } else if (fieldType === "WAREHOUSE") {
        if (warehouses.length > 0 && !warehouses.some((w) => w.code === code)) {
          setErrorFields((prev) => new Set(prev).add("warehouse"))
          setFormError(`ไม่พบรหัสคลังสินค้า '${code}' ในระบบ กรุณากด F2 เพื่อค้นหา`)
        } else {
          clearFieldError("warehouse")
        }
      } else if (fieldType === "CURRENCY") {
        const found = currencies.find((c) => c.code === code)
        if (currencies.length > 0 && !found && code !== "BHT") {
          setErrorFields((prev) => new Set(prev).add("currency_code"))
          setFormError(`ไม่พบรหัสสกุลเงิน '${code}' ในระบบ กรุณากด F2 เพื่อค้นหา`)
        } else {
          clearFieldError("currency_code")
          if (found?.val2 && found.val2 > 0) setFormExchangeRate(found.val2)
        }
      }
    },
    [branches, salesmen, routes, warehouses, currencies, clearFieldError, isEditMode, fetchNextDocNo, formCompanyCode, formDate]
  )

  const handleColorCodeBlur = useCallback(
    (lineId: string, rawCode: string) => {
      const code = rawCode.trim().toUpperCase()
      if (!code) {
        handlePatchItemLine(lineId, { color_code: "", color_name: "" })
        return
      }
      const found = colors.find((c) => c.code === code)
      if (colors.length > 0 && !found) {
        setErrorFields((prev) => new Set(prev).add(`line_col_${lineId}`))
        setFormError(`ไม่พบรหัสสี '${code}' ในระบบ กรุณากด F2 เพื่อค้นหา`)
      } else {
        handlePatchItemLine(lineId, { color_code: code, color_name: found?.name || "" })
      }
    },
    [colors, handlePatchItemLine]
  )

  const handleLineWarehouseBlur = useCallback(
    (lineId: string, rawCode: string) => {
      const code = rawCode.trim().toUpperCase()
      if (!code) return
      if (warehouses.length > 0 && !warehouses.some((w) => w.code === code)) {
        setErrorFields((prev) => new Set(prev).add(`line_whs_${lineId}`))
        setFormError(`ไม่พบรหัสคลังสินค้า '${code}' ในระบบ กรุณากด F2 เพื่อค้นหา`)
      } else {
        clearFieldError(`line_whs_${lineId}`)
      }
    },
    [warehouses, clearFieldError]
  )

  const handleNormalizeLine = useCallback(
    (id: string) => {
      setFormItems((prev) =>
        prev.map((it) => (it.id === id ? normalizeLineUnitsAndPrices(it, formProductLostPct) : it))
      )
    },
    [formProductLostPct]
  )

  const handleAddLineItem = useCallback(() => {
    setFormItems((prev) => {
      if (prev.length >= 50) {
        setFormError("รายการสินค้าต่อ 1 ใบคำสั่งซื้อระบุได้สูงสุดไม่เกิน 50 รายการ")
        return prev
      }
      const nextSeq = prev.reduce((mx, x) => Math.max(mx, x.seq_no), 0) + 1
      return [...prev, makeEmptyLine(nextSeq, formWarehouse || "MKS")]
    })
  }, [formWarehouse])

  const handleRemoveLineItem = useCallback((id: string) => {
    setFormItems((prev) => {
      const target = prev.find((x) => x.id === id)
      if (target?.is_locked) return prev
      const filtered = prev.filter((x) => x.id !== id)
      if (filtered.length === 0) return [makeEmptyLine(1, formWarehouse || "MKS")]
      return filtered.map((x, idx) => (x.is_existing ? x : { ...x, seq_no: idx + 1 }))
    })
  }, [formWarehouse])

  const displayedFormItems = useMemo(() => {
    const q = itemSearchText.trim().toLowerCase()
    if (!q) return formItems
    return formItems.filter(
      (it) =>
        it.product_code.toLowerCase().includes(q) ||
        it.product_name.toLowerCase().includes(q) ||
        it.note.toLowerCase().includes(q)
    )
  }, [formItems, itemSearchText])

  const calculatedTotals = useMemo(() => {
    const rate = Number(formExchangeRate) > 0 ? Number(formExchangeRate) : 1.0
    let totalOrderQty1 = 0
    let totalOrderQty2 = 0
    let totalProdQty1 = 0
    let totalProdQty2 = 0
    let discountTotal = 0
    let beforeVat = 0

    for (const it of formItems) {
      if ((it.status || "A") !== "A") continue
      const q1 = Number(it.order_qty) || 0
      const q2 = Number(it.qty2) || 0
      const qp1 = Number(it.prod_qty1) || 0
      const qp2 = Number(it.prod_qty2) || 0
      const u1 = Number(it.unit_price) || 0
      const u2 = Number(it.price2) || 0
      const disc = Number(it.discount_pct) || 0

      totalOrderQty1 += q1
      totalOrderQty2 += q2
      totalProdQty1 += qp1
      totalProdQty2 += qp2

      const gross = q1 * u1 + q2 * u2
      const discAmt = gross * (disc / 100) * rate
      const extraProd = (qp1 * u1 + qp2 * u2) * rate
      discountTotal += discAmt
      beforeVat += (gross * (1 - disc / 100)) * rate + extraProd
    }

    const rawSubtotal = Math.round(beforeVat * 100) / 100
    discountTotal = Math.round(discountTotal * 100) / 100
    const vatPctNum = Number(vatRate) > 0 ? Number(vatRate) : 7.0
    let calcBeforeVat = rawSubtotal
    let vat = 0
    let grandTotal = rawSubtotal
    if (formVatFlag === "N") {
      vat = 0
      grandTotal = rawSubtotal
    } else if (formVatFlag === "I") {
      grandTotal = rawSubtotal
      calcBeforeVat = Math.round(((grandTotal * 100) / (100 + vatPctNum)) * 100) / 100
      vat = Math.round((grandTotal - calcBeforeVat) * 100) / 100
    } else {
      vat = Math.round(rawSubtotal * (vatPctNum / 100) * 100) / 100
      grandTotal = Math.round((rawSubtotal + vat) * 100) / 100
    }

    return {
      totalOrderQty1,
      totalOrderQty2,
      totalProdQty1,
      totalProdQty2,
      discountTotal,
      beforeVat: calcBeforeVat,
      vat,
      grandTotal,
    }
  }, [formItems, formExchangeRate, formVatFlag, vatRate])

  const handleSaveSalesOrder = useCallback(async () => {
    if (isReadOnly || submittingOrder) return
    const errs = new Set<string>()
    const cleanCno = normalizeCustomerCode(formCustomerCode)
    if (!cleanCno) {
      errs.add("customer_code")
      setErrorFields(errs)
      setFormError("กรุณาระบุรหัสลูกค้า")
      return
    }
    if (!/^\d{2}\/\d{2}\/\d{2}$/.test(formDate.trim())) {
      errs.add("order_date")
      setErrorFields(errs)
      setFormError("กรุณาระบุวันที่ใบสั่งขายให้ถูกต้อง")
      return
    }
    if (formEtdDate.trim() && !/^\d{2}\/\d{2}\/\d{2}$/.test(formEtdDate.trim())) {
      errs.add("etd_date")
      setErrorFields(errs)
      setFormError("กรุณาระบุกำหนดส่งสินค้าให้ถูกต้อง")
      return
    }
    if (formPaymentType === "C" && Number(formCreditDays) <= 0) {
      errs.add("credit_days")
      setErrorFields(errs)
      setFormError("กรณีขายเงินเชื่อ กรุณาระบุจำนวนวันเครดิตมากกว่า 0 วัน")
      return
    }

    const nonEmptyLines = formItems.filter((it) => it.product_code.trim() !== "")
    if (nonEmptyLines.length === 0) {
      if (formItems[0]) errs.add(`line_prd_${formItems[0].id}`)
      setErrorFields(errs)
      setFormError("กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")
      return
    }

    for (const it of nonEmptyLines) {
      if (it.is_locked || (it.status || "A") === "I") continue
      if ((Number(it.order_qty) || 0) <= 0 && (Number(it.qty2) || 0) <= 0) {
        errs.add(`line_qty_${it.id}`)
        setErrorFields(errs)
        setFormError(`กรุณาระบุจำนวนสั่งขายมากกว่า 0 ในรายการลำดับที่ ${it.seq_no}`)
        return
      }
      if ((Number(it.unit_price) || 0) <= 0 && (Number(it.price2) || 0) <= 0) {
        errs.add(`line_price_${it.id}`)
        setErrorFields(errs)
        setFormError(`กรุณาระบุราคาขายต่อหน่วยมากกว่า 0 ในรายการลำดับที่ ${it.seq_no}`)
        return
      }
    }

    if (!nonEmptyLines.some((it) => (it.status || "A") === "A")) {
      setFormError("ต้องมีรายการสินค้าสถานะปกติอย่างน้อย 1 รายการ")
      return
    }

    setSubmittingOrder(true)
    setFormError(null)
    setErrorFields(new Set())

    try {
      const payload = {
        txn_month: formTxnMonth.trim(),
        order_date: formDate.trim(),
        etd_date: formEtdDate.trim() || formDate.trim(),
        eta_date: formEtaDate.trim(),
        company_code: formCompanyCode,
        branch_code: formBranchCode,
        department_code: formDepartmentCode,
        design_sample_no: Number(formDesignSampleNo) || 0,
        customer_code: cleanCno,
        payment_type: formPaymentType,
        credit_days: formPaymentType === "S" ? 0 : Number(formCreditDays) || 30,
        salesman_code: formSalesmanCode.trim(),
        frame_no: formFrameNo.trim(),
        model_code: formModelCode.trim(),
        job_description: formJobDescription.trim(),
        delivery_method: formDeliveryMethod,
        route_code: formRouteCode.trim(),
        warehouse: formWarehouse.trim() || "MKS",
        vat_flag: formVatFlag,
        product_lost_pct: Number(formProductLostPct) || 0,
        currency_code: formCurrencyCode.trim() || "BHT",
        exchange_rate: Number(formExchangeRate) || 1.0,
        remark1: formRemark1.trim(),
        remark2: formRemark2.trim(),
        remark3: formRemark3.trim(),
        user_id: formEntryUser || "Admin",
        items: nonEmptyLines.map((it) => ({
          seq_no: it.seq_no,
          product_code: it.product_code.trim(),
          warehouse: it.warehouse.trim() || formWarehouse.trim() || "MKS",
          order_qty: Number(it.order_qty) || 0,
          qty2: Number(it.qty2) || 0,
          unit_price: Number(it.unit_price) || 0,
          price2: Number(it.price2) || 0,
          discount_pct: Number(it.discount_pct) || 0,
          color_code: it.color_code.trim(),
          chassis_no: (it.chassis_no || "").trim().toUpperCase(),
          engine_no: (it.engine_no || "").trim().toUpperCase(),
          note: it.note.trim(),
          status: it.status || "A",
        })),
      }

      const res =
        isEditMode && editingOrderNo
          ? await fetch(`/api/v1/general-sales/orders/${editingOrderNo}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
          : await fetch("/api/v1/general-sales/orders", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })

      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.detail || "ไม่สามารถบันทึกใบคำสั่งซื้อลูกค้าได้")
      }

      await fetchOrders()
      setViewMode("list")
    } catch (err: any) {
      setFormError(err.message || "เกิดข้อผิดพลาดในการบันทึกใบคำสั่งซื้อลูกค้า")
    } finally {
      setSubmittingOrder(false)
    }
  }, [
    isReadOnly,
    submittingOrder,
    formCustomerCode,
    formDate,
    formEtdDate,
    formEtaDate,
    formPaymentType,
    formCreditDays,
    formItems,
    formTxnMonth,
    formCompanyCode,
    formBranchCode,
    formDepartmentCode,
    formDesignSampleNo,
    formSalesmanCode,
    formFrameNo,
    formModelCode,
    formJobDescription,
    formDeliveryMethod,
    formRouteCode,
    formWarehouse,
    formVatFlag,
    formProductLostPct,
    formCurrencyCode,
    formExchangeRate,
    formRemark1,
    formRemark2,
    formRemark3,
    formEntryUser,
    isEditMode,
    editingOrderNo,
    fetchOrders,
  ])

  const handleOpenCancelDialog = useCallback((t: Arm110CancelTarget) => {
    setCancelTarget(t)
    setCancelReason("")
    setCancelError(null)
  }, [])

  const handleConfirmCancelOrder = useCallback(async () => {
    if (!cancelTarget || cancelling) return
    setCancelling(true)
    setCancelError(null)
    try {
      const res = await fetch(`/api/v1/general-sales/orders/${cancelTarget.orderNo}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: cancelTarget.companyCode,
          branch_code: cancelTarget.branchCode,
          fiscal_year: cancelTarget.fiscalYear,
          reason: cancelReason.trim(),
          cancelled_by: formEntryUser || "Admin",
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.detail || "ไม่สามารถยกเลิกใบคำสั่งซื้อลูกค้าได้")
      }
      setCancelTarget(null)
      await fetchOrders()
      if (viewMode === "form") setViewMode("list")
    } catch (err: any) {
      setCancelError(err.message || "เกิดข้อผิดพลาดในการยกเลิกใบคำสั่งซื้อลูกค้า")
    } finally {
      setCancelling(false)
    }
  }, [cancelTarget, cancelling, cancelReason, formEntryUser, fetchOrders, viewMode])

  // Keyboard Shortcuts (F1, F3, F5, F8, F12)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        customerLookupOpen ||
        chassisModalOpen ||
        colorModalOpen ||
        productLookupOpen ||
        codeLookupType !== null ||
        printModalOpen ||
        cancelTarget !== null
      ) {
        return
      }
      if (e.key === "F1") {
        e.preventDefault()
        if (viewMode === "list") handleOpenNewOrder()
      } else if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "form") {
          setViewMode("list")
          setFormError(null)
          setErrorFields(new Set())
        } else {
          handleExitProgram()
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "list") fetchOrders()
      } else if (e.key === "F8") {
        if (viewMode === "form" && editingOrderNo) {
          e.preventDefault()
          handleOpenPrintPreview(editingOrderNo, formCompanyCode, formBranchCode, editingFiscalYear || undefined)
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "form") setViewMode("list")
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    viewMode,
    customerLookupOpen,
    chassisModalOpen,
    colorModalOpen,
    productLookupOpen,
    codeLookupType,
    printModalOpen,
    cancelTarget,
    handleOpenNewOrder,
    handleExitProgram,
    fetchOrders,
    editingOrderNo,
    formCompanyCode,
    formBranchCode,
    editingFiscalYear,
    handleOpenPrintPreview,
  ])

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase()
    if (!q) return customerList
    return customerList.filter(
      (c) =>
        c.customer_code.toLowerCase().includes(q) ||
        (c.customer_code_formatted || "").toLowerCase().includes(q) ||
        c.customer_name.toLowerCase().includes(q)
    )
  }, [customerList, customerSearch])

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase()
    if (!q) return productList
    return productList.filter(
      (p) => p.product_code.toLowerCase().includes(q) || p.product_name.toLowerCase().includes(q)
    )
  }, [productList, productSearch])

  const activeCodeLookupItems = useMemo(() => {
    let base: CodeOptionItem[] = []
    if (codeLookupType === "BRANCH") base = branches
    else if (codeLookupType === "DEPARTMENT") base = departments
    else if (codeLookupType === "ACCOUNT_TYPE") base = accountTypes
    else if (codeLookupType === "SALESMAN") base = salesmen
    else if (codeLookupType === "ROUTE") base = routes
    else if (codeLookupType === "WAREHOUSE") base = warehouses
    else if (codeLookupType === "COLOR") base = colors
    else if (codeLookupType === "CURRENCY") base = currencies
    const q = codeLookupSearch.trim().toLowerCase()
    if (!q) return base
    return base.filter((x) => x.code.toLowerCase().includes(q) || x.name.toLowerCase().includes(q))
  }, [
    codeLookupType,
    codeLookupSearch,
    branches,
    departments,
    accountTypes,
    salesmen,
    routes,
    warehouses,
    colors,
    currencies,
  ])

  const totalPages = Math.max(1, Math.ceil(orders.length / PAGE_SIZE))
  const filteredOrders = useMemo(() => {
    return orders.filter((o: any) => {
      const sts = (o.status || "A").toUpperCase()
      if (docStatusFilter !== "ALL" && sts !== docStatusFilter) return false
      if (actionFilter !== "ALL") {
        const isEditable = sts !== "I" && Boolean(o.can_edit ?? (o.is_editable !== false))
        if (actionFilter === "EDITABLE" && !isEditable) return false
        if (actionFilter === "LOCKED" && isEditable) return false
      }
      return true
    })
  }, [orders, docStatusFilter, actionFilter])

  const paginatedOrders = useMemo(
    () => filteredOrders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredOrders, page]
  )
  const totalNetAmount = useMemo(
    () =>
      orders.reduce((sum, o) => {
        if (o.status === "I" || o.status === "C" || o.is_cancelled) return sum
        return sum + (Number(o.total_amount) || 0)
      }, 0),
    [orders]
  )

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-slate-50/60 dark:bg-slate-950 overflow-hidden text-xs">
      {viewMode === "list" && (
        <div className="flex flex-col h-full p-2.5 sm:p-3 gap-2.5 overflow-hidden">
          {/* Top Header Card — Clean Title & Summary ONLY (Zero Buttons!) */}
          <div className="bg-card border border-border rounded-lg px-4 py-2.5 shadow-xs shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 flex items-center justify-center shrink-0">
                <ShoppingCart className="w-4 h-4 text-red-600 dark:text-red-400" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-foreground leading-tight">ใบคำสั่งซื้อลูกค้า</h1>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  ทั้งหมด <strong className="font-mono text-foreground">{orders.length}</strong> รายการ · ยอดรวมสะสม{" "}
                  <strong className="font-mono text-foreground">{formatCurrency(totalNetAmount)}</strong> บาท
                </p>
              </div>
            </div>
          </div>

          {/* Filter Card */}
          <div className="bg-card border border-border rounded-lg p-2.5 space-y-2 shadow-xs shrink-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">บริษัท</span>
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
                  <option value="101">ใบคำสั่งซื้อลูกค้า</option>
                </select>
              </div>
            </div>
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

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs shrink-0">
                  สถานะเอกสาร:
                </span>
                <select
                  value={docStatusFilter}
                  onChange={(e) => {
                    setDocStatusFilter(e.target.value as "ALL" | "A" | "I")
                    setPage(1)
                  }}
                  className="h-7 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold cursor-pointer shadow-xs"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="A">ปกติ</option>
                  <option value="I">ยกเลิก</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs shrink-0">
                  การจัดการ:
                </span>
                <select
                  value={actionFilter}
                  onChange={(e) => {
                    setActionFilter(e.target.value as "ALL" | "EDITABLE" | "LOCKED")
                    setPage(1)
                  }}
                  className="h-7 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold cursor-pointer shadow-xs"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="EDITABLE">แก้ไขได้</option>
                  <option value="LOCKED">ดูข้อมูลอย่างเดียว</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs shrink-0">
                  สถานะส่งของ:
                </span>
                <select
                  value={soStatusFilter}
                  onChange={(e) => setSoStatusFilter(e.target.value)}
                  className="h-7 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold cursor-pointer shadow-xs"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="OUTSTANDING">ค้างส่ง</option>
                  <option value="APPROVED">อนุมัติรอส่ง</option>
                  <option value="PARTIAL">ส่งบางส่วน</option>
                  <option value="DELIVERED">ส่งของแล้ว</option>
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
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setDateFrom("")
                    setDateTo("")
                  }}
                  className="h-7 px-2.5 text-xs shrink-0"
                >
                  แสดงทุกช่วงวันที่
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFilterCompany("99")
                    setFilterBranch("00")
                    setDepartmentFilter("ALL")
                    setSoStatusFilter("ALL")
                    setDateFrom(getFirstDayOfMonthFormatted())
                    setDateTo(getTodayFormatted())
                    setSearchQuery("")
                  }}
                  className="h-7 px-2.5 text-xs shrink-0"
                >
                  ล้างตัวกรอง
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

          {/* Subfile List Table Card */}
          <div className="flex-1 min-h-0 flex flex-col bg-card border border-border rounded-lg shadow-xs overflow-hidden">
            <div className="flex-1 overflow-auto min-h-0">
              <Table className="text-xs border-collapse">
                <TableHeader className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-800/95 backdrop-blur-xs border-b">
                  <TableRow className="h-8 hover:bg-transparent">
                    <TableHead className="w-10 text-center font-semibold text-slate-700 dark:text-slate-300">#</TableHead>
                    <TableHead className="w-16 text-center font-semibold text-slate-700 dark:text-slate-300">สถานะ</TableHead>
                    <TableHead className="w-20 text-center font-semibold text-slate-700 dark:text-slate-300">เลขที่ใบสั่งขาย</TableHead>
                    <TableHead className="w-20 text-center font-semibold text-slate-700 dark:text-slate-300">วันที่</TableHead>
                    <TableHead className="w-20 text-center font-semibold text-slate-700 dark:text-slate-300">กำหนดส่ง</TableHead>
                    <TableHead className="w-12 text-center font-semibold text-slate-700 dark:text-slate-300">แผนก</TableHead>
                    <TableHead className="font-semibold text-slate-700 dark:text-slate-300">รหัสลูกค้า / ชื่อลูกค้า</TableHead>
                    <TableHead className="w-16 text-center font-semibold text-slate-700 dark:text-slate-300">พนักงานขาย</TableHead>
                    <TableHead className="w-16 text-center font-semibold text-slate-700 dark:text-slate-300">เครดิต</TableHead>
                    <TableHead className="w-24 text-center font-semibold text-slate-700 dark:text-slate-300">สถานะส่งของ</TableHead>
                    <TableHead className="w-24 text-right font-semibold text-slate-700 dark:text-slate-300">ก่อนภาษี</TableHead>
                    <TableHead className="w-24 text-right font-semibold text-slate-700 dark:text-slate-300">รวมสุทธิ</TableHead>
                    <TableHead className="w-24 text-center font-semibold text-slate-700 dark:text-slate-300">การจัดการ</TableHead>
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
                          <TableCell className="text-center font-mono text-muted-foreground">{globalIdx}</TableCell>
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
                          <TableCell
                            className="text-center font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap"
                            title={ord.department_name ? `${ord.department_code} — ${ord.department_name}` : ord.department_code || ""}
                          >
                            {ord.department_code || "-"}
                          </TableCell>
                          <TableCell className="py-1">
                            <div className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[240px]">
                              <span className="font-mono text-slate-600 dark:text-slate-400 mr-1.5">
                                {formatCustomerCodeWithHyphen(ord.customer_code)}
                              </span>
                              {ord.customer_name}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono truncate max-w-[240px]">
                              {ord.product_code || "-"} (สั่ง {ord.total_order_qty} / ค้างส่ง {ord.total_balance_qty})
                            </div>
                          </TableCell>
                          <TableCell
                            className="text-center font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap"
                            title={ord.salesman_name ? `${ord.salesman_code} — ${ord.salesman_name}` : ord.salesman_code || ""}
                          >
                            {ord.salesman_code || "-"}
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
                                  handleOpenOrderForm(ord.order_no, ord.company_code, ord.branch_code, ord.fiscal_year)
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
                                  handleOpenPrintPreview(ord.order_no, ord.company_code, ord.branch_code, ord.fiscal_year)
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
            <div className="border-t bg-muted/5 shrink-0">
              <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
                <span className="text-muted-foreground">
                  ทั้งหมด <strong className="text-foreground font-mono">{orders.length}</strong> รายการ (แสดงหน้าละ{" "}
                  {PAGE_SIZE} แถว) · ยอดรวมสะสม{" "}
                  <strong className="text-slate-800 dark:text-slate-200 font-mono">
                    {formatCurrency(totalNetAmount)}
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
                <span className="text-[11px] text-muted-foreground">
                  ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูลใบคำสั่งซื้อลูกค้า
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
                    onClick={handleExitProgram}
                    className="h-7 text-xs bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300"
                  >
                    <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {viewMode === "form" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          {/* Clean Form Title Bar (No Top Buttons!) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center gap-2.5 shrink-0">
            <div className="w-7 h-7 rounded-md bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 flex items-center justify-center shrink-0">
              <ShoppingCart className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            </div>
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

          <Arm110HeaderCard
            isEditMode={isEditMode}
            isReadOnly={isReadOnly}
            editingOrderNo={editingOrderNo}
            nextOrderNoPreview={nextOrderNoPreview}
            isPrintedOrder={isPrintedOrder}
            companies={companies}
            branches={branches}
            departments={departments}
            warehouses={warehouses}
            currencies={currencies}
            formCompanyCode={formCompanyCode}
            setFormCompanyCode={setFormCompanyCode}
            formBranchCode={formBranchCode}
            setFormBranchCode={setFormBranchCode}
            branchNameDisplay={branchNameDisplay}
            formTxnMonth={formTxnMonth}
            setFormTxnMonth={setFormTxnMonth}
            formDepartmentCode={formDepartmentCode}
            onDepartmentChange={handleDepartmentChange}
            accountTypeDisplay={accountTypeDisplay}
            formDesignSampleNo={formDesignSampleNo}
            setFormDesignSampleNo={setFormDesignSampleNo}
            formDate={formDate}
            setFormDate={setFormDate}
            onRefreshNextDocNo={fetchNextDocNo}
            formCustomerCode={formCustomerCode}
            setFormCustomerCode={setFormCustomerCode}
            formCustomerName={formCustomerName}
            formCustomerAddress1={formCustomerAddress1}
            formCustomerAddress2={formCustomerAddress2}
            onCustomerCodeBlur={handleCustomerCodeBlur}
            onOpenCustomerLookup={handleOpenCustomerLookup}
            onClearCustomer={() => {
              setFormCustomerCode("")
              setFormCustomerName("")
              setFormCustomerAddress1("")
              setFormCustomerAddress2("")
            }}
            formPaymentType={formPaymentType}
            setFormPaymentType={setFormPaymentType}
            formCreditDays={formCreditDays}
            setFormCreditDays={setFormCreditDays}
            formSalesmanCode={formSalesmanCode}
            setFormSalesmanCode={setFormSalesmanCode}
            salesmanNameDisplay={salesmanNameDisplay}
            formFrameNo={formFrameNo}
            setFormFrameNo={setFormFrameNo}
            onFrameNoBlur={handleFrameNoBlur}
            onOpenFrameLookup={handleOpenFrameLookup}
            formModelCode={formModelCode}
            setFormModelCode={setFormModelCode}
            formJobDescription={formJobDescription}
            setFormJobDescription={setFormJobDescription}
            formDeliveryMethod={formDeliveryMethod}
            setFormDeliveryMethod={setFormDeliveryMethod}
            formRouteCode={formRouteCode}
            setFormRouteCode={setFormRouteCode}
            routeNameDisplay={routeNameDisplay}
            formEtdDate={formEtdDate}
            setFormEtdDate={setFormEtdDate}
            formEtaDate={formEtaDate}
            setFormEtaDate={setFormEtaDate}
            formWarehouse={formWarehouse}
            setFormWarehouse={setFormWarehouse}
            warehouseNameDisplay={warehouseNameDisplay}
            formVatFlag={formVatFlag}
            setFormVatFlag={setFormVatFlag}
            formCurrencyCode={formCurrencyCode}
            setFormCurrencyCode={setFormCurrencyCode}
            formExchangeRate={formExchangeRate}
            setFormExchangeRate={setFormExchangeRate}
            currencyNameDisplay={currencyNameDisplay}
            formProductLostPct={formProductLostPct}
            setFormProductLostPct={setFormProductLostPct}
            formRemark1={formRemark1}
            setFormRemark1={setFormRemark1}
            formRemark2={formRemark2}
            setFormRemark2={setFormRemark2}
            formRemark3={formRemark3}
            setFormRemark3={setFormRemark3}
            onOpenCodeLookup={(t) => {
              setActiveColorLineId(null)
              setActiveWhsLineId(null)
              setCodeLookupSearch("")
              setCodeLookupType(t)
            }}
            onCodeFieldBlur={handleCodeFieldBlur}
            formError={formError}
            errorFields={errorFields}
            clearFieldError={clearFieldError}
          />

          <Arm110ItemsCard
            isReadOnly={isReadOnly}
            formItems={formItems}
            displayedFormItems={displayedFormItems}
            itemSearchText={itemSearchText}
            setItemSearchText={setItemSearchText}
            formFrameNo={formFrameNo}
            setFormFrameNo={setFormFrameNo}
            onFrameNoBlur={handleFrameNoBlur}
            onOpenFrameLookup={handleOpenFrameLookup}
            formModelCode={formModelCode}
            setFormModelCode={setFormModelCode}
            clearFieldError={clearFieldError}
            formExchangeRate={formExchangeRate}
            formVatFlag={formVatFlag}
            vatRate={vatRate}
            calculatedTotals={calculatedTotals}
            deliveries={formDeliveries}
            errorFields={errorFields}
            onAddLineItem={handleAddLineItem}
            onRemoveLineItem={handleRemoveLineItem}
            onUpdateItemLine={handleUpdateItemLine}
            onNormalizeLine={handleNormalizeLine}
            onProductCodeBlur={handleProductCodeBlur}
            onColorCodeBlur={handleColorCodeBlur}
            onLineWarehouseBlur={handleLineWarehouseBlur}
            onOpenProductLookup={handleOpenProductLookup}
            onOpenColorLookup={(lineId) => {
              setActiveColorLineId(lineId)
              setColorModalOpen(true)
            }}
            onOpenLineWarehouseLookup={(lineId) => {
              setActiveWhsLineId(lineId)
              setActiveColorLineId(null)
              setCodeLookupSearch("")
              setCodeLookupType("WAREHOUSE")
            }}
          />

          {/* Form Bottom Action Bar */}
          <div className="shrink-0 border-t bg-card px-4 py-2 flex items-center justify-between gap-2 text-xs overflow-x-auto whitespace-nowrap">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setViewMode("list")}
              className="h-7 text-xs gap-1.5 border-slate-300 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้ารายการ (F12)
            </Button>

            <div className="text-[11px] text-muted-foreground font-mono hidden sm:block truncate">
              ผู้บันทึก : {formEntryUser} ({formDate}) | สถานะ :{" "}
              {isOrderCancelled ? "ยกเลิก" : isReadOnly ? "ส่งของแล้ว" : "ปกติ"}
            </div>

            <div className="flex items-center gap-2 shrink-0">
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
                  <Printer className="w-3.5 h-3.5" /> พิมพ์ใบสั่งขาย (F8)
                </Button>
              )}
              {isEditMode && editingOrderNo && canCancelOrder && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    handleOpenCancelDialog({
                      orderNo: editingOrderNo,
                      companyCode: formCompanyCode,
                      branchCode: formBranchCode,
                      fiscalYear: editingFiscalYear || undefined,
                      customerName: formCustomerName || formCustomerCode,
                      totalAmount: calculatedTotals.grandTotal,
                    })
                  }
                  className="h-7 text-xs gap-1 border-rose-300 text-rose-700 hover:bg-rose-50"
                >
                  <XCircle className="w-3.5 h-3.5" /> ยกเลิกใบสั่งขาย
                </Button>
              )}
              {!isReadOnly && (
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
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setViewMode("list")
                  setFormError(null)
                  setErrorFields(new Set())
                }}
                className="h-7 text-xs bg-slate-100 hover:bg-slate-200 border-slate-300"
              >
                ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}

      <Arm110PrintModal
        open={printModalOpen}
        onOpenChange={setPrintModalOpen}
        loading={modalLoading}
        selectedOrder={selectedOrder}
        onExecutePrint={handleExecutePrint}
      />

      <Arm110Modals
        customerLookupOpen={customerLookupOpen}
        setCustomerLookupOpen={setCustomerLookupOpen}
        customerSearch={customerSearch}
        setCustomerSearch={setCustomerSearch}
        loadingCustomers={loadingCustomers}
        filteredCustomers={filteredCustomers}
        onSelectCustomer={(c) => {
          applySelectedCustomer(c)
          setCustomerLookupOpen(false)
        }}
        codeLookupType={codeLookupType}
        setCodeLookupType={setCodeLookupType}
        codeLookupSearch={codeLookupSearch}
        setCodeLookupSearch={setCodeLookupSearch}
        activeCodeLookupItems={activeCodeLookupItems}
        onSelectCodeItem={(item) => {
          if (codeLookupType === "BRANCH") {
            setFormBranchCode(item.code)
            clearFieldError("branch_code")
            if (!isEditMode) fetchNextDocNo(formCompanyCode, item.code, formDate)
          } else if (codeLookupType === "DEPARTMENT") {
            handleDepartmentChange(item.code)
          } else if (codeLookupType === "ACCOUNT_TYPE") {
            const depPart = item.code.length >= 4 ? item.code.slice(2, 4) : item.code
            handleDepartmentChange(depPart)
          } else if (codeLookupType === "SALESMAN") {
            setFormSalesmanCode(item.code)
            clearFieldError("salesman_code")
          } else if (codeLookupType === "ROUTE") {
            setFormRouteCode(item.code)
            clearFieldError("route_code")
          } else if (codeLookupType === "WAREHOUSE") {
            if (activeWhsLineId) {
              handlePatchItemLine(activeWhsLineId, { warehouse: item.code })
              setActiveWhsLineId(null)
            } else {
              setFormWarehouse(item.code)
              clearFieldError("warehouse")
            }
          } else if (codeLookupType === "CURRENCY") {
            setFormCurrencyCode(item.code)
            clearFieldError("currency_code")
            if (item.val2 && item.val2 > 0) setFormExchangeRate(item.val2)
          }
          setCodeLookupType(null)
        }}
        productLookupOpen={productLookupOpen}
        setProductLookupOpen={setProductLookupOpen}
        productSearch={productSearch}
        setProductSearch={setProductSearch}
        loadingProducts={loadingProducts}
        filteredProducts={filteredProducts}
        onSelectProduct={(p) => {
          if (activeProductLineId) applyProductToLine(activeProductLineId, p)
          setProductLookupOpen(false)
          setActiveProductLineId(null)
        }}
      />

      <ChassisLookupModal
        open={chassisModalOpen}
        onOpenChange={(o) => {
          setChassisModalOpen(o)
          if (!o) setActiveChassisLineId(null)
        }}
        initialSearch={
          activeChassisLineId
            ? formItems.find((it) => it.id === activeChassisLineId)?.chassis_no || ""
            : ""
        }
        onSelect={(v) => {
          applyChassisToOrder(v, activeChassisLineId)
          setChassisModalOpen(false)
          setActiveChassisLineId(null)
        }}
      />

      <ColorLookupModal
        open={colorModalOpen}
        onOpenChange={(o) => {
          setColorModalOpen(o)
          if (!o) setActiveColorLineId(null)
        }}
        colors={colors}
        onSelect={(c) => {
          if (activeColorLineId) {
            handlePatchItemLine(activeColorLineId, { color_code: c.code, color_name: c.name })
          }
          setColorModalOpen(false)
          setActiveColorLineId(null)
        }}
      />

      <Arm110CancelModal
        target={cancelTarget}
        reason={cancelReason}
        setReason={setCancelReason}
        cancelling={cancelling}
        errorMsg={cancelError}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancelOrder}
      />
    </div>
  )
}
