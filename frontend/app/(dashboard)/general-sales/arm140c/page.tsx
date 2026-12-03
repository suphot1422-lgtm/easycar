"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  Plus,
  Printer,
  RefreshCw,
  Truck,
  XCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { cn, formatCurrency, formatDocNo, thaiBahtText } from "@/lib/utils"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { calcLevel1FromLevel2, calcLevel2FromLevel1, effectiveCvt, normalizeDualQty } from "@/lib/unit-conversion"
import {
  Arm140InvoiceRecord,
  Arm140LineItem,
  Arm140VehicleInfo,
  ChassisLookupItem,
  CurrencyOption,
  CustomerMasterItem,
  EmployeeLookupItem,
  FixedAssetLookupItem,
  GlJournalLine,
  LOCKED_INPUT_CLS,
  LookupOption,
  ProductStockLookupItem,
  TaxRegisterInfo,
  VehicleRequestLookupItem,
  as400SortCompare,
  createEmptyArm140Line,
  deriveGlPeriodFromDmy,
  getCurrentMonthStartDmy,
  getTodayDmy,
} from "./types"
import { Arm140FilterBar } from "./Arm140FilterBar"
import { Arm140CancelDialog, Arm140LookupKind, Arm140LookupModal } from "./Arm140Modals"
import { Arm140HeaderCard } from "./Arm140HeaderCard"
import { Arm140DetailTabs, Arm140TabKey } from "./Arm140DetailTabs"
import { Arm140PrintModal } from "./Arm140PrintModal"
import {
  ChassisLookupModal,
  ChassisLookupItem as GlobalChassisLookupItem,
} from "@/components/lookups/ChassisLookupModal"

const PAGE_SIZE = 10

interface RawBranchOption extends LookupOption {
  company_code?: string
}

