"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  RefreshCw,
  Printer,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Plus,
  Truck,
  Eye,
  Edit3,
  XCircle,
  Check,
} from "lucide-react"
import { useNavigationGuard } from "@/lib/navigation-guard"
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
import { ChassisLookupModal, ChassisLookupItem } from "@/components/lookups/ChassisLookupModal"
import { cn, formatCurrency, formatDocNo, thaiBahtText } from "@/lib/utils"
import { effectiveCvt, normalizeDualQty } from "@/lib/unit-conversion"
import {
  CurrencyOption,
  CustomerMasterItem,
  DeliveryLineItem,
  GlJournalLine,
  InvoiceRecord,
  LOCKED_INPUT_CLS,
  LookupOption,
  PendingSalesOrder,
  PendingSalesOrderItem,
  TaxRegisterInfo,
  deriveGlPeriodFromDmy,
  dmyToIsoFilter,
  formatCustomerHyphen,
  getCurrentMonthStartDmy,
  getTodayDmy,
  isCompleteOrEmptyDate,
} from "./types"
import { Arm130FilterBar } from "./Arm130FilterBar"
import {
  Arm130CancelDialog,
  Arm130CodeLookupModal,
  Arm130PendingSoModal,
  CodeLookupKind,
} from "./Arm130Modals"
import { Arm130HeaderCard } from "./Arm130HeaderCard"
import { Arm130DetailTabs, Arm130TabKey } from "./Arm130DetailTabs"
import { Arm130PrintModal } from "./Arm130PrintModal"

const PAGE_SIZE = 10

function mapPendingItemToLine(it: PendingSalesOrderItem): DeliveryLineItem {
  return {
    id: `${it.order_no}-${it.seq_no}`,
    order_no: it.order_no,
    seq_no: it.seq_no,
    ref_order_date: it.order_date_formatted || "",
    product_code: it.product_code,
    product_name: it.product_name,
    color_code: it.color_code || "",
    serial_no: (it.serial_no || "").trim(),
    engine_no: (it.engine_no || "").trim(),
    serial_locked: Boolean((it.serial_no || "").trim()),
    unit1_name: it.unit1_name || "ชิ้น",
    unit2_name: it.unit2_name || "",
    conv_factor: Number(it.conv_factor) || 0,
    stock_flag: it.stock_control || it.stock_flag || "N",
    stock_qty1: Number(it.stock_qty1) || 0,
    stock_qty2: Number(it.stock_qty2) || 0,
    warehouse: it.warehouse || "MKS",
    order_qty: Number(it.order_qty) || 0,
    order_qty2: Number(it.order_qty2) || 0,
    max_qty: Number(it.balance_qty) || 0,
    max_qty2: Number(it.balance_qty2) || 0,
    shipped_qty: Number(it.balance_qty) || 0,
    shipped_qty2: Number(it.balance_qty2) || 0,
    unit_price: Number(it.unit_price) || 0,
    unit_price2: Number(it.unit_price2) || 0,
    discount_pct: Number(it.discount_pct) || 0,
    carton_from: 0,
    carton_to: 0,
    package_qty: 0,
    net_weight: 0,
    gross_weight: 0,
    line_remark1: it.line_remark1 || it.note || "",
    line_remark2: it.line_remark2 || it.note2 || "",
  }
}