export default function Arm140DirectDeliveryPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [screen, setScreen] = useState<"LIST" | "FORM">("LIST")
  const [lineSerialLookupIdx, setLineSerialLookupIdx] = useState<number | null>(null)
  const [formMode, setFormMode] = useState<"CREATE" | "EDIT" | "VIEW">("CREATE")
  const [activeTab, setActiveTab] = useState<Arm140TabKey>("ITEMS")

  // ข้อมูลรหัสพื้นฐาน
  const [companies, setCompanies] = useState<LookupOption[]>([{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }])
  const [allBranches, setAllBranches] = useState<RawBranchOption[]>([{ code: "00", company_code: "99", name: "สำนักงานใหญ่" }])
  const [departments, setDepartments] = useState<LookupOption[]>([{ code: "00", name: "ส่วนกลาง" }])
  const [salesmen, setSalesmen] = useState<LookupOption[]>([])
  const [routes, setRoutes] = useState<LookupOption[]>([])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([{ code: "SLS", name: "คลังฝ่ายขาย" }])
  const [colors, setColors] = useState<LookupOption[]>([])
  const [currencies, setCurrencies] = useState<CurrencyOption[]>([{ code: "BHT", name: "เงินบาท", rate: 1.0 }])
  const [frames, setFrames] = useState<ChassisLookupItem[]>([])
  const [customers, setCustomers] = useState<CustomerMasterItem[]>([])
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([])
  const [products, setProducts] = useState<ProductStockLookupItem[]>([])
  const [fixedAssets, setFixedAssets] = useState<FixedAssetLookupItem[]>([])
  const [vehicleRequests, setVehicleRequests] = useState<VehicleRequestLookupItem[]>([])

  // ตัวกรองหน้าจอที่ 1
  const [filterDocType, setFilterDocType] = useState("ALL")
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterGlPeriod, setFilterGlPeriod] = useState("")
  const [filterDepartment, setFilterDepartment] = useState("ALL")
  const [dateFrom, setDateFrom] = useState<string>(() => getCurrentMonthStartDmy())
  const [dateTo, setDateTo] = useState<string>(() => getTodayDmy())
  const [statusFilter, setStatusFilter] = useState<"ALL" | "A" | "I">("ALL")
  const [paymentFilter, setPaymentFilter] = useState("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  const [invoices, setInvoices] = useState<Arm140InvoiceRecord[]>([])
  const [totalAmountSum, setTotalAmountSum] = useState(0)
  const [loadingList, setLoadingList] = useState(false)
  const [listError, setListError] = useState("")
  const [listErrorFields, setListErrorFields] = useState<Record<string, boolean>>({})
  const [listSuccess, setListSuccess] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRowIdx, setSelectedRowIdx] = useState(0)

  // สถานะฟอร์มหน้าจอที่ 2
  const [quickJumpDocNo, setQuickJumpDocNo] = useState("")
  const [vehicleInfo, setVehicleInfo] = useState<Arm140VehicleInfo | null>(null)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [docType, setDocType] = useState<"112" | "111">("112")
  const [glPeriod, setGlPeriod] = useState(() => deriveGlPeriodFromDmy(getTodayDmy()))
  const [docNoDisplay, setDocNoDisplay] = useState("ออกเลขเมื่อบันทึก")
  const [editingDocNo, setEditingDocNo] = useState("")
  const [canEditCurrent, setCanEditCurrent] = useState(false)
  const [canCancelCurrent, setCanCancelCurrent] = useState(false)
  const [lockReasonCurrent, setLockReasonCurrent] = useState("")
  const [currentRecordForCancel, setCurrentRecordForCancel] = useState<Arm140InvoiceRecord | null>(null)
  const [isPrinted, setIsPrinted] = useState(false)

  const [invoiceDate, setInvoiceDate] = useState(() => getTodayDmy())
  const [shipDate, setShipDate] = useState(() => getTodayDmy())
  const [dueDate, setDueDate] = useState(() => getTodayDmy())

  const [customerType, setCustomerType] = useState<"2" | "1">("2")
  const [customerCode, setCustomerCode] = useState("")
  const [customerName, setCustomerName] = useState("")
  const [customerAddress1, setCustomerAddress1] = useState("")
  const [customerAddress2, setCustomerAddress2] = useState("")
  const [customerTaxId, setCustomerTaxId] = useState("")
  const [customerBranchLabel, setCustomerBranchLabel] = useState("สำนักงานใหญ่")

  const [refCustomerType, setRefCustomerType] = useState<"2" | "1">("2")
  const [refCustomerCode, setRefCustomerCode] = useState("")
  const [refCustomerName, setRefCustomerName] = useState("")
  const [refCustomerAddress1, setRefCustomerAddress1] = useState("")
  const [refCustomerAddress2, setRefCustomerAddress2] = useState("")
  const [refCustomerTaxId, setRefCustomerTaxId] = useState("")
  const [refCustomerBranchLabel, setRefCustomerBranchLabel] = useState("สำนักงานใหญ่")

  const [departmentCode, setDepartmentCode] = useState("00")
  const paymentType: "S" | "C" = docType === "111" ? "S" : "C"
  const [creditDays, setCreditDays] = useState(30)
  const [salesmanCode, setSalesmanCode] = useState("")
  const [warehouse, setWarehouse] = useState("SLS")
  const [deliveryMethod, setDeliveryMethod] = useState("L")
  const [routeCode, setRouteCode] = useState("")
  const [currencyCode, setCurrencyCode] = useState("BHT")
  const [exchangeRate, setExchangeRate] = useState(1.0)
  const [vatStatus, setVatStatus] = useState<"Y" | "I" | "N">("Y")
  const [vatType, setVatType] = useState<"1" | "2">("1")
  const [vatOverride, setVatOverride] = useState<number | null>(null)
  const [vehicleRequestNo, setVehicleRequestNo] = useState(0)
  const [chassisNo, setChassisNo] = useState("")
  const [remark1, setRemark1] = useState("")
  const [remark2, setRemark2] = useState("")
  const [remark3, setRemark3] = useState("")
  const [shippingMarks, setShippingMarks] = useState<string[]>(() => Array(10).fill(""))

  const [items, setItems] = useState<Arm140LineItem[]>(() => [createEmptyArm140Line(1, "SLS")])
  const [glEntries, setGlEntries] = useState<GlJournalLine[]>([])
  const [taxRecord, setTaxRecord] = useState<TaxRegisterInfo | null>(null)

  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState("")
  const [errorFields, setErrorFields] = useState<Record<string, boolean>>({})

  const [lookupKind, setLookupKind] = useState<Arm140LookupKind>(null)
  const [lineTargetIdx, setLineTargetIdx] = useState<number | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Arm140InvoiceRecord | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState("")
  const [printOpen, setPrintOpen] = useState(false)

  const isReadOnly = formMode === "VIEW"

  const clearFieldError = useCallback((field: string) => {
    setErrorFields((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
    setFormError("")
  }, [])

  const branchesForList = useMemo(() => {
    const map = new Map<string, LookupOption>()
    for (const b of allBranches) {
      if (!b.company_code || b.company_code === filterCompany) {
        if (!map.has(b.code)) map.set(b.code, { code: b.code, name: b.name })
      }
    }
    if (map.size === 0) map.set("00", { code: "00", name: "สำนักงานใหญ่" })
    return Array.from(map.values())
  }, [allBranches, filterCompany])

  const branchesForForm = useMemo(() => {
    const map = new Map<string, LookupOption>()
    for (const b of allBranches) {
      if (!b.company_code || b.company_code === companyCode) {
        if (!map.has(b.code)) map.set(b.code, { code: b.code, name: b.name })
      }
    }
    if (map.size === 0) map.set("00", { code: "00", name: "สำนักงานใหญ่" })
    return Array.from(map.values())
  }, [allBranches, companyCode])

  useEffect(() => {
    const loadMaster = async () => {
      try {
        const [optRes, custRes, frmRes] = await Promise.all([
          fetch(`/api/v1/general-sales/lookups/arm110-options`),
          fetch(`/api/v1/general-sales/lookups/customers?limit=500`),
          fetch(`/api/v1/general-sales/lookups/frames?limit=200`),
        ])
        if (optRes.ok) {
          const d = await optRes.json()
          if (Array.isArray(d.companies) && d.companies.length > 0) setCompanies(d.companies)
          if (Array.isArray(d.branches) && d.branches.length > 0) setAllBranches(d.branches)
          if (Array.isArray(d.departments) && d.departments.length > 0) setDepartments(d.departments)
          if (Array.isArray(d.salesmen)) setSalesmen(d.salesmen)
          if (Array.isArray(d.routes)) setRoutes(d.routes)
          if (Array.isArray(d.warehouses) && d.warehouses.length > 0) setWarehouses(d.warehouses)
          if (Array.isArray(d.colors)) setColors(d.colors)
          if (Array.isArray(d.currencies) && d.currencies.length > 0) setCurrencies(d.currencies)
        }
        if (custRes.ok) {
          const cd = await custRes.json()
          setCustomers(Array.isArray(cd) ? cd : cd.items || [])
        }
        if (frmRes.ok) {
          const fd = await frmRes.json()
          setFrames(Array.isArray(fd) ? fd : [])
        }
      } catch {
        // ใช้ค่าเริ่มต้นกรณีเครือข่ายขัดข้องชั่วคราว
      }
    }
    loadMaster()
  }, [])

  const loadAuxLookups = useCallback(async (cmp: string, brn: string, whs: string) => {
    try {
      const [empR, prdR, astR, reqR] = await Promise.all([
        fetch(`/api/v1/general-sales/arm140/lookups/employees?company_code=${cmp}&limit=200`),
        fetch(`/api/v1/general-sales/arm140/lookups/product-stock?company_code=${cmp}&warehouse=${whs || "SLS"}&limit=2000`),
        fetch(`/api/v1/general-sales/arm140/lookups/fixed-assets?company_code=${cmp}&branch_code=${brn}&limit=200`),
        fetch(`/api/v1/general-sales/arm140/lookups/vehicle-requests?company_code=${cmp}&branch_code=${brn}&limit=120`),
      ])
      if (empR.ok) setEmployees((await empR.json()).records || [])
      if (prdR.ok) setProducts((await prdR.json()).records || [])
      if (astR.ok) setFixedAssets((await astR.json()).records || [])
      if (reqR.ok) setVehicleRequests((await reqR.json()).records || [])
    } catch {
      // ดำเนินการต่อได้ตามปกติ
    }
  }, [])

  useEffect(() => {
    if (screen === "FORM") {
      loadAuxLookups(companyCode, branchCode, warehouse)
    }
  }, [screen, companyCode, branchCode, warehouse, loadAuxLookups])

  useEffect(() => {
    if (screen !== "FORM" || formMode !== "CREATE") return
    let active = true
    const previewNextNo = async () => {
      try {
        const qs = new URLSearchParams({
          company_code: companyCode || "99",
          branch_code: branchCode || "00",
          doc_type: docType || "112",
        })
        if (invoiceDate.trim()) qs.set("invoice_date", invoiceDate.trim())
        const res = await fetch(`/api/v1/general-sales/arm140/next-doc-no?${qs.toString()}`)
        if (res.ok && active) {
          const d = await res.json()
          if (d.next_doc_no) setDocNoDisplay(d.next_doc_no)
        }
      } catch {
        // แสดงค่าเริ่มต้นเมื่อตรวจสอบเลขถัดไปไม่ได้
      }
    }
    previewNextNo()
    return () => {
      active = false
    }
  }, [screen, formMode, companyCode, branchCode, docType, invoiceDate])

  const handleExitProgram = useCallback(() => {
    clearGuard()
    router.push("/general-sales")
  }, [clearGuard, router])

  const fetchInvoices = useCallback(
    async (resetPage = true) => {
      setListError("")
      setListErrorFields({})
      const gp = filterGlPeriod.trim()
      if (gp && !/^\d{2}\/\d{2}$/.test(gp)) {
        setListErrorFields({ glPeriod: true })
        setListError("รูปแบบงวดบัญชีไม่ถูกต้อง กรุณาระบุเป็น ดด/ปป เช่น 11/26")
        return
      }
      setLoadingList(true)
      try {
        const qs = new URLSearchParams({
          company_code: filterCompany,
          branch_code: filterBranch,
          include_cancelled: "true",
          status: statusFilter,
          limit: "500",
        })
        if (gp) qs.set("gl_period", gp)
        if (filterDepartment !== "ALL") qs.set("department_code", filterDepartment)
        if (filterDocType !== "ALL") qs.set("doc_type", filterDocType)
        if (paymentFilter !== "ALL") qs.set("payment_status", paymentFilter)
        if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
        if (dateTo.trim()) qs.set("date_to", dateTo.trim())
        if (searchQuery.trim()) qs.set("q", searchQuery.trim())

        const res = await fetch(`/api/v1/general-sales/arm140/invoices?${qs.toString()}`)
        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          throw new Error(err.detail || "ไม่สามารถโหลดรายการใบกำกับภาษีได้")
        }
        const data = await res.json()
        const recs: Arm140InvoiceRecord[] = Array.isArray(data.records) ? data.records : []
        recs.sort((a, b) => {
          if (b.invoice_date !== a.invoice_date) return b.invoice_date - a.invoice_date
          return as400SortCompare(b.doc_no, a.doc_no)
        })
        setInvoices(recs)
        setTotalAmountSum(Number(data.total_amount_sum) || 0)
        if (resetPage) {
          setPage(1)
          setSelectedRowIdx(0)
        }
      } catch (e: unknown) {
        setListError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
      } finally {
        setLoadingList(false)
      }
    },
    [filterCompany, filterBranch, filterGlPeriod, filterDepartment, filterDocType, statusFilter, paymentFilter, dateFrom, dateTo, searchQuery]
  )

  const handleShowAllDates = useCallback(() => {
    setDateFrom("")
    setDateTo("")
  }, [])

  const handleResetDefaults = useCallback(() => {
    setFilterCompany("99")
    setFilterBranch("00")
    setFilterGlPeriod("")
    setFilterDepartment("ALL")
    setFilterDocType("ALL")
    setDateFrom(getCurrentMonthStartDmy())
    setDateTo(getTodayDmy())
    setStatusFilter("ALL")
    setPaymentFilter("ALL")
    setSearchQuery("")
    setListError("")
    setListErrorFields({})
  }, [])

  useEffect(() => {
    fetchInvoices(true)
  }, [fetchInvoices])

  const totalPages = Math.max(1, Math.ceil(invoices.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedInvoices = useMemo(
    () => invoices.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [invoices, safePage]
  )

  const grossTotal = useMemo(
    () =>
      Math.round(
        items.reduce((sum, it) => {
          if (!it.product_code.trim()) return sum
          const amt =
            Math.round(
              (it.shipped_qty * it.unit_price + it.shipped_qty2 * it.unit_price2) *
                (1 - it.discount_pct / 100) *
                exchangeRate *
                100
            ) / 100
          return sum + amt
        }, 0) * 100
      ) / 100,
    [items, exchangeRate]
  )

  const computedVat = useMemo(() => {
    if (vatStatus === "N") return 0
    if (vatOverride !== null && vatOverride >= 0) return Math.round(vatOverride * 100) / 100
    if (vatStatus === "I") return Math.round(((grossTotal * 7) / 107) * 100) / 100
    return Math.round(grossTotal * 0.07 * 100) / 100
  }, [vatStatus, vatOverride, grossTotal])

  const subtotal = useMemo(
    () => (vatStatus === "I" ? Math.round((grossTotal - computedVat) * 100) / 100 : grossTotal),
    [grossTotal, computedVat, vatStatus]
  )

  const netTotal = useMemo(
    () => (vatStatus === "I" ? grossTotal : Math.round((subtotal + computedVat) * 100) / 100),
    [grossTotal, subtotal, computedVat, vatStatus]
  )

  const handleOpenCreate = useCallback(() => {
    const today = getTodayDmy()
    const targetBrn = filterBranch === "ALL" ? "00" : filterBranch
    const candWhs = `W${targetBrn}`
    const defWhs = warehouses.some((w) => w.code === candWhs) ? candWhs : warehouses[0]?.code || "SLS"
    setFormMode("CREATE")
    setActiveTab("ITEMS")
    setCompanyCode(filterCompany === "ALL" ? "99" : filterCompany)
    setBranchCode(targetBrn)
    setQuickJumpDocNo("")
    setVehicleInfo(null)
    setDocType("112")
    setGlPeriod(deriveGlPeriodFromDmy(today))
    setDocNoDisplay("ออกเลขเมื่อบันทึก")
    setEditingDocNo("")
    setCanEditCurrent(false)
    setCanCancelCurrent(false)
    setLockReasonCurrent("")
    setCurrentRecordForCancel(null)
    setIsPrinted(false)
    setInvoiceDate(today)
    setShipDate(today)
    setDueDate(today)
    setCustomerType("2")
    setCustomerCode("")
    setCustomerName("")
    setCustomerAddress1("")
    setCustomerAddress2("")
    setCustomerTaxId("")
    setCustomerBranchLabel("สำนักงานใหญ่")
    setRefCustomerType("2")
    setRefCustomerCode("")
    setRefCustomerName("")
    setRefCustomerAddress1("")
    setRefCustomerAddress2("")
    setRefCustomerTaxId("")
    setRefCustomerBranchLabel("สำนักงานใหญ่")
    setDepartmentCode(filterDepartment === "ALL" ? "00" : filterDepartment)
    setCreditDays(30)
    setSalesmanCode("")
    setWarehouse(defWhs)
    setDeliveryMethod("L")
    setRouteCode("")
    setCurrencyCode("BHT")
    setExchangeRate(1.0)
    setVatStatus("Y")
    setVatType("1")
    setVatOverride(null)
    setVehicleRequestNo(0)
    setChassisNo("")
    setRemark1("")
    setRemark2("")
    setRemark3("")
    setShippingMarks(Array(10).fill(""))
    setItems([createEmptyArm140Line(1, defWhs)])
    setGlEntries([])
    setTaxRecord(null)
    setFormError("")
    setErrorFields({})
    setScreen("FORM")
  }, [filterCompany, filterBranch, filterDepartment, warehouses])

  const handleOpenDetail = useCallback(
    async (rec: Arm140InvoiceRecord, modeTarget: "VIEW" | "EDIT", autoPrint = false) => {
      setListError("")
      try {
        const qs = new URLSearchParams({
          doc_type: String(rec.doc_type || "112"),
          company_code: rec.company_code || "99",
          branch_code: rec.branch_code || "00",
        })
        const res = await fetch(
          `/api/v1/general-sales/arm140/invoices/${encodeURIComponent(rec.doc_no)}?${qs.toString()}`
        )
        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          throw new Error(err.detail || "ไม่สามารถเปิดรายละเอียดเอกสารได้")
        }
        const d = await res.json()
        const h = d.header
        const effectiveMode = modeTarget === "EDIT" && !h.can_edit ? "VIEW" : modeTarget

        setFormMode(effectiveMode)
        setActiveTab("ITEMS")
        setCompanyCode(h.company_code || "99")
        setBranchCode(h.branch_code || "00")
        setDocType((h.doc_type as "112" | "111") || "112")
        setGlPeriod(h.gl_period || deriveGlPeriodFromDmy(h.invoice_date_formatted))
        setDocNoDisplay(h.doc_no)
        setEditingDocNo(h.doc_no)
        setCanEditCurrent(Boolean(h.can_edit))
        setCanCancelCurrent(Boolean(h.can_cancel))
        setLockReasonCurrent(String(h.lock_reason || ""))
        setCurrentRecordForCancel(rec)
        setIsPrinted(Boolean(h.printed))
        setInvoiceDate(h.invoice_date_formatted)
        setShipDate(h.ship_date_formatted || h.invoice_date_formatted)
        setDueDate(h.due_date_formatted || h.invoice_date_formatted)
        setCustomerType((h.customer_type as "2" | "1") || "2")
        setCustomerCode(h.customer_code || "")
        setCustomerName(h.customer_name || "")
        setCustomerAddress1(h.customer_address1 || "")
        setCustomerAddress2(h.customer_address2 || "")
        setCustomerTaxId(h.customer_tax_id || "")
        setCustomerBranchLabel(h.customer_branch_label || "สำนักงานใหญ่")
        setRefCustomerType((h.ref_customer_type as "2" | "1") || "2")
        setRefCustomerCode(h.ref_customer_code || h.customer_code || "")
        setRefCustomerName(h.ref_customer_name || h.customer_name || "")
        setRefCustomerAddress1(h.ref_customer_address1 || h.customer_address1 || "")
        setRefCustomerAddress2(h.ref_customer_address2 || h.customer_address2 || "")
        setRefCustomerTaxId(h.ref_customer_tax_id || h.customer_tax_id || "")
        setRefCustomerBranchLabel(h.ref_customer_branch_label || h.customer_branch_label || "สำนักงานใหญ่")
        setDepartmentCode(h.department_code || "00")
        setCreditDays(h.doc_type === "111" ? 0 : Number(h.credit_days) || 0)
        setSalesmanCode(h.salesman_code || "")
        setWarehouse(h.warehouse || "SLS")
        setDeliveryMethod(h.delivery_method || "L")
        setRouteCode(h.route_code || "")
        setCurrencyCode(h.currency_code || "BHT")
        setExchangeRate(Number(h.exchange_rate) || 1.0)
        const rawVSts = String(h.vat_status || "Y").trim().toUpperCase()
        const vSts: "Y" | "I" | "N" = rawVSts === "I" ? "I" : rawVSts === "N" ? "N" : "Y"
        setVatStatus(vSts)
        setVatType((h.vat_type as "1" | "2") || "1")
        setVatOverride(vSts !== "N" ? Number(d.vat_amount) : null)
        setVehicleRequestNo(Number(h.vehicle_request_no) || 0)
        setChassisNo(h.chassis_no || "")
        setRemark1(h.remark1 || "")
        setRemark2(h.remark2 || "")
        setRemark3(h.remark3 || "")
        setShippingMarks(Array.isArray(h.shipping_marks) ? h.shipping_marks : Array(10).fill(""))
        setItems(
          (d.items || []).map((ln: Record<string, unknown>, i: number) => ({
            id: `ln-${rec.doc_no}-${i}`,
            seq_no: Number(ln.seq_no) || i + 1,
            product_code: String(ln.product_code || ""),
            product_name: String(ln.product_name || ""),
            sub_description: String(ln.sub_description || ""),
            line_desc1: String(ln.line_desc1 || ""),
            line_desc2: String(ln.line_desc2 || ""),
            line_desc3: String(ln.line_desc3 || ""),
            color_code: String(ln.color_code || ""),
            serial_no: String(ln.serial_no || ""),
            engine_no: String(ln.engine_no || ""),
            is_asset: Boolean(ln.is_asset),
            asset_serial: Number(ln.asset_serial) || 0,
            asset_barcode: String(ln.asset_barcode || ""),
            asset_cost: Number(ln.asset_cost) || 0,
            asset_accum_depr: Number(ln.asset_accum_depr) || 0,
            unit1_name: String(ln.unit1_name || "ชิ้น"),
            unit2_name: String(ln.unit2_name || ""),
            conv_factor: Number(ln.conv_factor) || 0,
            stock_control: String(ln.stock_control || "N"),
            stock_qty1: 0,
            warehouse: String(ln.warehouse || h.warehouse || "SLS"),
            shipped_qty: Number(ln.shipped_qty ?? 0),
            shipped_qty2: Number(ln.shipped_qty2) || 0,
            unit_price: Number(ln.unit_price) || 0,
            unit_price2: Number(ln.unit_price2) || 0,
            discount_pct: Number(ln.discount_pct) || 0,
            carton_from: Number(ln.carton_from) || 0,
            carton_to: Number(ln.carton_to) || 0,
            package_qty: Number(ln.package_qty) || 0,
            net_weight: Number(ln.net_weight) || 0,
            gross_weight: Number(ln.gross_weight) || 0,
            pack_qty1: Number(ln.pack_qty1) || 0,
            pack_qty2: Number(ln.pack_qty2) || 0,
          }))
        )
        setGlEntries(d.gl_entries || [])
        setTaxRecord(d.tax_record || null)
        setVehicleInfo(d.vehicle_info || null)
        setQuickJumpDocNo(h.doc_no || "")
        setFormError(modeTarget === "EDIT" && !h.can_edit ? h.lock_reason || "เอกสารนี้ไม่สามารถแก้ไขได้" : "")
        setErrorFields({})
        setScreen("FORM")
        if (autoPrint) setPrintOpen(true)
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : "ไม่สามารถเปิดเอกสารได้"
        setListError(msg)
        setFormError(msg)
      }
    },
    []
  )

  const handleQuickJump = useCallback(async () => {
    const dno = quickJumpDocNo.trim()
    if (!dno) return
    await handleOpenDetail(
      {
        doc_no: dno,
        doc_no_numeric: 0,
        doc_type: docType,
        company_code: companyCode,
        branch_code: branchCode,
        department_code: departmentCode,
        invoice_date: 0,
        invoice_date_formatted: "",
        ship_date_formatted: "",
        due_date_formatted: "",
        customer_code: "",
        customer_name: "",
        ref_customer_code: "",
        status: "A",
        payment_status: "UNPAID",
        subtotal: 0,
        vat_amount: 0,
        total_amount: 0,
        balance_amount: 0,
        credit_days: 0,
        vehicle_request_no: 0,
        printed: false,
        line_count: 0,
        remark: "",
      },
      "VIEW"
    )
  }, [quickJumpDocNo, docType, companyCode, branchCode, departmentCode, handleOpenDetail])

  const handleBuyerBlur = useCallback(() => {
    const code = customerCode.trim()
    if (!code) return
    if (customerType === "1") {
      const emp = employees.find((e) => e.customer_code === code || String(e.emp_no) === code)
      if (emp) {
        setCustomerCode(emp.customer_code)
        setCustomerName(emp.name)
        setCustomerAddress1(emp.address1)
        setCustomerAddress2(emp.address2)
        setCustomerTaxId(emp.tax_id)
        setCustomerBranchLabel("บุคคลธรรมดา")
        if (!refCustomerCode) {
          setRefCustomerType("1")
          setRefCustomerCode(emp.customer_code)
          setRefCustomerName(emp.name)
          setRefCustomerAddress1(emp.address1)
          setRefCustomerAddress2(emp.address2)
          setRefCustomerTaxId(emp.tax_id)
          setRefCustomerBranchLabel("บุคคลธรรมดา")
        }
      } else {
        setErrorFields((prev) => ({ ...prev, customerCode: true }))
        setFormError(`ไม่พบรหัสผู้ซื้อ ${code} ในทะเบียนพนักงาน`)
      }
    } else {
      const c = customers.find((x) => x.customer_code === code)
      if (c) {
        setCustomerName(c.customer_name)
        setCustomerAddress1(c.address1 || "")
        setCustomerAddress2(c.address2 || "")
        if (paymentType === "C") setCreditDays(Number(c.credit_days) || 30)
        if (!refCustomerCode) {
          setRefCustomerType("2")
          setRefCustomerCode(c.customer_code)
          setRefCustomerName(c.customer_name)
          setRefCustomerAddress1(c.address1 || "")
          setRefCustomerAddress2(c.address2 || "")
        }
      } else {
        setErrorFields((prev) => ({ ...prev, customerCode: true }))
        setFormError(`ไม่พบรหัสลูกค้า ${code} ในทะเบียนลูกค้า`)
      }
    }
  }, [customerCode, customerType, employees, customers, paymentType, refCustomerCode])

  const handleRefBuyerBlur = useCallback(() => {
    const code = refCustomerCode.trim()
    if (!code) {
      setRefCustomerName(customerName)
      return
    }
    if (refCustomerType === "1") {
      const emp = employees.find((e) => e.customer_code === code || String(e.emp_no) === code)
      if (emp) {
        setRefCustomerCode(emp.customer_code)
        setRefCustomerName(emp.name)
        setRefCustomerAddress1(emp.address1)
        setRefCustomerAddress2(emp.address2)
        setRefCustomerTaxId(emp.tax_id)
        setRefCustomerBranchLabel("บุคคลธรรมดา")
      } else {
        setErrorFields((prev) => ({ ...prev, refCustomerCode: true }))
        setFormError(`ไม่พบรหัสผู้รับใบกำกับ ${code} ในทะเบียนพนักงาน`)
      }
    } else {
      const c = customers.find((x) => x.customer_code === code)
      if (c) {
        setRefCustomerName(c.customer_name)
        setRefCustomerAddress1(c.address1 || "")
        setRefCustomerAddress2(c.address2 || "")
      } else {
        setErrorFields((prev) => ({ ...prev, refCustomerCode: true }))
        setFormError(`ไม่พบรหัสผู้รับใบกำกับ ${code} ในทะเบียนลูกค้า`)
      }
    }
  }, [refCustomerCode, refCustomerType, employees, customers, customerName])

  const handleDepartmentBlur = useCallback(() => {
    const c = departmentCode.trim()
    if (!c) {
      setErrorFields((prev) => ({ ...prev, departmentCode: true }))
      setFormError("กรุณาระบุรหัสแผนก")
      return
    }
    if (departments.length > 0 && !departments.some((d) => d.code === c)) {
      setErrorFields((prev) => ({ ...prev, departmentCode: true }))
      setFormError(`ไม่พบรหัสแผนก ${c} ในระบบ`)
    }
  }, [departmentCode, departments])

  const handleSalesmanBlur = useCallback(() => {
    const c = salesmanCode.trim()
    if (c && salesmen.length > 0 && !salesmen.some((s) => s.code === c)) {
      setErrorFields((prev) => ({ ...prev, salesmanCode: true }))
      setFormError(`ไม่พบรหัสพนักงานขาย ${c} ในระบบ`)
    }
  }, [salesmanCode, salesmen])

  const handleWarehouseBlur = useCallback(() => {
    const c = warehouse.trim()
    if (c && warehouses.length > 0 && !warehouses.some((w) => w.code === c)) {
      setErrorFields((prev) => ({ ...prev, warehouse: true }))
      setFormError(`ไม่พบรหัสคลังสินค้า ${c} ในระบบ`)
    }
  }, [warehouse, warehouses])

  const handleRouteBlur = useCallback(() => {
    const c = routeCode.trim()
    if (c && routes.length > 0 && !routes.some((r) => r.code === c)) {
      setErrorFields((prev) => ({ ...prev, routeCode: true }))
      setFormError(`ไม่พบรหัสเส้นทาง ${c} ในระบบ`)
    }
  }, [routeCode, routes])

  const handleVehicleRequestBlur = useCallback(() => {
    if (!vehicleRequestNo) return
    const v = vehicleRequests.find((r) => r.request_no === vehicleRequestNo)
    if (v) {
      if (v.chassis_no && !chassisNo) setChassisNo(v.chassis_no)
      if (v.contract_no && !remark3) setRemark3(`งวด-${v.contract_no}`.slice(0, 30))
    }
  }, [vehicleRequestNo, vehicleRequests, chassisNo, remark3])

  const handleChassisBlur = useCallback(() => {
    const c = chassisNo.trim().toUpperCase()
    if (c && frames.length > 0 && !frames.some((f) => f.frame_no.toUpperCase() === c)) {
      setErrorFields((prev) => ({ ...prev, chassisNo: true }))
      setFormError(`ไม่พบเลขตัวถังรถยนต์ ${c} ในทะเบียนตัวถัง`)
    }
  }, [chassisNo, frames])

  const handleLineColorBlur = useCallback(
    (idx: number) => {
      const c = items[idx]?.color_code?.trim().toUpperCase()
      if (c && colors.length > 0 && !colors.some((x) => x.code.toUpperCase() === c)) {
        setErrorFields((prev) => ({ ...prev, items: true }))
        setFormError(`ไม่พบรหัสสี ${c} ในระบบ`)
      }
    },
    [items, colors]
  )

  const handleLineWarehouseBlur = useCallback(
    (idx: number) => {
      const w = items[idx]?.warehouse?.trim().toUpperCase()
      if (w && warehouses.length > 0 && !warehouses.some((x) => x.code.toUpperCase() === w)) {
        setErrorFields((prev) => ({ ...prev, items: true }))
        setFormError(`ไม่พบรหัสคลังสินค้า ${w} ในระบบ`)
      }
    },
    [items, warehouses]
  )

  const handleProductBlur = useCallback(
    (idx: number) => {
      const row = items[idx]
      if (!row || !row.product_code.trim()) return
      const code = row.product_code.trim().toUpperCase()
      const pr = products.find((p) => p.product_code.toUpperCase() === code)
      if (pr) {
        setItems((prev) =>
          prev.map((it, i) =>
            i === idx
              ? {
                  ...it,
                  is_asset: false,
                  product_code: pr.product_code,
                  product_name: pr.product_name,
                  line_desc1: it.line_desc1 || pr.product_name.slice(0, 30),
                  unit1_name: pr.unit1_name || "ชิ้น",
                  unit2_name: pr.unit2_name || "",
                  conv_factor: pr.conv_factor || 0,
                  stock_control: pr.stock_control || "N",
                  stock_qty1: pr.stock_qty1 || 0,
                  unit_price: it.unit_price > 0 ? it.unit_price : pr.unit_price,
                  warehouse:
                    it.warehouse ||
                    (pr.default_warehouse && (warehouses.length === 0 || warehouses.some((w) => w.code === pr.default_warehouse))
                      ? pr.default_warehouse
                      : "") ||
                    warehouse,
                }
              : it
          )
        )
        return
      }
      const ast = fixedAssets.find((a) => a.asset_code.toUpperCase() === code)
      if (ast) {
        setItems((prev) =>
          prev.map((it, i) =>
            i === idx
              ? {
                  ...it,
                  is_asset: true,
                  product_code: ast.asset_code,
                  asset_serial: ast.asset_serial,
                  asset_barcode: ast.barcode,
                  asset_cost: ast.cost_amount,
                  asset_accum_depr: ast.accum_depr,
                  product_name: ast.description1,
                  line_desc1: ast.description1.slice(0, 30),
                  line_desc2: ast.description2.slice(0, 30),
                  shipped_qty: 1,
                }
              : it
          )
        )
      }
    },
    [items, products, fixedAssets, warehouse, warehouses]
  )

  const handleSaveDocument = useCallback(async () => {
    setFormError("")
    setErrorFields({})

    if (!customerCode.trim()) {
      setErrorFields({ customerCode: true })
      setFormError("กรุณาระบุรหัสผู้ซื้อก่อนบันทึกเอกสาร")
      return
    }
    if (!departmentCode.trim()) {
      setErrorFields({ departmentCode: true })
      setFormError("กรุณาระบุรหัสแผนกก่อนบันทึกเอกสาร")
      return
    }
    const validLines = items.filter((i) => i.product_code.trim().length > 0)
    if (validLines.length === 0) {
      setErrorFields({ items: true })
      setFormError("กรุณาระบุรายการสินค้าหรือทรัพย์สินที่ต้องการจำหน่ายอย่างน้อย 1 รายการ")
      return
    }

    setSaving(true)
    try {
      const payload = {
        company_code: companyCode,
        branch_code: branchCode,
        gl_period: glPeriod,
        doc_type: docType,
        invoice_date: invoiceDate,
        ship_date: invoiceDate,
        customer_type: customerType,
        customer_code: customerCode.trim(),
        ref_customer_type: refCustomerType,
        ref_customer_code: (refCustomerCode || customerCode).trim(),
        department_code: departmentCode.trim(),
        payment_type: paymentType,
        credit_days: paymentType === "S" ? 0 : creditDays,
        salesman_code: salesmanCode.trim(),
        chassis_no: chassisNo.trim(),
        delivery_method: deliveryMethod,
        route_code: routeCode.trim(),
        warehouse: warehouse.trim(),
        currency_code: currencyCode.trim() || "BHT",
        exchange_rate: exchangeRate || 1.0,
        vat_status: vatStatus,
        vat_type: vatType,
        vat_override: vatOverride,
        vehicle_request_no: vehicleRequestNo || 0,
        remark1,
        remark2,
        remark3,
        shipping_marks: shippingMarks,
        items: validLines.map((ln, i) => ({
          seq_no: i + 1,
          product_code: ln.product_code.trim(),
          color_code: ln.color_code.trim(),
          serial_no: ln.serial_no.trim(),
          asset_serial: ln.asset_serial || 0,
          is_asset: ln.is_asset,
          shipped_qty: ln.shipped_qty,
          shipped_qty2: ln.shipped_qty2,
          unit_price: ln.unit_price,
          unit_price2: ln.unit_price2,
          discount_pct: ln.discount_pct,
          warehouse: ln.warehouse || warehouse,
          line_desc1: ln.line_desc1,
          line_desc2: ln.line_desc2,
          line_desc3: ln.line_desc3,
          carton_from: ln.carton_from,
          carton_to: ln.carton_to,
          package_qty: ln.package_qty,
          net_weight: ln.net_weight,
          gross_weight: ln.gross_weight,
          pack_qty1: ln.pack_qty1,
          pack_qty2: ln.pack_qty2,
        })),
      }

      const url =
        formMode === "EDIT" && editingDocNo
          ? `/api/v1/general-sales/arm140/invoices/${encodeURIComponent(editingDocNo)}`
          : `/api/v1/general-sales/arm140/invoices`
      const res = await fetch(url, {
        method: formMode === "EDIT" ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const rawText = await res.text()
      let data: Record<string, unknown> = {}
      try {
        data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {}
      } catch {
        data = {}
      }
      if (!res.ok) {
        let detailMsg = ""
        if (typeof data.detail === "string" && data.detail.trim()) {
          detailMsg = data.detail.trim()
        } else if (Array.isArray(data.detail)) {
          detailMsg = data.detail
            .map((d: unknown) => {
              if (d && typeof d === "object") {
                const obj = d as { loc?: unknown[]; msg?: string }
                const field = Array.isArray(obj.loc) ? obj.loc.slice(1).join(".") : ""
                return field ? `${field}: ${obj.msg || "ข้อมูลไม่ถูกต้อง"}` : String(obj.msg || "ข้อมูลไม่ถูกต้อง")
              }
              return String(d)
            })
            .join(" | ")
        } else if (typeof data.message === "string" && data.message.trim()) {
          detailMsg = data.message.trim()
        }
        const msg = detailMsg
          ? detailMsg
          : res.status === 502 || res.status === 503 || res.status === 504
            ? `ไม่สามารถบันทึกเอกสารได้ (เซิร์ฟเวอร์กำลังอัปเดตหรือตอบสนองช้า รหัส ${res.status} กรุณากดบันทึกอีกครั้ง)`
            : `ไม่สามารถบันทึกเอกสารได้ (รหัสผิดพลาด ${res.status}${rawText ? `: ${rawText.replace(/<[^>]+>/g, " ").trim().slice(0, 140)}` : ""})`
        if (msg.includes("งวด") || msg.includes("วันที่")) setErrorFields({ glPeriod: true, invoiceDate: true })
        else if (msg.includes("ผู้ซื้อ")) setErrorFields({ customerCode: true })
        else if (msg.includes("แผนก")) setErrorFields({ departmentCode: true })
        else if (msg.includes("พนักงานขาย")) setErrorFields({ salesmanCode: true })
        else if (msg.includes("คลัง")) setErrorFields({ warehouse: true })
        else if (msg.includes("เส้นทาง")) setErrorFields({ routeCode: true })
        else if (msg.includes("ตัวถัง")) setErrorFields({ chassisNo: true })
        else if (msg.includes("คำขอซื้อรถ")) setErrorFields({ vehicleRequestNo: true })
        else if (msg.includes("รายการ") || msg.includes("ราคา") || msg.includes("สี") || msg.includes("คงเหลือ")) setErrorFields({ items: true })
        setFormError(msg)
        return
      }

      setListSuccess(String(data.message || `บันทึกเอกสารเลขที่ ${data.doc_no} เรียบร้อยแล้ว`))
      setScreen("LIST")
      await fetchInvoices(false)
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSaving(false)
    }
  }, [
    customerCode, departmentCode, items, companyCode, branchCode, glPeriod, docType,
    invoiceDate, shipDate, customerType, refCustomerType, refCustomerCode, paymentType,
    creditDays, salesmanCode, chassisNo, deliveryMethod, routeCode, warehouse,
    currencyCode, exchangeRate, vatStatus, vatType, vatOverride, vehicleRequestNo,
    remark1, remark2, remark3, shippingMarks, formMode, editingDocNo, fetchInvoices,
  ])

  const handleConfirmCancel = useCallback(async () => {
    if (!cancelTarget) return
    setCancelling(true)
    setCancelError("")
    try {
      const qs = new URLSearchParams({
        doc_type: String(cancelTarget.doc_type || "112"),
        company_code: cancelTarget.company_code || "99",
        branch_code: cancelTarget.branch_code || "00",
      })
      const res = await fetch(
        `/api/v1/general-sales/arm140/invoices/${encodeURIComponent(cancelTarget.doc_no)}/cancel?${qs.toString()}`,
        { method: "POST" }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setCancelError(data.detail || "ไม่สามารถยกเลิกเอกสารได้")
        return
      }
      setCancelTarget(null)
      setListSuccess(data.message || `ยกเลิกเอกสารเลขที่ ${cancelTarget.doc_no} เรียบร้อยแล้ว`)
      setScreen("LIST")
      await fetchInvoices(false)
    } catch (e: unknown) {
      setCancelError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการยกเลิกเอกสาร")
    } finally {
      setCancelling(false)
    }
  }, [cancelTarget, fetchInvoices])

  // ปุ่มลัดคีย์บอร์ดมาตรฐาน
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (lookupKind || cancelTarget || printOpen) return
      if (screen === "LIST") {
        if (e.key === "F1") {
          e.preventDefault()
          handleOpenCreate()
        } else if (e.key === "F2") {
          e.preventDefault()
          const sel = pagedInvoices[selectedRowIdx]
          if (sel) handleOpenDetail(sel, "VIEW", true)
        } else if (e.key === "F4") {
          e.preventDefault()
          const sel = pagedInvoices[selectedRowIdx]
          if (sel && sel.status !== "I" && sel.can_cancel !== false) {
            setCancelError("")
            setCancelTarget(sel)
          }
        } else if (e.key === "F5") {
          e.preventDefault()
          const sel = pagedInvoices[selectedRowIdx]
          if (sel) handleOpenDetail(sel, "EDIT")
          else fetchInvoices(false)
        } else if (e.key === "F3") {
          e.preventDefault()
          handleExitProgram()
        }
      } else {
        if (e.key === "F9" && !e.shiftKey && !isReadOnly && !saving) {
          e.preventDefault()
          handleSaveDocument()
        } else if ((e.key === "F21" || (e.key === "F9" && e.shiftKey)) && !isReadOnly && formMode === "EDIT" && canCancelCurrent && currentRecordForCancel) {
          e.preventDefault()
          setCancelError("")
          setCancelTarget(currentRecordForCancel)
        } else if (e.key === "F12" || e.key === "F3") {
          e.preventDefault()
          setScreen("LIST")
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    lookupKind, cancelTarget, printOpen, screen, pagedInvoices, selectedRowIdx,
    handleOpenCreate, handleOpenDetail, fetchInvoices, handleExitProgram, isReadOnly,
    saving, handleSaveDocument, formMode, canCancelCurrent, currentRecordForCancel,
  ])

  const selectedInvoice = pagedInvoices[selectedRowIdx] || null

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-background">
      {screen === "LIST" ? (
        <>
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {/* หัวหน้าจอภาษาไทยล้วน ไม่มีปุ่มคำสั่งด้านบน */}
            <div className="rounded-md border bg-card px-4 py-2.5 shadow-xs flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4 text-rose-600" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  เปิดใบส่งสินค้า / ใบกำกับภาษีไม่ผ่านใบคำสั่งซื้อลูกค้า
                </h1>
                <p className="text-xs text-muted-foreground">
                  ทั้งหมด <span className="font-semibold text-foreground">{invoices.length}</span> รายการ · ยอดเงินรวมสุทธิ{" "}
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(totalAmountSum)}
                  </span>{" "}
                  บาท
                </p>
              </div>
            </div>

            <Arm140FilterBar
              companies={companies}
              branches={branchesForList}
              departments={departments}
              filterCompany={filterCompany}
              onFilterCompanyChange={setFilterCompany}
              filterBranch={filterBranch}
              onFilterBranchChange={setFilterBranch}
              filterGlPeriod={filterGlPeriod}
              onFilterGlPeriodChange={setFilterGlPeriod}
              filterDepartment={filterDepartment}
              onFilterDepartmentChange={setFilterDepartment}
              filterDocType={filterDocType}
              onFilterDocTypeChange={setFilterDocType}
              dateFrom={dateFrom}
              onDateFromChange={setDateFrom}
              dateTo={dateTo}
              onDateToChange={setDateTo}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              paymentFilter={paymentFilter}
              onPaymentFilterChange={setPaymentFilter}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              onSearch={() => fetchInvoices(true)}
              onShowAllDates={handleShowAllDates}
              onResetDefaults={handleResetDefaults}
              onOpenLookup={(k) => {
                setLineTargetIdx(null)
                setLookupKind(k)
              }}
              listError={listError}
              listSuccess={listSuccess}
              onDismissSuccess={() => setListSuccess("")}
              listErrorFields={listErrorFields}
            />







            {/* ตารางรายการใบส่งสินค้า / ใบกำกับภาษีไม่อ้างใบสั่งซื้อ */}
            <div className="rounded-md border bg-card shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <Table className="text-xs">
                  <TableHeader>
                    <TableRow className="bg-slate-100/90 dark:bg-slate-800/90">
                      <TableHead className="w-10 text-center font-bold">#</TableHead>
                      <TableHead className="w-20 text-center font-bold">สถานะ</TableHead>
                      <TableHead className="w-36 font-bold">ประเภทเอกสาร</TableHead>
                      <TableHead className="w-28 font-bold">เลขที่ใบกำกับ</TableHead>
                      <TableHead className="w-24 font-bold">วันที่เอกสาร</TableHead>
                      <TableHead className="min-w-[200px] font-bold">ผู้ซื้อ / ลูกหนี้</TableHead>
                      <TableHead className="w-28 text-center font-bold">สถานะรับชำระ</TableHead>
                      <TableHead className="w-28 text-right font-bold">ก่อนภาษี</TableHead>
                      <TableHead className="w-24 text-right font-bold">ภาษีมูลค่าเพิ่ม</TableHead>
                      <TableHead className="w-28 text-right font-bold">ยอดรวมสุทธิ</TableHead>
                      <TableHead className="min-w-[140px] font-bold">หมายเหตุ</TableHead>
                      <TableHead className="w-32 text-center font-bold">การจัดการ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingList ? (
                      <TableRow>
                        <TableCell colSpan={12} className="h-32 text-center text-muted-foreground">
                          กำลังโหลดข้อมูลรายการใบกำกับภาษี...
                        </TableCell>
                      </TableRow>
                    ) : pagedInvoices.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={12} className="h-36 text-center text-muted-foreground">
                          ไม่พบรายการใบส่งสินค้า / ใบกำกับภาษีตามเงื่อนไขที่ระบุ
                        </TableCell>
                      </TableRow>
                    ) : (
                      pagedInvoices.map((rec, idx) => {
                        const rowNo = (safePage - 1) * PAGE_SIZE + idx + 1
                        const isSelected = idx === selectedRowIdx
                        const isCancelled = rec.status === "I"
                        return (
                          <TableRow
                            key={`${rec.doc_type}-${rec.doc_no}`}
                            onClick={() => setSelectedRowIdx(idx)}
                            onDoubleClick={() =>
                              handleOpenDetail(rec, !isCancelled && rec.can_edit !== false ? "EDIT" : "VIEW")
                            }
                            className={cn(
                              "cursor-pointer transition-colors",
                              isSelected ? "bg-blue-50/90 dark:bg-blue-950/40" : "hover:bg-slate-50 dark:hover:bg-slate-900/40",
                              isCancelled && "opacity-60"
                            )}
                          >
                            <TableCell className="text-center font-mono text-muted-foreground">{rowNo}</TableCell>
                            <TableCell className="text-center">
                              {isCancelled ? (
                                <Badge variant="destructive" className="text-[10px] px-1.5">ยกเลิก</Badge>
                              ) : (
                                <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 text-[10px] px-1.5">ปกติ</Badge>
                              )}
                            </TableCell>
                            <TableCell>{rec.doc_type === "111" ? "ขายเงินสด" : "ใบส่งสินค้า / ใบกำกับ"}</TableCell>
                            <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                              {formatDocNo(rec.doc_no)}
                            </TableCell>
                            <TableCell className="font-mono">{rec.invoice_date_formatted}</TableCell>
                            <TableCell>
                              <span className="font-mono text-muted-foreground mr-1.5">{rec.customer_code}</span>
                              <span className="font-semibold">{rec.customer_name}</span>
                            </TableCell>
                            <TableCell className="text-center">
                              {rec.payment_status === "CANCELLED" ? (
                                <span className="text-rose-600 font-semibold">ยกเลิกแล้ว</span>
                              ) : rec.payment_status === "PAID" ? (
                                <span className="text-emerald-700 font-semibold">ชำระครบแล้ว</span>
                              ) : rec.payment_status === "PARTIAL" ? (
                                <span className="text-amber-700 font-semibold">ชำระบางส่วน</span>
                              ) : (
                                <span className="text-blue-700 font-semibold">ค้างชำระ</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right font-mono">{formatCurrency(rec.subtotal)}</TableCell>
                            <TableCell className="text-right font-mono">{formatCurrency(rec.vat_amount)}</TableCell>
                            <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                              {formatCurrency(rec.total_amount)}
                            </TableCell>
                            <TableCell className="truncate max-w-[180px] text-muted-foreground">{rec.remark || "-"}</TableCell>
                            <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-center gap-1">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  title={
                                    !isCancelled && rec.can_edit !== false
                                      ? "แก้ไขเอกสาร"
                                      : rec.lock_reason || "ดูรายละเอียดเอกสาร"
                                  }
                                  onClick={() =>
                                    handleOpenDetail(rec, !isCancelled && rec.can_edit !== false ? "EDIT" : "VIEW")
                                  }
                                  className={cn(
                                    "h-6 px-2 text-[11px] gap-1",
                                    !isCancelled && rec.can_edit !== false
                                      ? "border-blue-300 text-blue-700 hover:bg-blue-50"
                                      : "border-slate-300 text-slate-600 hover:bg-slate-50"
                                  )}
                                >
                                  {!isCancelled && rec.can_edit !== false ? (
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
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  title="พิมพ์ใบกำกับภาษี"
                                  onClick={() => handleOpenDetail(rec, "VIEW", true)}
                                  className="h-7 w-7 p-0 text-emerald-600 hover:bg-emerald-100"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                </Button>
                                {!isCancelled && rec.can_cancel !== false && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    title="ยกเลิกเอกสาร"
                                    onClick={() => {
                                      setCancelError("")
                                      setCancelTarget(rec)
                                    }}
                                    className="h-7 w-7 p-0 text-rose-600 hover:bg-rose-100"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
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

              {/* แถบแบ่งหน้าตาราง แสดงหน้าละ 10 แถว */}
              <div className="px-4 py-2 border-t bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between text-xs">
                <div className="text-muted-foreground">
                  ทั้งหมด <span className="font-semibold text-foreground">{invoices.length}</span> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว) · ยอดเงินรวมสุทธิ{" "}
                  <span className="font-mono font-bold text-foreground">{formatCurrency(totalAmountSum)}</span> บาท
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground mr-1">
                    หน้า <span className="font-semibold text-foreground">{safePage}</span> / {totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safePage <= 1}
                    onClick={() => {
                      setPage((p) => Math.max(1, p - 1))
                      setSelectedRowIdx(0)
                    }}
                    className="h-7 w-7 p-0"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safePage >= totalPages}
                    onClick={() => {
                      setPage((p) => Math.min(totalPages, p + 1))
                      setSelectedRowIdx(0)
                    }}
                    className="h-7 w-7 p-0"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {/* แถบปุ่มคำสั่งด้านล่างแถวเดียวของหน้าจอที่ 1 */}
          <div className="px-4 py-2 border-t border-border bg-card flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap shrink-0">
            <span className="text-[11px] text-muted-foreground">
              ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขใบส่งสินค้า / ใบกำกับภาษี
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                size="sm"
                onClick={handleOpenCreate}
                className="h-7 px-3.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                เพิ่มรายการ (F1)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExitProgram}
                className="h-7 px-3 text-xs gap-1.5 shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                ออก (F3)
              </Button>
            </div>
          </div>
        </>
      ) : (

        <>
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {/* แถบหัวหน้าจอที่ 2 บอกสถานะโหมดการทำงานชัดเจน */}
            <div className="rounded-md border bg-card px-4 py-2 shadow-xs flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-md bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex items-center justify-center">
                  <Truck className="w-4 h-4 text-blue-600" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {formMode === "CREATE"
                      ? "สร้างใบส่งสินค้า / ใบกำกับภาษีไม่ผ่านใบคำสั่งซื้อ"
                      : formMode === "EDIT"
                      ? `แก้ไขใบส่งสินค้า / ใบกำกับภาษี เลขที่ ${formatDocNo(editingDocNo)}`
                      : `แสดงรายละเอียดใบส่งสินค้า / ใบกำกับภาษี เลขที่ ${formatDocNo(editingDocNo)}`}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {formMode === "VIEW"
                      ? canEditCurrent
                        ? "โหมดดูรายละเอียดอย่างเดียว — หากต้องการแก้ไขกรุณากดปุ่มแก้ไขเอกสารด้านล่าง"
                        : lockReasonCurrent || "โหมดดูรายละเอียดอย่างเดียว — เอกสารนี้ไม่สามารถแก้ไขหรือยกเลิกได้"
                      : "กรอกข้อมูลผู้ซื้อและรายการสินค้าหรือทรัพย์สินที่จำหน่าย (สูงสุด 9 รายการต่อฉบับ)"}
                  </div>
                </div>
              </div>
              <Badge variant={formMode === "VIEW" ? "secondary" : "default"} className="text-xs">
                {formMode === "CREATE" ? "สร้างเอกสารใหม่" : formMode === "EDIT" ? "กำลังแก้ไขข้อมูล" : "ดูข้อมูลอย่างเดียว"}
              </Badge>
            </div>

            {formMode === "VIEW" && !canEditCurrent && lockReasonCurrent && (
              <div className="rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>{lockReasonCurrent}</span>
              </div>
            )}

            <Arm140HeaderCard
              mode={formMode}
              isReadOnly={isReadOnly}
              companies={companies}
              branches={branchesForForm}
              departments={departments}
              warehouses={warehouses}
              routes={routes}
              salesmen={salesmen}
              currencies={currencies}
              companyCode={companyCode}
              onCompanyChange={setCompanyCode}
              branchCode={branchCode}
              onBranchChange={setBranchCode}
              docType={docType}
              onDocTypeChange={(v) => {
                setDocType(v)
                if (v === "111") {
                  setCreditDays(0)
                } else if (creditDays === 0) {
                  const matchedCust = customers.find((x) => x.customer_code === customerCode.trim().toUpperCase())
                  setCreditDays(Number(matchedCust?.credit_days) || 30)
                }
              }}
              glPeriod={glPeriod}
              onGlPeriodChange={(v) => {
                clearFieldError("glPeriod")
                setGlPeriod(v)
              }}
              docNoDisplay={docNoDisplay}
              invoiceDate={invoiceDate}
              onInvoiceDateChange={(v) => {
                clearFieldError("invoiceDate")
                setInvoiceDate(v)
                setGlPeriod(deriveGlPeriodFromDmy(v))
              }}
              shipDate={shipDate}
              onShipDateChange={setShipDate}
              customerType={customerType}
              onCustomerTypeChange={(v) => {
                setCustomerType(v)
                setCustomerCode("")
                setCustomerName("")
              }}
              customerCode={customerCode}
              onCustomerCodeChange={(v) => {
                clearFieldError("customerCode")
                setCustomerCode(v)
              }}
              onCustomerBlur={handleBuyerBlur}
              customerName={customerName}
              customerAddress1={customerAddress1}
              customerAddress2={customerAddress2}
              refCustomerType={refCustomerType}
              onRefCustomerTypeChange={setRefCustomerType}
              refCustomerCode={refCustomerCode}
              onRefCustomerCodeChange={setRefCustomerCode}
              onRefCustomerBlur={handleRefBuyerBlur}
              refCustomerName={refCustomerName}
              departmentCode={departmentCode}
              onDepartmentChange={(v) => {
                clearFieldError("departmentCode")
                setDepartmentCode(v)
              }}
              onDepartmentBlur={handleDepartmentBlur}
              creditDays={creditDays}
              onCreditDaysChange={setCreditDays}
              salesmanCode={salesmanCode}
              onSalesmanChange={(v) => {
                clearFieldError("salesmanCode")
                setSalesmanCode(v)
              }}
              onSalesmanBlur={handleSalesmanBlur}
              warehouse={warehouse}
              onWarehouseChange={(v) => {
                clearFieldError("warehouse")
                setWarehouse(v)
              }}
              onWarehouseBlur={handleWarehouseBlur}
              deliveryMethod={deliveryMethod}
              onDeliveryMethodChange={setDeliveryMethod}
              routeCode={routeCode}
              onRouteCodeChange={(v) => {
                clearFieldError("routeCode")
                setRouteCode(v)
              }}
              onRouteBlur={handleRouteBlur}
              currencyCode={currencyCode}
              onCurrencyCodeChange={(v) => {
                setCurrencyCode(v)
                const found = currencies.find((cu) => cu.code === v)
                if (v === "BHT") setExchangeRate(1.0)
                else if (found && found.rate > 0) setExchangeRate(found.rate)
              }}
              exchangeRate={exchangeRate}
              onExchangeRateChange={setExchangeRate}
              vatStatus={vatStatus}
              onVatStatusChange={(v) => {
                setVatStatus(v)
                setVatOverride(null)
              }}
              vatType={vatType}
              onVatTypeChange={setVatType}
              vehicleRequestNo={vehicleRequestNo}
              onVehicleRequestNoChange={(v) => {
                clearFieldError("vehicleRequestNo")
                setVehicleRequestNo(v)
              }}
              onVehicleRequestBlur={handleVehicleRequestBlur}
              chassisNo={chassisNo}
              onChassisNoChange={(v) => {
                clearFieldError("chassisNo")
                setChassisNo(v)
              }}
              onChassisBlur={handleChassisBlur}
              quickJumpDocNo={quickJumpDocNo}
              onQuickJumpDocNoChange={setQuickJumpDocNo}
              onQuickJumpSubmit={handleQuickJump}
              remark1={remark1}
              onRemark1Change={setRemark1}
              remark2={remark2}
              onRemark2Change={setRemark2}
              remark3={remark3}
              onRemark3Change={setRemark3}
              onOpenLookup={(k) => {
                setLineTargetIdx(null)
                setLookupKind(k)
              }}
              formError={formError}
              errorFields={errorFields}
            />

            <Arm140DetailTabs
              activeTab={activeTab}
              onTabChange={setActiveTab}
              isReadOnly={isReadOnly}
              items={items}
              onAddEmptyLine={() => {
                if (items.length >= 9) return
                setItems((prev) => [...prev, createEmptyArm140Line(prev.length + 1, warehouse)])
              }}
              onOpenAddFixedAsset={() => {
                setLineTargetIdx(null)
                setLookupKind("FIXED_ASSET")
              }}
              onUpdateItem={(idx, key, val) => {
                clearFieldError("items")
                setItems((prev) =>
                  prev.map((it, i) => {
                    if (i !== idx) return it
                    const next = { ...it, [key]: val }
                    const cvt = effectiveCvt(next.conv_factor)
                    if (key === "shipped_qty") {
                      next.shipped_qty = Math.max(0, Math.round(Number(val) || 0))
                    } else if (key === "shipped_qty2") {
                      next.shipped_qty2 = cvt > 1 ? Math.max(0, Math.round(Number(val) || 0)) : 0
                    } else if (key === "unit_price") {
                      const p1 = Math.max(0, Math.round((Number(val) || 0) * 100) / 100)
                      next.unit_price = p1
                      next.unit_price2 = calcLevel2FromLevel1(p1, cvt)
                    } else if (key === "unit_price2") {
                      const p2 = cvt > 1 ? Math.max(0, Math.round((Number(val) || 0) * 1000) / 1000) : 0
                      next.unit_price2 = p2
                      if (cvt > 1) {
                        next.unit_price = calcLevel1FromLevel2(p2, cvt)
                      }
                    }
                    return next
                  })
                )
                if (
                  key === "shipped_qty" ||
                  key === "shipped_qty2" ||
                  key === "unit_price" ||
                  key === "unit_price2" ||
                  key === "discount_pct"
                ) {
                  setVatOverride(null)
                }
              }}
              onNormalizeQtyBlur={(idx) => {
                setItems((prev) =>
                  prev.map((it, i) => {
                    if (i !== idx) return it
                    const cvt = effectiveCvt(it.conv_factor)
                    const norm = normalizeDualQty(it.shipped_qty, it.shipped_qty2, cvt)
                    if (norm.qty1 === Number(it.shipped_qty || 0) && norm.qty2 === Number(it.shipped_qty2 || 0)) return it
                    return { ...it, shipped_qty: norm.qty1, shipped_qty2: norm.qty2 }
                  })
                )
              }}
              onRemoveItem={(idx) => {
                setItems((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)))
                setVatOverride(null)
              }}
              onProductBlur={handleProductBlur}
              onColorBlur={handleLineColorBlur}
              onWarehouseBlur={handleLineWarehouseBlur}
              onOpenLineProductLookup={(idx) => {
                setLineTargetIdx(idx)
                setLookupKind("PRODUCT")
              }}
              onOpenLineAssetLookup={(idx) => {
                setLineTargetIdx(idx)
                setLookupKind("FIXED_ASSET")
              }}
              onOpenLineColorLookup={(idx) => {
                setLineTargetIdx(idx)
                setLookupKind("COLOR")
              }}
              onOpenLineWarehouseLookup={(idx) => {
                setLineTargetIdx(idx)
                setLookupKind("WAREHOUSE")
              }}
              onOpenLineSerialLookup={(idx) => setLineSerialLookupIdx(idx)}
              shippingMarks={shippingMarks}
              onUpdateShippingMark={(idx, val) =>
                setShippingMarks((prev) => prev.map((m, i) => (i === idx ? val : m)))
              }
              glEntries={glEntries}
              taxRecord={taxRecord}
              subtotal={subtotal}
              vatAmount={computedVat}
              netTotal={netTotal}
              vatStatus={vatStatus}
              vatType={vatType}
              exchangeRate={exchangeRate}
              hasItemsError={Boolean(errorFields.items)}
            />

            {/* แถบสรุปมูลค่าก่อนภาษี ภาษีมูลค่าเพิ่ม และยอดสุทธิ */}
            <div className="rounded-md border bg-card px-4 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="font-semibold text-slate-700 dark:text-slate-300">
                จำนวนเงินตัวอักษร: <span className="text-blue-700 dark:text-blue-400">({thaiBahtText(netTotal)})</span>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <div>
                  <span className="text-muted-foreground mr-1.5">มูลค่าก่อนภาษี:</span>
                  <span className="font-mono font-bold text-red-700 dark:text-red-400">{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground">ภาษีมูลค่าเพิ่ม:</span>
                  <div className="w-28">
                    <AS400AmountInput
                      decimals={2}
                      disabled={isReadOnly || vatStatus === "N"}
                      value={computedVat}
                      onChange={(v) => setVatOverride(Math.max(0, v))}
                      className={cn("h-7 text-xs", (isReadOnly || vatStatus === "N") && LOCKED_INPUT_CLS)}
                    />
                  </div>
                </div>
                <div className="pl-2 border-l border-border">
                  <span className="text-muted-foreground mr-1.5">ยอดรวมสุทธิ:</span>
                  <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(netTotal)} บาท
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* แถบปุ่มคำสั่งด้านล่างแถวเดียวของหน้าจอที่ 2 (แยกโหมดดูข้อมูลอย่างเดียวออกจากโหมดแก้ไข) */}
          <div className="px-4 py-2 border-t border-border bg-card flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap shrink-0">
            <div className="flex items-center gap-2">
              {!isReadOnly && (
                <Button
                  type="button"
                  size="sm"
                  disabled={saving}
                  onClick={handleSaveDocument}
                  className="h-8 px-4 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  {saving ? "กำลังบันทึก..." : formMode === "EDIT" ? "บันทึกการแก้ไข (F9)" : "บันทึกเอกสาร (F9)"}
                </Button>
              )}

              {isReadOnly && canEditCurrent && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setFormMode("EDIT")}
                  className="h-8 px-3.5 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  แก้ไขเอกสาร
                </Button>
              )}

              {formMode !== "CREATE" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPrintOpen(true)}
                  className="h-8 px-3 text-xs gap-1.5 font-semibold"
                >
                  <Printer className="w-3.5 h-3.5 text-emerald-600" />
                  พิมพ์ใบส่งสินค้า / ใบกำกับภาษี
                </Button>
              )}

              {!isReadOnly && formMode === "EDIT" && canCancelCurrent && currentRecordForCancel && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCancelError("")
                    setCancelTarget(currentRecordForCancel)
                  }}
                  className="h-8 px-3 text-xs border-rose-300 text-rose-700 hover:bg-rose-50 gap-1.5 font-semibold"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  ยกเลิกเอกสาร (F21)
                </Button>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setScreen("LIST")}
              className="h-8 px-3 text-xs gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              กลับหน้ารายการ (F12)
            </Button>
          </div>
        </>
      )}

      {/* หน้าต่างค้นหาข้อมูล */}
      <Arm140LookupModal
        kind={lookupKind}
        onClose={() => {
          setLookupKind(null)
          setLineTargetIdx(null)
        }}
        customers={customers}
        employees={employees}
        companies={companies}
        branches={screen === "LIST" ? branchesForList : branchesForForm}
        departments={departments}
        salesmen={salesmen}
        warehouses={warehouses}
        routes={routes}
        colors={colors}
        frames={frames}
        products={products}
        fixedAssets={fixedAssets}
        vehicleRequests={vehicleRequests}
        onSelectCustomer={(c, isBillTo) => {
          if (isBillTo) {
            setRefCustomerType("2")
            setRefCustomerCode(c.customer_code)
            setRefCustomerName(c.customer_name)
            setRefCustomerAddress1(c.address1 || "")
            setRefCustomerAddress2(c.address2 || "")
          } else {
            clearFieldError("customerCode")
            setCustomerType("2")
            setCustomerCode(c.customer_code)
            setCustomerName(c.customer_name)
            setCustomerAddress1(c.address1 || "")
            setCustomerAddress2(c.address2 || "")
            if (paymentType === "C") setCreditDays(Number(c.credit_days) || 30)
            if (!refCustomerCode) {
              setRefCustomerType("2")
              setRefCustomerCode(c.customer_code)
              setRefCustomerName(c.customer_name)
              setRefCustomerAddress1(c.address1 || "")
              setRefCustomerAddress2(c.address2 || "")
            }
          }
        }}
        onSelectEmployee={(e, isBillTo) => {
          if (isBillTo) {
            setRefCustomerType("1")
            setRefCustomerCode(e.customer_code)
            setRefCustomerName(e.name)
            setRefCustomerAddress1(e.address1)
            setRefCustomerAddress2(e.address2)
            setRefCustomerTaxId(e.tax_id)
            setRefCustomerBranchLabel("บุคคลธรรมดา")
          } else {
            clearFieldError("customerCode")
            setCustomerType("1")
            setCustomerCode(e.customer_code)
            setCustomerName(e.name)
            setCustomerAddress1(e.address1)
            setCustomerAddress2(e.address2)
            setCustomerTaxId(e.tax_id)
            setCustomerBranchLabel("บุคคลธรรมดา")
            if (!refCustomerCode) {
              setRefCustomerType("1")
              setRefCustomerCode(e.customer_code)
              setRefCustomerName(e.name)
              setRefCustomerAddress1(e.address1)
              setRefCustomerAddress2(e.address2)
              setRefCustomerTaxId(e.tax_id)
              setRefCustomerBranchLabel("บุคคลธรรมดา")
            }
          }
        }}
        onSelectChassis={(f) => {
          clearFieldError("chassisNo")
          setChassisNo(f.frame_no)
        }}
        onSelectCode={(k, code) => {
          if (k === "COMPANY") {
            setFilterCompany(code)
          } else if (k === "BRANCH") {
            setFilterBranch(code)
          } else if (k === "FILTER_DEPARTMENT") {
            setFilterDepartment(code)
          } else if (k === "DEPARTMENT") {
            clearFieldError("departmentCode")
            setDepartmentCode(code)
          } else if (k === "SALESMAN") {
            clearFieldError("salesmanCode")
            setSalesmanCode(code)
          } else if (k === "ROUTE") {
            clearFieldError("routeCode")
            setRouteCode(code)
          } else if (k === "WAREHOUSE") {
            if (lineTargetIdx !== null) {
              setItems((prev) => prev.map((it, i) => (i === lineTargetIdx ? { ...it, warehouse: code } : it)))
            } else {
              clearFieldError("warehouse")
              setWarehouse(code)
            }
          } else if (k === "COLOR" && lineTargetIdx !== null) {
            setItems((prev) => prev.map((it, i) => (i === lineTargetIdx ? { ...it, color_code: code } : it)))
          }
        }}
        onSelectProduct={(pr) => {
          clearFieldError("items")
          const target = lineTargetIdx !== null ? lineTargetIdx : items.findIndex((x) => !x.product_code.trim())
          if (target >= 0) {
            setItems((prev) =>
              prev.map((it, i) =>
                i === target
                  ? {
                      ...it,
                      is_asset: false,
                      product_code: pr.product_code,
                      product_name: pr.product_name,
                      line_desc1: pr.product_name.slice(0, 30),
                      unit1_name: pr.unit1_name || "ชิ้น",
                      unit2_name: pr.unit2_name || "",
                      conv_factor: pr.conv_factor || 0,
                      stock_control: pr.stock_control || "N",
                      stock_qty1: pr.stock_qty1 || 0,
                      unit_price: pr.unit_price,
                      warehouse:
                        (pr.default_warehouse && (warehouses.length === 0 || warehouses.some((w) => w.code === pr.default_warehouse))
                          ? pr.default_warehouse
                          : "") || warehouse,
                    }
                  : it
              )
            )
          } else if (items.length < 9) {
            const safeWhs =
              (pr.default_warehouse && (warehouses.length === 0 || warehouses.some((w) => w.code === pr.default_warehouse))
                ? pr.default_warehouse
                : "") || warehouse
            const nextLn = createEmptyArm140Line(items.length + 1, safeWhs)
            nextLn.product_code = pr.product_code
            nextLn.product_name = pr.product_name
            nextLn.line_desc1 = pr.product_name.slice(0, 30)
            nextLn.unit1_name = pr.unit1_name || "ชิ้น"
            nextLn.unit_price = pr.unit_price
            setItems((prev) => [...prev, nextLn])
          }
          setVatOverride(null)
        }}
        onSelectFixedAsset={(ast) => {
          clearFieldError("items")
          const fillAsset = (base: Arm140LineItem): Arm140LineItem => ({
            ...base,
            is_asset: true,
            product_code: ast.asset_code,
            asset_serial: ast.asset_serial,
            asset_barcode: ast.barcode,
            asset_cost: ast.cost_amount,
            asset_accum_depr: ast.accum_depr,
            product_name: ast.description1,
            line_desc1: ast.description1.slice(0, 30),
            line_desc2: ast.description2.slice(0, 30),
            unit1_name: "รายการ",
            shipped_qty: 1,
            shipped_qty2: 0,
            unit_price: base.unit_price > 0 ? base.unit_price : ast.net_book_value,
          })
          const target = lineTargetIdx !== null ? lineTargetIdx : items.findIndex((x) => !x.product_code.trim())
          if (target >= 0) {
            setItems((prev) => prev.map((it, i) => (i === target ? fillAsset(it) : it)))
          } else if (items.length < 9) {
            setItems((prev) => [...prev, fillAsset(createEmptyArm140Line(prev.length + 1, warehouse))])
          }
          setVatOverride(null)
        }}
        onSelectVehicleRequest={(v) => {
          setVehicleRequestNo(v.request_no)
          if (v.chassis_no) setChassisNo(v.chassis_no)
          if (v.contract_no && !remark3) setRemark3(`งวด-${v.contract_no}`.slice(0, 30))
          if (v.note2) {
            setShippingMarks((prev) => prev.map((m, i) => (i === 0 && !m ? v.note2.slice(0, 30) : m)))
          }
        }}
      />

      <Arm140CancelDialog
        target={cancelTarget}
        cancelling={cancelling}
        errorMsg={cancelError}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />

      <ChassisLookupModal
        open={lineSerialLookupIdx !== null}
        onOpenChange={(open) => {
          if (!open) setLineSerialLookupIdx(null)
        }}
        initialSearch={lineSerialLookupIdx !== null ? items[lineSerialLookupIdx]?.serial_no || "" : ""}
        onSelect={(v: GlobalChassisLookupItem) => {
          if (lineSerialLookupIdx !== null) {
            setItems((prev) =>
              prev.map((it, idx) =>
                idx === lineSerialLookupIdx
                  ? {
                      ...it,
                      serial_no: v.chassis_no,
                      engine_no: v.engine_no || "",
                      color_code: it.color_code || v.color_code || "",
                    }
                  : it
              )
            )
          }
          setLineSerialLookupIdx(null)
        }}
      />

      <Arm140PrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        docNo={editingDocNo || docNoDisplay}
        docType={docType}
        companyCode={companyCode}
        companyName={companies.find((c) => c.code === companyCode)?.name || ""}
        branchCode={branchCode}
        branchName={branchesForForm.find((b) => b.code === branchCode)?.name || ""}
        invoiceDate={invoiceDate}
        shipDate={shipDate}
        dueDate={dueDate}
        creditDays={paymentType === "S" ? 0 : creditDays}
        buyerCode={refCustomerCode || customerCode}
        buyerName={refCustomerName || customerName}
        buyerAddress1={refCustomerAddress1 || customerAddress1}
        buyerAddress2={refCustomerAddress2 || customerAddress2}
        buyerTaxId={refCustomerTaxId || customerTaxId}
        buyerBranchLabel={refCustomerBranchLabel || customerBranchLabel}
        departmentCode={departmentCode}
        departmentName={departments.find((d) => d.code === departmentCode)?.name || ""}
        deliveryMethod={deliveryMethod}
        chassisNo={chassisNo}
        vehicleRequestNo={vehicleRequestNo}
        vatStatus={vatStatus}
        vatType={vatType}
        remark1={remark1}
        remark2={remark2}
        remark3={remark3}
        shippingMarks={shippingMarks}
        items={items}
        exchangeRate={exchangeRate}
        subtotal={subtotal}
        vatAmount={computedVat}
        netTotal={netTotal}
        isPrinted={isPrinted}
        vehicleInfo={vehicleInfo}
        glEntries={glEntries}
        onMarkedPrinted={() => setIsPrinted(true)}
      />
    </div>
  )
}