export default function Arm130SoDeliveryPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const handleExitProgram = useCallback(() => {
    clearGuard()
    router.push("/general-sales")
  }, [clearGuard, router])

  // สลับโหมดหน้าจอรายการหลักและหน้าจอบันทึกรายละเอียด
  const [screen, setScreen] = useState<"LIST" | "FORM">("LIST")
  const [formMode, setFormMode] = useState<"CREATE" | "EDIT" | "VIEW">("CREATE")
  const [activeTab, setActiveTab] = useState<Arm130TabKey>("ITEMS")

  // ข้อมูลตัวเลือกพื้นฐานจากฐานข้อมูล
  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
  ])
  const [filterBranches, setFilterBranches] = useState<LookupOption[]>([
    { code: "00", name: "สำนักงานใหญ่" },
  ])
  const [formBranches, setFormBranches] = useState<LookupOption[]>([
    { code: "00", name: "สำนักงานใหญ่" },
  ])
  const [departments, setDepartments] = useState<LookupOption[]>([
    { code: "00", name: "ส่วนกลาง" },
  ])
  const [accountTypes, setAccountTypes] = useState<LookupOption[]>([])
  const [routes, setRoutes] = useState<LookupOption[]>([])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([
    { code: "MKS", name: "คลังสินค้าหลัก" },
  ])
  const [colors, setColors] = useState<LookupOption[]>([])
  const [currencies, setCurrencies] = useState<CurrencyOption[]>([
    { code: "BHT", name: "บาท", rate: 1 },
  ])
  const [customers, setCustomers] = useState<CustomerMasterItem[]>([])

  // ตัวกรองหน้าจอที่ 1 (ตารางรายการใบส่งสินค้า)
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterGlPeriod, setFilterGlPeriod] = useState("")
  const [filterDepartment, setFilterDepartment] = useState("ALL")
  const [filterDocCode, setFilterDocCode] = useState("112")
  const [dateFrom, setDateFrom] = useState<string>(() => getCurrentMonthStartDmy())
  const [dateTo, setDateTo] = useState<string>(() => getTodayDmy())
  const [statusFilter, setStatusFilter] = useState<"ALL" | "A" | "I">("ALL")
  const [arStatusFilter, setArStatusFilter] = useState<"ALL" | "OPEN" | "SETTLED">("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  const [invoices, setInvoices] = useState<InvoiceRecord[]>([])
  const [totalAmountSum, setTotalAmountSum] = useState(0)
  const [loadingList, setLoadingList] = useState(false)
  const [listError, setListError] = useState<string | null>(null)
  const [listSuccess, setListSuccess] = useState<string | null>(null)
  const [listErrorFields, setListErrorFields] = useState<Record<string, boolean>>({})
  const [page, setPage] = useState(1)
  const [selectedRowIdx, setSelectedRowIdx] = useState<number>(0)

  // สถานะฟอร์มหน้าจอที่ 2
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [glPeriod, setGlPeriod] = useState(() => deriveGlPeriodFromDmy(getTodayDmy()))
  const [docNoDisplay, setDocNoDisplay] = useState("ออกเลขเมื่อบันทึก")
  const [quickJumpDocNo, setQuickJumpDocNo] = useState("")
  const [editingDocNo, setEditingDocNo] = useState("")
  const [canEditCurrent, setCanEditCurrent] = useState(false)
  const [canCancelCurrent, setCanCancelCurrent] = useState(false)
  const [currentRecordForCancel, setCurrentRecordForCancel] = useState<InvoiceRecord | null>(null)
  const [isPrinted, setIsPrinted] = useState(false)

  const [invoiceDate, setInvoiceDate] = useState(() => getTodayDmy())
  const [shipDate, setShipDate] = useState(() => getTodayDmy())
  const [customerCode, setCustomerCode] = useState("")
  const [customerName, setCustomerName] = useState("")
  const [customerEngName, setCustomerEngName] = useState("")
  const [customerAddress1, setCustomerAddress1] = useState("")
  const [customerAddress2, setCustomerAddress2] = useState("")
  const [customerRegAddress, setCustomerRegAddress] = useState("")
  const [customerTaxId, setCustomerTaxId] = useState("")
  const [customerBranchLabel, setCustomerBranchLabel] = useState("สำนักงานใหญ่")

  const [shipToCustomer, setShipToCustomer] = useState("")
  const [shipToCustomerName, setShipToCustomerName] = useState("")
  const [departmentCode, setDepartmentCode] = useState("00")
  const [accountTypeNameState, setAccountTypeNameState] = useState("")
  const [deliveryMethod, setDeliveryMethod] = useState("L")
  const [shipFrom, setShipFrom] = useState("")
  const [shipTo, setShipTo] = useState("")
  const [creditDays, setCreditDays] = useState(30)
  const [currencyCode, setCurrencyCode] = useState("BHT")
  const [exchangeRate, setExchangeRate] = useState(1.0)

  const [refInvNo, setRefInvNo] = useState("")
  const [refInvDate, setRefInvDate] = useState("")
  const [refInvAmount, setRefInvAmount] = useState(0)
  const [installmentNo, setInstallmentNo] = useState(0)
  const [installmentTotal, setInstallmentTotal] = useState("")
  const [conditionText, setConditionText] = useState("")

  const [vatStatus, setVatStatus] = useState<"Y" | "I" | "N">("Y")
  const [vatType, setVatType] = useState<"1" | "2">("1")
  const [vatOverride, setVatOverride] = useState<number | null>(null)

  const [remark1, setRemark1] = useState("")
  const [remark2, setRemark2] = useState("")
  const [remark3, setRemark3] = useState("")
  const [shippingMarks, setShippingMarks] = useState<string[]>(() => Array(11).fill(""))

  const [items, setItems] = useState<DeliveryLineItem[]>([])
  const [glEntries, setGlEntries] = useState<GlJournalLine[]>([])
  const [taxRecord, setTaxRecord] = useState<TaxRegisterInfo | null>(null)

  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState("")
  const [errorFields, setErrorFields] = useState<Record<string, boolean>>({})

  // หน้าต่างค้นหาและหน้าต่างยืนยัน
  const [lookupKind, setLookupKind] = useState<CodeLookupKind>(null)
  const [lookupContext, setLookupContext] = useState<"LIST" | "FORM">("FORM")
  const [lineWhsLookupIndex, setLineWhsLookupIndex] = useState<number | null>(null)
  const [lineColorLookupIndex, setLineColorLookupIndex] = useState<number | null>(null)
  const [lineSerialLookupIndex, setLineSerialLookupIndex] = useState<number | null>(null)
  const [pendingSoOpen, setPendingSoOpen] = useState(false)
  const [pendingOrders, setPendingOrders] = useState<PendingSalesOrder[]>([])
  const [loadingPendingSo, setLoadingPendingSo] = useState(false)

  const [cancelTarget, setCancelTarget] = useState<InvoiceRecord | null>(null)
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

  // โหลดรหัสตั้งต้น + ทะเบียนลูกค้า
  useEffect(() => {
    const loadMaster = async () => {
      try {
        const [optRes, custRes] = await Promise.all([
          fetch(`/api/v1/general-sales/lookups/arm110-options?company_code=99`),
          fetch(`/api/v1/general-sales/lookups/customers?limit=500`),
        ])
        if (optRes.ok) {
          const data = await optRes.json()
          if (Array.isArray(data.companies) && data.companies.length > 0) setCompanies(data.companies)
          if (Array.isArray(data.branches) && data.branches.length > 0) {
            setFilterBranches(data.branches)
            setFormBranches(data.branches)
          }
          if (Array.isArray(data.departments) && data.departments.length > 0) setDepartments(data.departments)
          if (Array.isArray(data.account_types)) setAccountTypes(data.account_types)
          if (Array.isArray(data.routes)) setRoutes(data.routes)
          if (Array.isArray(data.warehouses) && data.warehouses.length > 0) setWarehouses(data.warehouses)
          if (Array.isArray(data.colors)) setColors(data.colors)
          if (Array.isArray(data.currencies) && data.currencies.length > 0) setCurrencies(data.currencies)
        }
        if (custRes.ok) {
          const cData = await custRes.json()
          setCustomers(Array.isArray(cData) ? cData : cData.items || [])
        }
      } catch {
        // คงค่าเริ่มต้นกรณีเครือข่ายขัดข้องชั่วคราว
      }
    }
    loadMaster()
  }, [])

  // โหลดสาขาตามบริษัทที่เลือกในหน้าตัวกรอง + ตรวจสิทธิ์สาขา (BIKSBN)
  useEffect(() => {
    const cmp = filterCompany === "ALL" ? "99" : filterCompany
    fetch(`/api/v1/general-sales/lookups/arm110-options?company_code=${encodeURIComponent(cmp)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.branches)) setFilterBranches(d.branches)
      })
      .catch(() => {})

    if (filterCompany !== "ALL" && filterBranch !== "ALL") {
      fetch(`/api/v1/general-sales/check-branch-access?company_code=${encodeURIComponent(filterCompany)}&branch_code=${encodeURIComponent(filterBranch)}`)
        .then(async (res) => {
          if (!res.ok) {
            const err = await res.json().catch(() => ({}))
            setListErrorFields((p) => ({ ...p, branch: true }))
            setListError(err.detail || "ไม่พบรหัสสาขานี้ในระบบ")
          } else {
            setListErrorFields((p) => ({ ...p, branch: false }))
          }
        })
        .catch(() => {})
    }
  }, [filterCompany, filterBranch])

  // โหลดสาขาตามบริษัทที่เลือกในฟอร์ม + ตรวจความถูกต้องสาขา
  useEffect(() => {
    fetch(`/api/v1/general-sales/lookups/arm110-options?company_code=${encodeURIComponent(companyCode)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.branches)) setFormBranches(d.branches)
      })
      .catch(() => {})

    if (screen === "FORM") {
      fetch(`/api/v1/general-sales/check-branch-access?company_code=${encodeURIComponent(companyCode)}&branch_code=${encodeURIComponent(branchCode)}`)
        .then(async (res) => {
          if (!res.ok) {
            const err = await res.json().catch(() => ({}))
            setErrorFields((p) => ({ ...p, branchCode: true }))
            setFormError(err.detail || "ไม่พบรหัสสาขานี้ในระบบ")
          } else {
            setErrorFields((p) => ({ ...p, branchCode: false }))
          }
        })
        .catch(() => {})
    }
  }, [companyCode, branchCode, screen])

  const fetchInvoices = useCallback(async () => {
    if (!isCompleteOrEmptyDate(dateFrom) || !isCompleteOrEmptyDate(dateTo)) return
    const gpTrim = filterGlPeriod.trim()
    if (gpTrim && !/^(0[1-9]|1[0-2])\/\d{2}$/.test(gpTrim)) {
      setListErrorFields({ glPeriod: true })
      setListError("รูปแบบงวดบัญชีต้องเป็น ดด/ปป เช่น 11/26")
      return
    }
    setLoadingList(true)
    setListError(null)
    setListErrorFields((p) => ({ ...p, glPeriod: false }))
    try {
      const qs = new URLSearchParams({
        doc_type: filterDocCode || "112",
        source_mode: "SO",
        limit: "500",
        offset: "0",
      })
      if (filterCompany && filterCompany !== "ALL") qs.set("company_code", filterCompany)
      if (filterBranch && filterBranch !== "ALL") qs.set("branch_code", filterBranch)
      if (filterDepartment && filterDepartment !== "ALL") qs.set("department_code", filterDepartment)
      if (gpTrim) qs.set("gl_period", gpTrim)
      if (statusFilter !== "ALL") qs.set("status", statusFilter)
      if (arStatusFilter !== "ALL") {
        qs.set("ar_status", arStatusFilter)
        qs.set("inv_status", arStatusFilter)
      }
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())
      const isoFrom = dmyToIsoFilter(dateFrom)
      const isoTo = dmyToIsoFilter(dateTo)
      if (isoFrom) qs.set("date_from", isoFrom)
      if (isoTo) qs.set("date_to", isoTo)

      const res = await fetch(`/api/v1/general-sales/invoices?${qs.toString()}`)
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "ไม่สามารถดึงรายการใบส่งสินค้าได้")
      }
      const data = await res.json()
      setInvoices(data.items || [])
      setTotalAmountSum(Number(data.total_amount) || 0)
      setPage(1)
      setSelectedRowIdx(0)
    } catch (e: unknown) {
      setListError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoadingList(false)
    }
  }, [
    filterDocCode,
    filterCompany,
    filterBranch,
    filterDepartment,
    filterGlPeriod,
    statusFilter,
    arStatusFilter,
    searchQuery,
    dateFrom,
    dateTo,
  ])

  useEffect(() => {
    fetchInvoices()
  }, [fetchInvoices])

  const refreshPreviewDocNo = useCallback(async (cmp: string, brn: string, dmy: string) => {
    try {
      const qs = new URLSearchParams({
        company_code: cmp || "99",
        branch_code: brn || "00",
        doc_code: "112",
        doc_date: dmy || getTodayDmy(),
      })
      const res = await fetch(`/api/v1/general-sales/next-doc-no?${qs.toString()}`)
      if (res.ok) {
        const d = await res.json()
        if (d.next_doc_no_6digit) setDocNoDisplay(d.next_doc_no_6digit)
      }
    } catch {
      setDocNoDisplay("ออกเลขเมื่อบันทึก")
    }
  }, [])

  const openPendingSoModal = useCallback(async () => {
    setPendingSoOpen(true)
    setLoadingPendingSo(true)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode || "99",
        branch_code: branchCode || "00",
        limit: "200",
      })
      if (customerCode.trim()) qs.set("customer_code", customerCode.trim())
      const res = await fetch(`/api/v1/general-sales/orders/pending-delivery?${qs.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setPendingOrders(Array.isArray(data) ? data : [])
      }
    } finally {
      setLoadingPendingSo(false)
    }
  }, [companyCode, branchCode, customerCode])

  const handleGlPeriodBlur = useCallback(() => {
    const gp = glPeriod.trim()
    if (!gp || !/^(0[1-9]|1[0-2])\/\d{2}$/.test(gp)) {
      setErrorFields((p) => ({ ...p, glPeriod: true }))
      setFormError("งวดบัญชีต้องอยู่ในรูปแบบ ดด/ปป (เช่น 11/26)")
      return
    }
    const exp = deriveGlPeriodFromDmy(invoiceDate)
    if (gp !== exp) {
      setErrorFields((p) => ({ ...p, glPeriod: true, invoiceDate: true }))
      setFormError(`งวดบัญชี (${gp}) ต้องตรงกับเดือนและปีของวันที่ใบส่งสินค้า (${invoiceDate})`)
    }
  }, [glPeriod, invoiceDate])

  const applyCustomerProfile = useCallback(
    async (code: string) => {
      const clean = code.replace(/-/g, "").trim()
      if (!clean) return
      let found = customers.find((c) => c.customer_code.replace(/-/g, "") === clean)
      if (!found) {
        try {
          const r = await fetch(`/api/v1/general-sales/lookups/customers?search=${encodeURIComponent(clean)}&limit=10`)
          if (r.ok) {
            const list: CustomerMasterItem[] = await r.json()
            found = list.find((c) => c.customer_code.replace(/-/g, "") === clean)
          }
        } catch {}
      }
      if (found) {
        clearFieldError("customerCode")
        setCustomerCode(found.customer_code)
        setCustomerName(found.customer_name || "")
        setCustomerEngName(found.eng_name || "")
        setCustomerAddress1(found.address1 || "")
        setCustomerAddress2(found.address2 || "")
        if (found.credit_days !== undefined) setCreditDays(Number(found.credit_days) || 30)
        if (!shipToCustomer) {
          setShipToCustomer(found.customer_code)
          setShipToCustomerName(found.customer_name || "")
        }
      } else {
        setCustomerName("")
        setCustomerEngName("")
        setCustomerAddress1("")
        setCustomerAddress2("")
        setErrorFields((p) => ({ ...p, customerCode: true }))
        setFormError(`ไม่พบรหัสลูกค้า ${code.trim()} ในระบบทะเบียนลูกหนี้`)
      }
    },
    [clearFieldError, customers, shipToCustomer]
  )

  const handleDepartmentBlur = useCallback(() => {
    const dep = departmentCode.trim()
    if (!dep || (departments.length > 0 && !departments.some((d) => d.code === dep))) {
      setErrorFields((p) => ({ ...p, departmentCode: true }))
      setFormError(`ไม่พบรหัสแผนก ${dep || "-"} ในระบบ`)
    }
  }, [departmentCode, departments])

  const handleShipToCustomerBlur = useCallback(() => {
    const clean = shipToCustomer.replace(/-/g, "").trim()
    if (!clean) {
      setShipToCustomerName("")
      return
    }
    const found = customers.find((c) => c.customer_code.replace(/-/g, "") === clean)
    if (found) {
      clearFieldError("shipToCustomer")
      setShipToCustomer(found.customer_code)
      setShipToCustomerName(found.customer_name || "")
    } else {
      setShipToCustomerName("")
      setErrorFields((p) => ({ ...p, shipToCustomer: true }))
      setFormError(`ไม่พบรหัสลูกค้าสถานที่ส่งมอบ ${shipToCustomer.trim()} ในระบบ`)
    }
  }, [clearFieldError, customers, shipToCustomer])

  const handleRouteBlur = useCallback(
    (field: "shipFrom" | "shipTo", code: string) => {
      const c = code.trim().toUpperCase()
      if (!c) return
      if (routes.length > 0 && !routes.some((r) => r.code === c)) {
        setErrorFields((p) => ({ ...p, [field]: true }))
        setFormError(
          field === "shipFrom"
            ? `ไม่พบรหัสต้นทางจัดส่ง ${c} ในระบบ`
            : `ไม่พบรหัสปลายทางจัดส่ง ${c} ในระบบ`
        )
      }
    },
    [routes]
  )

  const handleNormalizeQtyBlur = useCallback((idx: number) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx || it.conv_factor <= 1) return it
        const q2 = Math.max(0, Math.round(Number(it.shipped_qty2) || 0))
        const q1 = Math.max(0, Math.round(Number(it.shipped_qty) || 0))
        if (q2 < it.conv_factor) return it
        return {
          ...it,
          shipped_qty: q1 + Math.floor(q2 / it.conv_factor),
          shipped_qty2: q2 % it.conv_factor,
        }
      })
    )
  }, [])

  const handleWarehouseBlur = useCallback(
    async (idx: number, whs: string) => {
      const cleanWhs = (whs || "").trim().toUpperCase()
      if (!cleanWhs || (warehouses.length > 0 && !warehouses.some((w) => w.code === cleanWhs))) {
        setFormError(`รายการที่ ${idx + 1}: ไม่พบรหัสคลังสินค้า ${cleanWhs || "-"} ในระบบ`)
        return
      }
      const line = items[idx]
      if (!line) return
      setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, warehouse: cleanWhs } : it)))
      try {
        const qs = new URLSearchParams({
          company_code: companyCode || "99",
          warehouse: cleanWhs,
          q: line.product_code,
          limit: "20",
        })
        const res = await fetch(`/api/v1/general-sales/arm140/lookups/product-stock?${qs.toString()}`)
        if (res.ok) {
          const data = await res.json()
          const recs: Array<{ itn: string; stk: string; qt1: number; qt2: number }> = data.records || []
          const match = recs.find((r) => r.itn === line.product_code)
          setItems((prev) =>
            prev.map((it, i) =>
              i === idx
                ? {
                    ...it,
                    warehouse: cleanWhs,
                    stock_flag: match ? match.stk || it.stock_flag : it.stock_flag,
                    stock_qty1: match ? Number(match.qt1) || 0 : 0,
                    stock_qty2: match ? Number(match.qt2) || 0 : 0,
                  }
                : it
            )
          )
        }
      } catch {
        // คงค่าเดิมเมื่อเครือข่ายขัดข้อง
      }
    },
    [companyCode, items, warehouses]
  )

  const applySoHeader = useCallback(
    (so: PendingSalesOrder) => {
      setCustomerCode(so.customer_code)
      setCustomerName(so.customer_name)
      const prof = customers.find((c) => c.customer_code === so.customer_code)
      setCustomerEngName(so.customer_eng_name || prof?.eng_name || "")
      setCustomerAddress1(so.address1 || prof?.address1 || "")
      setCustomerAddress2(so.address2 || prof?.address2 || "")
      setShipToCustomer(so.ship_to_customer || so.customer_code)
      setShipToCustomerName(so.customer_name)
      setDepartmentCode(so.department_code || "00")
      setDeliveryMethod(so.delivery_method || "L")
      if (so.etd_date_formatted) setShipDate(so.etd_date_formatted)
      if (so.ship_to_code || so.route_code) setShipTo(so.ship_to_code || so.route_code || "")
      setCreditDays(Number(so.credit_days) || 30)
      setCurrencyCode(so.currency_code || "BHT")
      setExchangeRate(Number(so.exchange_rate) || 1.0)
      const soVat = String(so.vat_flag || "Y").trim().toUpperCase()
      setVatStatus(soVat === "I" ? "I" : soVat === "N" ? "N" : "Y")
      if ((so.remark1 || so.note) && !remark1) setRemark1(so.remark1 || so.note || "")
      if ((so.remark2 || so.note2) && !remark2) setRemark2(so.remark2 || so.note2 || "")
      if ((so.remark3 || so.note3) && !remark3) setRemark3(so.remark3 || so.note3 || "")
    },
    [customers, remark1, remark2, remark3]
  )

  const handleSelectPendingOrder = useCallback(
    (so: PendingSalesOrder) => {
      clearFieldError("customerCode")
      clearFieldError("items")
      if (items.length > 0 && customerCode.trim() && customerCode.trim() === so.customer_code.trim()) {
        setItems((prev) => {
          const existing = new Set(prev.map((x) => `${x.order_no}-${x.seq_no}`))
          const toAdd = so.items
            .filter((it) => !existing.has(`${it.order_no}-${it.seq_no}`))
            .map(mapPendingItemToLine)
          return [...prev, ...toAdd]
        })
      } else {
        applySoHeader(so)
        setItems(so.items.map(mapPendingItemToLine))
      }
      setVatOverride(null)
    },
    [applySoHeader, clearFieldError, customerCode, items.length]
  )

  const handleSelectPendingOrderItem = useCallback(
    (so: PendingSalesOrder, it: PendingSalesOrderItem) => {
      if (items.length > 0 && customerCode.trim() && customerCode.trim() !== so.customer_code.trim()) {
        setErrorFields((p) => ({ ...p, items: true }))
        setFormError("ไม่สามารถรวมใบคำสั่งซื้อของคนละรหัสลูกค้าในใบส่งสินค้าใบเดียวกันได้")
        return
      }
      clearFieldError("customerCode")
      clearFieldError("items")
      if (!customerCode.trim() || items.length === 0) applySoHeader(so)
      const newLine = mapPendingItemToLine(it)
      setItems((prev) => {
        if (prev.some((x) => x.order_no === newLine.order_no && x.seq_no === newLine.seq_no)) return prev
        return [...prev, newLine]
      })
      setVatOverride(null)
    },
    [applySoHeader, clearFieldError, customerCode, items.length]
  )

  const handleStartCreate = useCallback(() => {
    const today = getTodayDmy()
    const cmp = filterCompany !== "ALL" ? filterCompany : "99"
    const brn = filterBranch !== "ALL" ? filterBranch : "00"
    setFormMode("CREATE")
    setActiveTab("ITEMS")
    setFormError("")
    setErrorFields({})
    setCompanyCode(cmp)
    setBranchCode(brn)
    setInvoiceDate(today)
    setShipDate(today)
    setGlPeriod(deriveGlPeriodFromDmy(today))
    setEditingDocNo("")
    setQuickJumpDocNo("")
    setCanEditCurrent(false)
    setCanCancelCurrent(false)
    setCurrentRecordForCancel(null)
    setIsPrinted(false)
    setCustomerCode("")
    setCustomerName("")
    setCustomerEngName("")
    setCustomerAddress1("")
    setCustomerAddress2("")
    setCustomerRegAddress("")
    setCustomerTaxId("")
    setCustomerBranchLabel("สำนักงานใหญ่")
    setShipToCustomer("")
    setShipToCustomerName("")
    setDepartmentCode(filterDepartment !== "ALL" ? filterDepartment : "00")
    setAccountTypeNameState("")
    setDeliveryMethod("L")
    setShipFrom("")
    setShipTo("")
    setCreditDays(30)
    setCurrencyCode("BHT")
    setExchangeRate(1.0)
    setRefInvNo("")
    setRefInvDate("")
    setRefInvAmount(0)
    setInstallmentNo(0)
    setInstallmentTotal("")
    setConditionText("")
    setVatStatus("Y")
    setVatType("1")
    setVatOverride(null)
    setRemark1("")
    setRemark2("")
    setRemark3("")
    setShippingMarks(Array(11).fill(""))
    setItems([])
    setGlEntries([])
    setTaxRecord(null)
    refreshPreviewDocNo(cmp, brn, today)
    setScreen("FORM")
  }, [filterCompany, filterBranch, filterDepartment, refreshPreviewDocNo])

  const handleOpenDocument = useCallback(
    async (docNo: string, mode: "VIEW" | "EDIT", autoPrint = false, fromDetailJump = false) => {
      const cleanDoc = (docNo || "").trim()
      if (!cleanDoc) return
      if (!fromDetailJump) {
        setListError(null)
        setFormError("")
      } else {
        setFormError("")
      }
      setErrorFields({})
      try {
        const res = await fetch(`/api/v1/general-sales/invoices/${encodeURIComponent(cleanDoc)}`)
        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          throw new Error(err.detail || `ไม่พบข้อมูลใบส่งสินค้าเลขที่ ${cleanDoc}`)
        }
        const d = await res.json()
        const h = d.header || {}
        const packList: Array<Record<string, unknown>> = Array.isArray(d.packing) ? d.packing : []

        const formattedDoc = formatDocNo(h.DNOAM1 || cleanDoc)
        setEditingDocNo(String(h.DNOAM1 || cleanDoc))
        setDocNoDisplay(formattedDoc)
        setQuickJumpDocNo(formattedDoc)
        setCompanyCode(String(h.CMPAM1 || "99"))
        setBranchCode(String(h.BRNAM1 || "00"))
        const invDt = String(h.doc_date_formatted || getTodayDmy())
        setInvoiceDate(invDt)
        setShipDate(String(h.ship_date_formatted || invDt))
        setGlPeriod(String(h.gl_period || deriveGlPeriodFromDmy(invDt)))

        setCustomerCode(String(h.CNOAM1 || ""))
        setCustomerName(String(h.customer_name || ""))
        setCustomerEngName(String(h.customer_eng_name || ""))
        setCustomerAddress1(String(h.customer_address1 || ""))
        setCustomerAddress2(String(h.customer_address2 || ""))
        setCustomerRegAddress(String(h.customer_reg_address || ""))
        setCustomerTaxId(String(h.customer_tax_id || ""))
        setCustomerBranchLabel(String(h.customer_branch_label || "สำนักงานใหญ่"))

        setShipToCustomer(String(h.ship_to_customer || h.CNOAM1 || ""))
        setShipToCustomerName(String(h.ship_to_customer_name || h.customer_name || ""))
        setDepartmentCode(String(h.DEPAM1 || "00"))
        setAccountTypeNameState(String(h.account_type_name || ""))
        setDeliveryMethod(String(h.delivery_method || "L"))
        setShipFrom(String(h.ship_from || ""))
        setShipTo(String(h.ship_to || ""))
        setCreditDays(Number(h.credit_days ?? h.CRTAM1 ?? 30))
        setCurrencyCode(String(h.currency_code || "BHT"))
        setExchangeRate(Number(h.exchange_rate || 1.0))

        setRefInvNo(String(h.ref_inv_no || ""))
        setRefInvDate(String(h.ref_inv_date_formatted || ""))
        setRefInvAmount(Number(h.ref_inv_amount || 0))
        setInstallmentNo(Number(h.installment_no || 0))
        setInstallmentTotal(String(h.installment_total || ""))
        setConditionText(String(h.condition_text || ""))

        const rawVSts = String(h.vat_status || "Y").trim().toUpperCase()
        const vSts: "Y" | "I" | "N" = rawVSts === "I" ? "I" : rawVSts === "N" ? "N" : "Y"
        setVatStatus(vSts)
        setVatType(String(h.vat_type || "1") === "2" ? "2" : "1")
        setVatOverride(vSts !== "N" && d.vat_amount !== undefined ? Number(d.vat_amount) : null)

        setRemark1(String(h.remark1 || ""))
        setRemark2(String(h.remark2 || ""))
        setRemark3(String(h.remark3 || ""))

        const marksArr = Array.isArray(h.shipping_marks) ? h.shipping_marks : []
        setShippingMarks(Array.from({ length: 11 }, (_, idx) => String(marksArr[idx] || "")))

        const mappedItems: DeliveryLineItem[] = (Array.isArray(d.items) ? d.items : []).map(
          (it: Record<string, unknown>, idx: number) => {
            const seqVal = Number(it.seq_no || idx + 1)
            const pk = packList.find((p) => Number(p.seq_no) === seqVal)
            return {
              id: `${it.ref_order_no || 0}-${seqVal}-${idx}`,
              order_no: Number(it.ref_order_no || h.ORDAM1 || 0),
              seq_no: Number(it.ref_order_seq || seqVal),
              ref_order_date: String(it.ref_order_date_formatted || ""),
              product_code: String(it.product_code || ""),
              product_name: String(it.product_name || ""),
              color_code: String(it.color_code || ""),
              serial_no: String(it.serial_no || "").trim(),
              engine_no: String(it.engine_no || "").trim(),
              serial_locked: Boolean(String(it.serial_no || "").trim()),
              unit1_name: String(it.unit1_name || "ชิ้น"),
              unit2_name: String(it.unit2_name || ""),
              conv_factor: Number(it.conv_factor || 0),
              stock_flag: String(it.stock_control || "N"),
              stock_qty1: Number(it.stock_qty1 || 0),
              stock_qty2: Number(it.stock_qty2 || 0),
              warehouse: String(it.warehouse || "MKS"),
              order_qty: Number(it.order_qty ?? it.shipped_qty ?? 0),
              order_qty2: Number(it.order_qty2 ?? it.shipped_qty2 ?? 0),
              max_qty: Number(it.max_editable_qty1 ?? it.shipped_qty ?? 0),
              max_qty2: Number(it.max_editable_qty2 ?? it.shipped_qty2 ?? 0),
              shipped_qty: Number(it.shipped_qty || 0),
              shipped_qty2: Number(it.shipped_qty2 || 0),
              unit_price: Number(it.unit_price || 0),
              unit_price2: Number(it.unit_price2 || 0),
              discount_pct: Number(it.discount_pct || 0),
              carton_from: Number(pk?.carton_from || 0),
              carton_to: Number(pk?.carton_to || 0),
              package_qty: Number(pk?.package_qty || 0),
              net_weight: Number(pk?.net_weight || 0),
              gross_weight: Number(pk?.gross_weight || 0),
              line_remark1: String(it.line_remark1 || ""),
              line_remark2: String(it.line_remark2 || ""),
            }
          }
        )
        setItems(mappedItems)
        setGlEntries(Array.isArray(d.gl_entries) ? d.gl_entries : [])
        setTaxRecord(d.tax_record || null)
        setIsPrinted(Boolean(h.is_printed))

        const editable = Boolean(d.can_edit)
        setCanEditCurrent(editable)
        setCanCancelCurrent(Boolean(d.can_cancel))
        setCurrentRecordForCancel({
          status: String(h.status || "A"),
          doc_code: "112",
          doc_name: "ใบส่งสินค้า",
          doc_no: String(h.DNOAM1 || cleanDoc),
          doc_date: Number(h.IDTAM1 || 0),
          doc_date_formatted: invDt,
          due_date: Number(h.DDTAM1 || 0),
          due_date_formatted: String(h.due_date_formatted || invDt),
          company_code: String(h.CMPAM1 || "99"),
          branch_code: String(h.BRNAM1 || "00"),
          department_code: String(h.DEPAM1 || "00"),
          customer_code: String(h.CNOAM1 || ""),
          customer_name: String(h.customer_name || ""),
          order_no: mappedItems[0]?.order_no || 0,
          total_amount: Number(d.net_total || 0),
          balance_amount: Number(h.balance_amount || 0),
          paid_amount: Number(h.paid_amount || 0),
          currency_code: String(h.currency_code || "BHT"),
          credit_days: Number(h.credit_days || 30),
          can_edit: editable,
          can_cancel: Boolean(d.can_cancel),
          remarks: String(h.remark1 || ""),
        })

        setFormMode(mode === "EDIT" && editable ? "EDIT" : "VIEW")
        setActiveTab("ITEMS")
        setScreen("FORM")
        if (autoPrint) setPrintOpen(true)
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : "ไม่สามารถเปิดเอกสารได้"
        if (fromDetailJump) {
          setErrorFields({ jumpDocNo: true })
          setFormError(msg)
        } else {
          setListError(msg)
        }
      }
    },
    []
  )

  const handleQuickJumpSubmit = useCallback(() => {
    const q = quickJumpDocNo.trim()
    if (!q) {
      setErrorFields({ jumpDocNo: true })
      setFormError("กรุณาระบุเลขที่ใบส่งสินค้าที่ต้องการเรียกดู")
      return
    }
    handleOpenDocument(q, "VIEW", false, true)
  }, [handleOpenDocument, quickJumpDocNo])

  const grossTotal = useMemo(() => {
    const sum = items.reduce((acc, it) => {
      const base =
        (Number(it.shipped_qty) || 0) * (Number(it.unit_price) || 0) +
        (Number(it.shipped_qty2) || 0) * (Number(it.unit_price2) || 0)
      const afterDisc = base * (1 - (Number(it.discount_pct) || 0) / 100)
      return acc + Math.round(afterDisc * (Number(exchangeRate) || 1) * 100) / 100
    }, 0)
    return Math.round(sum * 100) / 100
  }, [items, exchangeRate])

  const computedVat = useMemo(() => {
    if (vatStatus === "N") return 0
    if (vatOverride !== null && vatOverride >= 0) return Math.round(vatOverride * 100) / 100
    if (vatStatus === "I") return Math.round(((grossTotal * 7) / 107) * 100) / 100
    return Math.round(grossTotal * 0.07 * 100) / 100
  }, [grossTotal, vatStatus, vatOverride])

  const subtotal = useMemo(
    () => (vatStatus === "I" ? Math.round((grossTotal - computedVat) * 100) / 100 : grossTotal),
    [grossTotal, computedVat, vatStatus]
  )

  const netTotal = useMemo(
    () => (vatStatus === "I" ? grossTotal : Math.round((subtotal + computedVat) * 100) / 100),
    [grossTotal, subtotal, computedVat, vatStatus]
  )

  const handleSaveDocument = useCallback(async () => {
    const errs: Record<string, boolean> = {}
    if (!invoiceDate.trim()) errs.invoiceDate = true
    if (!glPeriod.trim()) errs.glPeriod = true
    if (!customerCode.trim()) errs.customerCode = true
    if (!departmentCode.trim()) errs.departmentCode = true
    if (items.length === 0) errs.items = true

    if (Object.keys(errs).length > 0) {
      setErrorFields(errs)
      if (errs.customerCode) setFormError("กรุณาระบุรหัสลูกค้าก่อนบันทึกเอกสาร")
      else if (errs.items) setFormError("กรุณาเลือกรายการสินค้าจากใบคำสั่งซื้อค้างส่งอย่างน้อย 1 รายการ")
      else setFormError("กรุณากรอกข้อมูลที่มีเครื่องหมาย * ให้ครบถ้วน")
      return
    }

    const expectedPrd = deriveGlPeriodFromDmy(invoiceDate)
    if (glPeriod.trim() !== expectedPrd) {
      setErrorFields({ glPeriod: true, invoiceDate: true })
      setFormError(`วันที่ใบส่งสินค้า (${invoiceDate}) ต้องตรงกับงวดบัญชี ${glPeriod} ที่ระบุไว้`)
      return
    }

    for (let i = 0; i < items.length; i++) {
      const ln = items[i]
      const cvt = ln.conv_factor > 1 ? ln.conv_factor : 1
      const shipBase = ln.conv_factor > 1 ? (ln.shipped_qty || 0) * cvt + (ln.shipped_qty2 || 0) : ln.shipped_qty || 0
      const maxBase = ln.conv_factor > 1 ? (ln.max_qty || 0) * cvt + (ln.max_qty2 || 0) : ln.max_qty || 0
      const stkBase = ln.conv_factor > 1 ? (ln.stock_qty1 || 0) * cvt + (ln.stock_qty2 || 0) : ln.stock_qty1 || 0

      if ((ln.shipped_qty || 0) <= 0 && (ln.shipped_qty2 || 0) <= 0) {
        setErrorFields({ items: true })
        setActiveTab("ITEMS")
        setFormError(`รายการที่ ${i + 1} (${ln.product_code}): จำนวนจัดส่งต้องมากกว่า 0`)
        return
      }
      if (maxBase > 0 && shipBase > maxBase) {
        setErrorFields({ items: true })
        setActiveTab("ITEMS")
        setFormError(
          `รายการที่ ${i + 1} (${ln.product_code}): จำนวนส่ง (${ln.shipped_qty}) เกินยอดค้างส่งในใบสั่งขาย (${ln.max_qty})`
        )
        return
      }
      if (ln.stock_flag === "Y" && formMode === "CREATE" && shipBase > stkBase) {
        setErrorFields({ items: true })
        setActiveTab("ITEMS")
        setFormError(
          `รายการที่ ${i + 1} (${ln.product_code}): ยอดคงเหลือในคลัง ${ln.warehouse} (${ln.stock_qty1}) มีไม่เพียงพอจ่าย`
        )
        return
      }
      if (!ln.warehouse.trim()) {
        setErrorFields({ items: true })
        setActiveTab("ITEMS")
        setFormError(`รายการที่ ${i + 1} (${ln.product_code}): กรุณาระบุคลังจ่ายสินค้า`)
        return
      }
      if ((ln.carton_from > 0 || ln.carton_to > 0) && ln.carton_to < ln.carton_from) {
        setActiveTab("PACKING")
        setFormError(`รายการที่ ${i + 1} (${ln.product_code}): เลขกล่องสิ้นสุดต้องไม่น้อยกว่ากล่องเริ่มต้น`)
        return
      }
    }

    setSaving(true)
    setFormError("")
    setErrorFields({})

    try {
      const payload = {
        doc_type: "112",
        company_code: companyCode,
        branch_code: branchCode,
        gl_period: glPeriod,
        customer_code: customerCode.trim(),
        ship_to_customer: (shipToCustomer || customerCode).trim(),
        ship_from: shipFrom.trim(),
        ship_to: shipTo.trim(),
        invoice_date: invoiceDate,
        ship_date: shipDate || invoiceDate,
        credit_days: Number(creditDays) || 0,
        department_code: departmentCode.trim(),
        delivery_method: deliveryMethod,
        warehouse: items[0]?.warehouse || "MKS",
        order_no: items[0]?.order_no || 0,
        currency_code: currencyCode,
        exchange_rate: Number(exchangeRate) || 1.0,
        vat_status: vatStatus === "N" ? "N" : "Y",
        vat_included: vatStatus === "I" ? "I" : vatStatus === "N" ? "N" : "E",
        vat_type: vatStatus !== "N" ? vatType : "2",
        vat_pct: vatStatus !== "N" ? 7.0 : 0.0,
        vat_override: vatStatus !== "N" ? computedVat : 0.0,
        ref_inv_no: refInvNo.trim(),
        ref_inv_date: refInvDate.trim(),
        ref_inv_amount: Number(refInvAmount) || 0,
        installment_no: Number(installmentNo) || 0,
        installment_total: installmentTotal.trim(),
        condition_text: conditionText.trim(),
        remark1: remark1.trim(),
        remark2: remark2.trim(),
        remark3: remark3.trim(),
        shipping_marks: shippingMarks,
        items: items.map((it) => ({
          order_no: it.order_no,
          seq_no: it.seq_no,
          product_code: it.product_code,
          color_code: it.color_code || null,
          serial_no: it.serial_no || null,
          warehouse: it.warehouse || "MKS",
          order_qty: it.order_qty,
          shipped_qty: Number(it.shipped_qty) || 0,
          shipped_qty2: Number(it.shipped_qty2) || 0,
          unit_price: Number(it.unit_price) || 0,
          unit_price2: Number(it.unit_price2) || 0,
          discount_pct: Number(it.discount_pct) || 0,
          carton_from: Number(it.carton_from) || 0,
          carton_to: Number(it.carton_to) || 0,
          package_qty: Number(it.package_qty) || 0,
          net_weight: Number(it.net_weight) || 0,
          gross_weight: Number(it.gross_weight) || 0,
          line_remark1: it.line_remark1 || "",
          line_remark2: it.line_remark2 || "",
        })),
      }

      const url =
        formMode === "EDIT" && editingDocNo
          ? `/api/v1/general-sales/invoices/${encodeURIComponent(editingDocNo)}`
          : `/api/v1/general-sales/invoices`
      const method = formMode === "EDIT" && editingDocNo ? "PUT" : "POST"

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || "ไม่สามารถบันทึกข้อมูลใบส่งสินค้าได้")

      setListSuccess(data.message || `บันทึกใบส่งสินค้าเลขที่ ${data.doc_no} สำเร็จเรียบร้อย`)
      await fetchInvoices()
      await handleOpenDocument(String(data.doc_no || editingDocNo), "VIEW", true)
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการบันทึกเอกสาร")
    } finally {
      setSaving(false)
    }
  }, [
    invoiceDate,
    glPeriod,
    customerCode,
    departmentCode,
    items,
    companyCode,
    branchCode,
    shipToCustomer,
    shipFrom,
    shipTo,
    shipDate,
    creditDays,
    deliveryMethod,
    currencyCode,
    exchangeRate,
    vatStatus,
    vatType,
    computedVat,
    refInvNo,
    refInvDate,
    refInvAmount,
    installmentNo,
    installmentTotal,
    conditionText,
    remark1,
    remark2,
    remark3,
    shippingMarks,
    formMode,
    editingDocNo,
    fetchInvoices,
    handleOpenDocument,
  ])

  const handleConfirmCancel = useCallback(
    async (reason: string) => {
      if (!cancelTarget) return
      setCancelling(true)
      setCancelError("")
      try {
        const res = await fetch(
          `/api/v1/general-sales/invoices/${encodeURIComponent(cancelTarget.doc_no)}/cancel`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              cancelled_by: "OPUSER",
              reason: reason || "ยกเลิกใบส่งสินค้าผ่านใบคำสั่งซื้อ",
            }),
          }
        )
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.detail || "ไม่สามารถยกเลิกเอกสารได้")
        setCancelTarget(null)
        setListSuccess(data.message || `ยกเลิกใบส่งสินค้าเลขที่ ${cancelTarget.doc_no} เรียบร้อยแล้ว`)
        setScreen("LIST")
        await fetchInvoices()
      } catch (e: unknown) {
        setCancelError(e instanceof Error ? e.message : "ไม่สามารถยกเลิกเอกสารได้")
      } finally {
        setCancelling(false)
      }
    },
    [cancelTarget, fetchInvoices]
  )

  const totalPages = Math.max(1, Math.ceil(invoices.length / PAGE_SIZE))
  const paginatedInvoices = useMemo(
    () => invoices.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [invoices, page]
  )
  const selectedInvoiceRow = paginatedInvoices[selectedRowIdx] || paginatedInvoices[0] || null

  const handleShowAllDates = () => {
    setDateFrom("")
    setDateTo("")
    setFilterGlPeriod("")
  }

  const handleResetDefaults = () => {
    setFilterCompany("99")
    setFilterBranch("00")
    setFilterGlPeriod("")
    setFilterDepartment("ALL")
    setDateFrom(getCurrentMonthStartDmy())
    setDateTo(getTodayDmy())
    setStatusFilter("ALL")
    setArStatusFilter("ALL")
    setSearchQuery("")
    setListError(null)
    setListSuccess(null)
    setListErrorFields({})
  }

  // คีย์ลัดมาตรฐาน AS/400 (F1, F2, F3, F4, F5, F12) + ตัวช่วยเสริม
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (lookupKind || pendingSoOpen || lineSerialLookupIndex !== null || Boolean(cancelTarget) || printOpen) {
        return
      }
      if (e.key === "F3") {
        e.preventDefault()
        if (screen === "FORM") {
          setScreen("LIST")
        } else {
          handleExitProgram()
        }
      } else if (screen === "LIST") {
        if (e.key === "F1" || e.key === "F6") {
          e.preventDefault()
          handleStartCreate()
        } else if (e.key === "F2" && selectedInvoiceRow) {
          e.preventDefault()
          handleOpenDocument(selectedInvoiceRow.doc_no, "VIEW", true)
        } else if (e.key === "F4" && selectedInvoiceRow && selectedInvoiceRow.can_cancel) {
          e.preventDefault()
          setCancelError("")
          setCancelTarget(selectedInvoiceRow)
        } else if (e.key === "F5") {
          e.preventDefault()
          if (selectedInvoiceRow) {
            handleOpenDocument(selectedInvoiceRow.doc_no, selectedInvoiceRow.can_edit ? "EDIT" : "VIEW")
          } else {
            fetchInvoices()
          }
        }
      } else if (screen === "FORM") {
        if ((e.key === "F1" || e.key === "F9") && !isReadOnly && !saving) {
          e.preventDefault()
          handleSaveDocument()
        } else if (e.key === "F2" && formMode !== "CREATE") {
          e.preventDefault()
          setPrintOpen(true)
        } else if (e.key === "F4" && !isReadOnly) {
          e.preventDefault()
          openPendingSoModal()
        } else if ((e.key === "F4" || e.key === "F21") && formMode !== "CREATE" && canCancelCurrent && currentRecordForCancel) {
          e.preventDefault()
          setCancelError("")
          setCancelTarget(currentRecordForCancel)
        } else if (e.key === "F5" && isReadOnly && canEditCurrent) {
          e.preventDefault()
          setFormMode("EDIT")
        } else if (e.key === "F12") {
          e.preventDefault()
          setScreen("LIST")
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    lookupKind,
    pendingSoOpen,
    lineSerialLookupIndex,
    cancelTarget,
    printOpen,
    screen,
    formMode,
    isReadOnly,
    saving,
    canEditCurrent,
    canCancelCurrent,
    currentRecordForCancel,
    selectedInvoiceRow,
    handleExitProgram,
    fetchInvoices,
    handleStartCreate,
    handleOpenDocument,
    openPendingSoModal,
    handleSaveDocument,
  ])

  const resolvedAccountTypeName =
    accountTypeNameState ||
    accountTypes.find((a) => a.code === `${companyCode}${departmentCode}`)?.name ||
    departments.find((d) => d.code === departmentCode)?.name ||
    `${companyCode}-${departmentCode}`

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-background text-foreground overflow-hidden">
      {screen === "LIST" ? (
        <>
          {/* ส่วนหัวหน้าจอแบบสะอาด ไม่มีปุ่มคำสั่งด้านบน */}
          <div className="px-4 py-2.5 border-b border-border bg-card flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-md bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Truck className="w-4 h-4" />
              </div>
              <div>
                <h1 className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  บันทึกและพิมพ์ใบส่งสินค้า/ใบกำกับภาษีผ่านใบคำสั่งซื้อ
                </h1>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{invoices.length}</strong> รายการ · ยอดรวมสุทธิ{" "}
                  <strong className="font-mono text-foreground">{formatCurrency(totalAmountSum)}</strong> บาท
                </div>
              </div>
            </div>
          </div>

          <Arm130FilterBar
            companies={companies}
            branches={filterBranches}
            departments={departments}
            filterCompany={filterCompany}
            onFilterCompanyChange={setFilterCompany}
            filterBranch={filterBranch}
            onFilterBranchChange={setFilterBranch}
            filterGlPeriod={filterGlPeriod}
            onFilterGlPeriodChange={setFilterGlPeriod}
            filterDepartment={filterDepartment}
            onFilterDepartmentChange={setFilterDepartment}
            filterDocCode={filterDocCode}
            onFilterDocCodeChange={setFilterDocCode}
            dateFrom={dateFrom}
            onDateFromChange={setDateFrom}
            dateTo={dateTo}
            onDateToChange={setDateTo}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            arStatusFilter={arStatusFilter}
            onArStatusFilterChange={setArStatusFilter}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            onSearch={fetchInvoices}
            onShowAllDates={handleShowAllDates}
            onResetDefaults={handleResetDefaults}
            onOpenLookup={(k) => {
              setLookupContext("LIST")
              setLineWhsLookupIndex(null)
              setLookupKind(k)
            }}
            listError={listError}
            listSuccess={listSuccess}
            onDismissSuccess={() => setListSuccess(null)}
            listErrorFields={listErrorFields}
          />

          {/* ตารางรายการใบส่งสินค้า (คอลัมน์สถานะอยู่คอลัมน์ที่ 2 เสมอ) */}
          <div className="flex-1 overflow-auto min-h-0">
            <Table className="text-xs border-collapse">
              <TableHeader className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-800/95 backdrop-blur-xs border-b">
                <TableRow className="h-8 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-semibold">#</TableHead>
                  <TableHead className="w-20 text-center font-semibold">สถานะ</TableHead>
                  <TableHead className="w-24 text-center font-semibold">เลขที่ใบส่งสินค้า</TableHead>
                  <TableHead className="w-20 text-center font-semibold">วันที่</TableHead>
                  <TableHead className="w-24 text-center font-semibold">ใบสั่งขายอ้างอิง</TableHead>
                  <TableHead className="w-28 font-semibold">แผนก</TableHead>
                  <TableHead className="font-semibold">รหัสลูกค้า / ชื่อลูกค้า</TableHead>
                  <TableHead className="w-32 text-center font-semibold">สถานะการตัดยอด</TableHead>
                  <TableHead className="w-28 text-right font-semibold">ก่อนภาษี</TableHead>
                  <TableHead className="w-24 text-right font-semibold">ภาษีขาย</TableHead>
                  <TableHead className="w-28 text-right font-semibold">รวมสุทธิ</TableHead>
                  <TableHead className="w-32 text-center font-semibold">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingList ? (
                  <TableRow>
                    <TableCell colSpan={12} className="text-center py-16 text-muted-foreground">
                      <RefreshCw className="w-4 h-4 animate-spin inline-block mr-1.5" />
                      กำลังโหลดรายการใบส่งสินค้า...
                    </TableCell>
                  </TableRow>
                ) : paginatedInvoices.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="text-center py-16 text-muted-foreground">
                      ไม่พบรายการใบส่งสินค้าในช่วงเงื่อนไขที่ระบุ (กดปุ่ม &ldquo;แสดงทุกช่วงวันที่&rdquo; เพื่อดูเอกสารย้อนหลังทั้งหมด)
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedInvoices.map((inv, idx) => {
                    const rowNo = (page - 1) * PAGE_SIZE + idx + 1
                    const isCancelled = inv.status === "I" || inv.status === "C"
                    const deptLabel = departments.find((d) => d.code === inv.department_code)?.name || ""
                    const soRef = inv.order_no || inv.ref_order_no || 0

                    return (
                      <TableRow
                        key={`${inv.doc_code}-${inv.doc_no}-${idx}`}
                        onClick={() => setSelectedRowIdx(idx)}
                        onDoubleClick={() => handleOpenDocument(inv.doc_no, inv.can_edit ? "EDIT" : "VIEW")}
                        className={cn(
                          "h-9 cursor-pointer transition-colors",
                          selectedRowIdx === idx
                            ? "bg-blue-50/80 dark:bg-blue-950/40"
                            : "hover:bg-slate-50 dark:hover:bg-slate-900/60",
                          isCancelled && "opacity-75"
                        )}
                      >
                        <TableCell className="text-center font-mono text-muted-foreground">{rowNo}</TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[11px] font-semibold px-2 py-0",
                              isCancelled
                                ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                                : "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                            )}
                          >
                            {isCancelled ? "ยกเลิก" : "ปกติ"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                          {formatDocNo(inv.doc_no)}
                        </TableCell>
                        <TableCell className="text-center font-mono">{inv.doc_date_formatted}</TableCell>
                        <TableCell className="text-center font-mono font-semibold text-slate-700 dark:text-slate-300">
                          {soRef > 0 ? formatDocNo(soRef) : "-"}
                        </TableCell>
                        <TableCell className="truncate max-w-[130px]">
                          <span className="font-mono font-semibold mr-1">{inv.department_code}</span>
                          <span className="text-muted-foreground">{deptLabel}</span>
                        </TableCell>
                        <TableCell className="truncate max-w-[260px]">
                          <span className="font-mono font-semibold mr-1.5">{formatCustomerHyphen(inv.customer_code)}</span>
                          <span>{inv.customer_name}</span>
                        </TableCell>
                        <TableCell className="text-center">
                          <span
                            className={cn(
                              "text-[11px] font-medium",
                              isCancelled
                                ? "text-rose-600"
                                : inv.can_edit
                                ? "text-emerald-700 dark:text-emerald-400"
                                : "text-amber-700 dark:text-amber-400"
                            )}
                          >
                            {isCancelled ? "ยกเลิกแล้ว" : inv.can_edit ? "แก้ไขหรือยกเลิกได้" : "รับชำระหรือตัดยอดแล้ว"}
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(inv.before_vat ?? 0)}</TableCell>
                        <TableCell className="text-right font-mono text-muted-foreground">{formatCurrency(inv.vat_amount ?? 0)}</TableCell>
                        <TableCell className="text-right font-mono font-bold">{formatCurrency(inv.total_amount)}</TableCell>
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenDocument(inv.doc_no, inv.can_edit ? "EDIT" : "VIEW")}
                              className={cn(
                                "h-6 px-2 text-[11px] gap-1",
                                inv.can_edit
                                  ? "border-blue-300 text-blue-700 hover:bg-blue-50"
                                  : "border-slate-300 text-slate-600 hover:bg-slate-50"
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
                            <Button type="button" variant="ghost" size="sm" title="พิมพ์เอกสาร" onClick={() => handleOpenDocument(inv.doc_no, "VIEW", true)} className="h-6 w-6 p-0">
                              <Printer className="w-3.5 h-3.5 text-emerald-600" />
                            </Button>
                            {inv.can_cancel && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                title="ยกเลิกเอกสาร"
                                onClick={() => {
                                  setCancelError("")
                                  setCancelTarget(inv)
                                }}
                                className="h-6 w-6 p-0"
                              >
                                <XCircle className="w-3.5 h-3.5 text-rose-600" />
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

          <div className="px-3 py-1.5 border-t border-border bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between text-xs shrink-0">
            <div className="text-muted-foreground">
              แสดงหน้า <strong className="font-mono text-foreground">{page}</strong> จาก{" "}
              <strong className="font-mono text-foreground">{totalPages}</strong> (ทั้งหมด {invoices.length} รายการ)
            </div>
            <div className="flex items-center gap-1">
              <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-7 px-2 text-xs">
                <ChevronLeft className="w-3.5 h-3.5" /> ก่อนหน้า
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-7 px-2 text-xs">
                ถัดไป <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          {/* แถบปุ่มคำสั่งด้านล่างแถวเดียวมาตรฐาน */}
          <div className="px-3 py-1.5 border-t border-border bg-card flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap shrink-0">
            <span className="text-[11px] text-muted-foreground">
              ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขใบส่งสินค้าผ่านใบสั่งขาย
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button type="button" size="sm" onClick={handleStartCreate} className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shrink-0">
                <Plus className="w-3.5 h-3.5" />
                ออกใบส่งสินค้าผ่านใบสั่งขาย (F1)
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={handleExitProgram} className="h-7 px-3 text-xs gap-1.5 shrink-0">
                <ArrowLeft className="w-3.5 h-3.5" />
                ออก (F3)
              </Button>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* ส่วนหัวหน้าจอบันทึก/แสดงรายละเอียดใบส่งสินค้า (ไม่มีปุ่มบนส่วนหัว) */}
          <div className="px-4 py-2.5 border-b border-border bg-card flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-md bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Truck className="w-4 h-4" />
              </div>
              <div>
                <h1 className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <span>
                    {formMode === "CREATE"
                      ? "ออกใบส่งสินค้า/ใบกำกับภาษีผ่านใบคำสั่งซื้อ"
                      : formMode === "EDIT"
                      ? `แก้ไขใบส่งสินค้าเลขที่ ${docNoDisplay}`
                      : `รายละเอียดใบส่งสินค้าเลขที่ ${docNoDisplay}`}
                  </span>
                  {formMode !== "CREATE" && currentRecordForCancel && (
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[11px]",
                        currentRecordForCancel.status === "I"
                          ? "border-rose-300 bg-rose-50 text-rose-700"
                          : "border-emerald-300 bg-emerald-50 text-emerald-700"
                      )}
                    >
                      {currentRecordForCancel.status === "I" ? "ยกเลิก" : "ปกติ"}
                    </Badge>
                  )}
                </h1>
                <div className="text-[11px] text-muted-foreground">
                  รหัสเอกสาร 112 — ใบส่งสินค้าผ่านใบคำสั่งซื้อลูกค้า ({resolvedAccountTypeName})
                </div>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-auto p-3 space-y-3 min-h-0">
            <Arm130HeaderCard
              mode={formMode}
              isReadOnly={isReadOnly}
              companies={companies}
              branches={formBranches}
              departments={departments}
              routes={routes}
              currencies={currencies}
              accountTypeName={resolvedAccountTypeName}
              quickJumpDocNo={quickJumpDocNo}
              onQuickJumpDocNoChange={(v) => {
                clearFieldError("jumpDocNo")
                setQuickJumpDocNo(v)
              }}
              onQuickJumpSubmit={handleQuickJumpSubmit}
              companyCode={companyCode}
              onCompanyChange={(v) => {
                setCompanyCode(v)
                if (formMode === "CREATE") refreshPreviewDocNo(v, branchCode, invoiceDate)
              }}
              branchCode={branchCode}
              onBranchChange={(v) => {
                setBranchCode(v)
                if (formMode === "CREATE") refreshPreviewDocNo(companyCode, v, invoiceDate)
              }}
              glPeriod={glPeriod}
              onGlPeriodChange={(v) => {
                clearFieldError("glPeriod")
                setGlPeriod(v)
              }}
              onGlPeriodBlur={handleGlPeriodBlur}
              docNoDisplay={docNoDisplay}
              invoiceDate={invoiceDate}
              onInvoiceDateChange={(v) => {
                clearFieldError("invoiceDate")
                setInvoiceDate(v)
                const prd = deriveGlPeriodFromDmy(v)
                setGlPeriod(prd)
                if (formMode === "CREATE") refreshPreviewDocNo(companyCode, branchCode, v)
              }}
              shipDate={shipDate}
              onShipDateChange={setShipDate}
              customerCode={customerCode}
              onCustomerCodeChange={(v) => {
                clearFieldError("customerCode")
                setCustomerCode(v)
              }}
              onCustomerBlur={() => applyCustomerProfile(customerCode)}
              onClearCustomer={() => {
                clearFieldError("customerCode")
                setCustomerCode("")
                setCustomerName("")
                setCustomerEngName("")
                setCustomerAddress1("")
                setCustomerAddress2("")
              }}
              customerName={customerName}
              customerEngName={customerEngName}
              customerAddress1={customerAddress1}
              customerAddress2={customerAddress2}
              departmentCode={departmentCode}
              onDepartmentChange={(v) => {
                clearFieldError("departmentCode")
                setDepartmentCode(v)
              }}
              onDepartmentBlur={handleDepartmentBlur}
              deliveryMethod={deliveryMethod}
              onDeliveryMethodChange={setDeliveryMethod}
              shipFrom={shipFrom}
              onShipFromChange={(v) => {
                clearFieldError("shipFrom")
                setShipFrom(v)
              }}
              onShipFromBlur={() => handleRouteBlur("shipFrom", shipFrom)}
              shipTo={shipTo}
              onShipToChange={(v) => {
                clearFieldError("shipTo")
                setShipTo(v)
              }}
              onShipToBlur={() => handleRouteBlur("shipTo", shipTo)}
              shipToCustomer={shipToCustomer}
              onShipToCustomerChange={(v) => {
                clearFieldError("shipToCustomer")
                setShipToCustomer(v)
              }}
              onShipToCustomerBlur={handleShipToCustomerBlur}
              shipToCustomerName={shipToCustomerName}
              creditDays={creditDays}
              onCreditDaysChange={setCreditDays}
              currencyCode={currencyCode}
              onCurrencyCodeChange={(v) => {
                setCurrencyCode(v)
                const cu = currencies.find((c) => c.code === v)
                setExchangeRate(cu && cu.rate > 0 ? cu.rate : 1.0)
              }}
              exchangeRate={exchangeRate}
              onExchangeRateChange={setExchangeRate}
              refInvNo={refInvNo}
              onRefInvNoChange={setRefInvNo}
              refInvDate={refInvDate}
              onRefInvDateChange={setRefInvDate}
              refInvAmount={refInvAmount}
              onRefInvAmountChange={setRefInvAmount}
              installmentNo={installmentNo}
              onInstallmentNoChange={setInstallmentNo}
              installmentTotal={installmentTotal}
              onInstallmentTotalChange={setInstallmentTotal}
              conditionText={conditionText}
              onConditionTextChange={setConditionText}
              vatStatus={vatStatus}
              onVatStatusChange={(v) => {
                setVatStatus(v)
                setVatOverride(null)
              }}
              hasItems={items.length > 0}
              vatType={vatType}
              onVatTypeChange={setVatType}
              remark1={remark1}
              onRemark1Change={setRemark1}
              remark2={remark2}
              onRemark2Change={setRemark2}
              remark3={remark3}
              onRemark3Change={setRemark3}
              onOpenLookup={(k) => {
                setLookupContext("FORM")
                setLineWhsLookupIndex(null)
                setLookupKind(k)
              }}
              onOpenPendingSoModal={openPendingSoModal}
              formError={formError}
              errorFields={errorFields}
            />

            <Arm130DetailTabs
              activeTab={activeTab}
              onTabChange={setActiveTab}
              isReadOnly={isReadOnly}
              items={items}
              warehouses={warehouses}
              onUpdateItem={(idx, key, val) => {
                clearFieldError("items")
                setItems((prev) =>
                  prev.map((it, i) => {
                    if (i !== idx) return it
                    const next = { ...it, [key]: val }
                    const cvt = effectiveCvt(next.conv_factor)
                    if (key === "shipped_qty" || key === "shipped_qty2") {
                      const norm = normalizeDualQty(next.shipped_qty, next.shipped_qty2, cvt)
                      next.shipped_qty = norm.qty1
                      next.shipped_qty2 = norm.qty2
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
              onNormalizeQtyBlur={handleNormalizeQtyBlur}
              onWarehouseBlur={handleWarehouseBlur}
              onRemoveItem={(idx) => {
                setItems((prev) => prev.filter((_, i) => i !== idx))
                setVatOverride(null)
              }}
              onOpenLineWarehouseLookup={(idx) => {
                setLookupContext("FORM")
                setLineWhsLookupIndex(idx)
                setLookupKind("WAREHOUSE")
              }}
              onOpenLineColorLookup={(idx) => {
                setLookupContext("FORM")
                setLineColorLookupIndex(idx)
                setLookupKind("COLOR")
              }}
              onOpenLineSerialLookup={(idx) => setLineSerialLookupIndex(idx)}
              onOpenPendingSoModal={openPendingSoModal}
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

            {/* แถบสรุปมูลค่าสินค้า ภาษีมูลค่าเพิ่ม และยอดสุทธิ */}
            <div className="rounded-md border bg-card px-4 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="font-semibold text-slate-700 dark:text-slate-300">
                จำนวนเงินตัวอักษร: <span className="text-blue-700 dark:text-blue-400">({thaiBahtText(netTotal)})</span>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <div>
                  <span className="text-muted-foreground mr-1.5">มูลค่าก่อนภาษี:</span>
                  <span className="font-mono font-bold text-red-700 dark:text-red-400">{formatCurrency(subtotal)}</span>
                </div>
                <div>
                  <span className="text-muted-foreground mr-1.5">ภาษีมูลค่าเพิ่ม:</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                    {formatCurrency(computedVat)}
                  </span>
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

          {/* แถบปุ่มคำสั่งด้านล่างแถวเดียวของหน้าจอที่ 2 */}
          <div className="px-3 py-1.5 border-t border-border bg-card flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap shrink-0">
            <div className="flex items-center gap-1.5 shrink-0">
              {!isReadOnly && (
                <Button type="button" size="sm" disabled={saving} onClick={handleSaveDocument} className="h-7 px-3.5 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5 shrink-0">
                  <Check className="w-3.5 h-3.5" />
                  {saving ? "กำลังบันทึก..." : "บันทึกเอกสาร (F1)"}
                </Button>
              )}
              {isReadOnly && canEditCurrent && (
                <Button type="button" size="sm" onClick={() => setFormMode("EDIT")} className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5 shrink-0">
                  <Edit3 className="w-3.5 h-3.5" />
                  แก้ไขเอกสาร (F5)
                </Button>
              )}
              {formMode !== "CREATE" && (
                <Button type="button" variant="outline" size="sm" onClick={() => setPrintOpen(true)} className="h-7 px-3 text-xs gap-1.5 font-semibold shrink-0">
                  <Printer className="w-3.5 h-3.5 text-emerald-600" />
                  พิมพ์ใบส่งสินค้า / ใบกำกับภาษี (F2)
                </Button>
              )}
              {formMode !== "CREATE" && canCancelCurrent && currentRecordForCancel && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCancelError("")
                    setCancelTarget(currentRecordForCancel)
                  }}
                  className="h-7 px-3 text-xs border-rose-300 text-rose-700 hover:bg-rose-50 gap-1.5 font-semibold shrink-0"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  ยกเลิกเอกสาร (F4)
                </Button>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Button type="button" variant="outline" size="sm" onClick={() => setScreen("LIST")} className="h-7 px-3 text-xs gap-1.5 shrink-0">
                <ArrowLeft className="w-3.5 h-3.5" />
                กลับหน้ารายการ (F12)
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setScreen("LIST")} className="h-7 px-3 text-xs gap-1.5 shrink-0">
                ออก (F3)
              </Button>
            </div>
          </div>
        </>
      )}

      {/* หน้าต่างค้นหารหัส F2/F4 */}
      <Arm130CodeLookupModal
        kind={lookupKind}
        onClose={() => {
          setLookupKind(null)
          setLineWhsLookupIndex(null)
          setLineColorLookupIndex(null)
        }}
        companies={companies}
        branches={lookupContext === "LIST" ? filterBranches : formBranches}
        customers={customers}
        departments={departments}
        routes={routes}
        warehouses={warehouses}
        colors={colors}
        onSelectCustomer={(c) => {
          clearFieldError("customerCode")
          setCustomerCode(c.customer_code)
          setCustomerName(c.customer_name || "")
          setCustomerEngName(c.eng_name || "")
          setCustomerAddress1(c.address1 || "")
          setCustomerAddress2(c.address2 || "")
          if (c.credit_days !== undefined) setCreditDays(Number(c.credit_days) || 30)
          if (!shipToCustomer) {
            setShipToCustomer(c.customer_code)
            setShipToCustomerName(c.customer_name || "")
          }
        }}
        onSelectShipToCustomer={(c) => {
          clearFieldError("shipToCustomer")
          setShipToCustomer(c.customer_code)
          setShipToCustomerName(c.customer_name || "")
        }}
        onSelectCode={(k, code) => {
          if (k === "COMPANY") {
            if (lookupContext === "LIST") {
              setFilterCompany(code)
            } else {
              setCompanyCode(code)
              if (formMode === "CREATE") refreshPreviewDocNo(code, branchCode, invoiceDate)
            }
          } else if (k === "BRANCH") {
            if (lookupContext === "LIST") {
              setFilterBranch(code)
            } else {
              setBranchCode(code)
              if (formMode === "CREATE") refreshPreviewDocNo(companyCode, code, invoiceDate)
            }
          } else if (k === "DEPARTMENT") {
            if (lookupContext === "LIST") {
              setFilterDepartment(code)
            } else {
              clearFieldError("departmentCode")
              setDepartmentCode(code)
            }
          } else if (k === "SHIP_FROM") {
            clearFieldError("shipFrom")
            setShipFrom(code)
          } else if (k === "SHIP_TO_ROUTE") {
            clearFieldError("shipTo")
            setShipTo(code)
          } else if (k === "WAREHOUSE" && lineWhsLookupIndex !== null) {
            handleWarehouseBlur(lineWhsLookupIndex, code)
          } else if (k === "COLOR" && lineColorLookupIndex !== null) {
            setItems((prev) =>
              prev.map((it, idx) => (idx === lineColorLookupIndex ? { ...it, color_code: code } : it))
            )
          }
        }}
      />

      {/* หน้าต่างเลือกใบสั่งขายที่อนุมัติแล้วและมียอดค้างส่ง */}
      <Arm130PendingSoModal
        open={pendingSoOpen}
        onOpenChange={setPendingSoOpen}
        loading={loadingPendingSo}
        orders={pendingOrders}
        selectedItemKeys={new Set(items.map((x) => `${x.order_no}-${x.seq_no}`))}
        onSelectOrder={handleSelectPendingOrder}
        onSelectOrderItem={handleSelectPendingOrderItem}
      />

      {/* หน้าต่างค้นหาหมายเลขตัวถัง / ซีเรียล */}
      <ChassisLookupModal
        open={lineSerialLookupIndex !== null}
        onOpenChange={(open) => {
          if (!open) setLineSerialLookupIndex(null)
        }}
        initialSearch={lineSerialLookupIndex !== null ? items[lineSerialLookupIndex]?.serial_no || "" : ""}
        onSelect={(v: ChassisLookupItem) => {
          if (lineSerialLookupIndex !== null) {
            setItems((prev) =>
              prev.map((it, idx) =>
                idx === lineSerialLookupIndex
                  ? { ...it, serial_no: v.chassis_no, engine_no: v.engine_no || "" }
                  : it
              )
            )
          }
          setLineSerialLookupIndex(null)
        }}
      />

      {/* หน้าต่างยืนยันการยกเลิกใบส่งสินค้า */}
      <Arm130CancelDialog
        target={cancelTarget}
        cancelling={cancelling}
        errorMsg={cancelError}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />

      {/* หน้าต่างตัวอย่างก่อนพิมพ์ใบส่งสินค้า / ใบกำกับภาษี */}
      <Arm130PrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        docNo={editingDocNo || docNoDisplay}
        companyCode={companyCode}
        branchCode={branchCode}
        companyName={companies.find((c) => c.code === companyCode)?.name || ""}
        branchName={formBranches.find((b) => b.code === branchCode)?.name || ""}
        invoiceDate={invoiceDate}
        shipDate={shipDate}
        creditDays={creditDays}
        customerCode={customerCode}
        customerName={customerName}
        customerEngName={customerEngName}
        customerAddress1={customerAddress1}
        customerAddress2={customerAddress2}
        customerRegAddress={customerRegAddress}
        customerTaxId={customerTaxId}
        customerBranchLabel={customerBranchLabel}
        shipToCode={shipToCustomer}
        shipToName={shipToCustomerName}
        departmentCode={departmentCode}
        departmentName={departments.find((d) => d.code === departmentCode)?.name || ""}
        deliveryMethod={deliveryMethod}
        shipFromName={routes.find((r) => r.code === shipFrom)?.name || shipFrom}
        shipToRouteName={routes.find((r) => r.code === shipTo)?.name || shipTo}
        refInvNo={refInvNo}
        conditionText={conditionText}
        installmentNo={installmentNo}
        installmentTotal={installmentTotal}
        vatStatus={vatStatus}
        vatType={vatType}
        remark1={remark1}
        remark2={remark2}
        remark3={remark3}
        shippingMarks={shippingMarks}
        items={items}
        subtotal={subtotal}
        vatAmount={computedVat}
        netTotal={netTotal}
        isPrinted={isPrinted}
        glEntries={glEntries}
        onMarkedPrinted={() => setIsPrinted(true)}
      />
    </div>
  )
}
