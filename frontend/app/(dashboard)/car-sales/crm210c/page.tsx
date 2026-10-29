"use client"

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react"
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
} from "@/components/ui/dialog"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Eye,
  CheckCircle2,
  FileText,
  DollarSign,
  Gift,
  Plus,
  Trash2,
  Edit3,
  User,
  Car,
  ShieldCheck,
  Building2,
  Calendar,
  Sparkles,
  CreditCard,
  FileCheck,
  HelpCircle,
  XCircle,
} from "lucide-react"
import { formatCurrency, formatDocNo, cn, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const PAGE_SIZE = 10

// ─── Interfaces ─────────────────────────────────────────────────────────────

interface CarOrder {
  status: string | null
  order_no: number
  order_date: number
  order_date_formatted: string
  company_code: string
  branch_code: string
  department_code: string
  customer_code: string
  customer_name: string
  model_code: string
  model_name: string
  color_code: string
  color_name: string
  chassis_no: string
  engine_no: string
  unit_price: number
  discount_pct: number
  discount_amount: number
  net_amount: number
  tax_amount: number
  down_payment: number
  sale_type: string
  finance_code: string
  finance_name: string
  terms_months: number
  interest_rate: number
  monthly_payment: number
  other_expenses: number
  red_plate_deposit: number
  reg_fee: number
  booking_deposit: number
  insurance_fee: number
  salesman_code: number
  salesman_name: string
  delivery_date: number
  delivery_date_formatted: string
  is_approved: boolean
  is_printed: boolean
  accessories_count: number
  note1?: string
  note2?: string
}

interface AccessoryItem {
  item_code?: string
  item_name: string
  quantity: number
  unit_price: number
  total_amount: number
  is_free: boolean
  warehouse: string
  note?: string
}

interface ChassisOption {
  frame_no: string
  engine_no: string
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  current_whs: string
  unit_cost: number
}

interface CustomerOption {
  code: string
  name: string
  address1: string
  address2: string
  tel: string
  tax_id: string
  customer_type: string
  customer_type_label: string
}

interface SalesmanOption {
  code: number
  name: string
  department: string
  company: string
  branch: string
}

interface ModelOption {
  code: string
  name: string
  category: string
}

interface ColorOption {
  code: string
  name: string
  eng_name: string
}

interface FinanceOption {
  code: string
  name: string
  address: string
}

// ─── Default Wizard State ───────────────────────────────────────────────────

function getTodayAS400Date(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

function getInitialWizardForm() {
  return {
    order_no: 0,
    company_code: "99",
    branch_code: "00",
    department_code: "01",
    order_date: getTodayAS400Date(),
    customer_code: "",
    customer_name: "",
    customer_type: "1",
    customer_address1: "",
    customer_address2: "",
    customer_phone: "",
    customer_tax_id: "",
    salesman_code: 0,
    salesman_name: "",
    broker_code: "",
    // Vehicle
    model_code: "",
    model_name: "",
    color_code: "",
    color_name: "",
    chassis_no: "",
    engine_no: "",
    product_type: "N",
    warehouse: "GD1",
    delivery_date: "",
    // Financials
    car_price: 0,
    discount_pct: 0,
    discount_amount: 0,
    net_price: 0,
    tax_amount: 0,
    sale_type: "S", // S = Cash, F = Finance
    // Finance Details
    finance_code: "",
    finance_name: "",
    down_payment: 0,
    finance_amount: 0,
    terms_months: 60,
    interest_rate: 2.5,
    monthly_payment: 0,
    // Expenses
    red_plate_deposit: 3000,
    reg_fee: 4500,
    booking_deposit: 5000,
    insurance_fee: 0,
    other_expenses: 7500, // 3000 + 4500
    // Notes
    notes: "",
    accessories: [] as AccessoryItem[],
  }
}

export default function CRM210CPage() {
  const router = useRouter()

  // ── Main Orders Hub States ──
  const [orders, setOrders] = useState<CarOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [totalNetAmount, setTotalNetAmount] = useState(0)

  // Filters (Rule 20)
  const [companyFilter, setCompanyFilter] = useState("99")
  const [branchFilter, setBranchFilter] = useState("00")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [approvalFilter, setApprovalFilter] = useState("ALL")
  const [searchQuery, setSearchQuery] = useState("")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [salesmanFilter, setSalesmanFilter] = useState("")

  // Pagination & Row Selection (Rule 7, Rule 12)
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(0)

  // ── Wizard State (Rule 13, Rule 27) ──
  const [isWizardOpen, setIsWizardOpen] = useState(false)
  const [wizardMode, setWizardMode] = useState<"create" | "edit">("create")
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1)
  const [formData, setFormData] = useState(getInitialWizardForm())
  const [editingOrderState, setEditingOrderState] = useState<{ status: string | null; is_approved: boolean }>({
    status: "A",
    is_approved: false,
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [printImmediately, setPrintImmediately] = useState(true)

  const isReadOnlyOrder =
    wizardMode === "edit" && (editingOrderState.is_approved || editingOrderState.status === "C")

  const displayedOrders = useMemo(() => {
    return orders.filter((o) => {
      if (approvalFilter === "EDITABLE") return !o.is_approved && o.status !== "C"
      if (approvalFilter === "APPROVED") return Boolean(o.is_approved)
      return true
    })
  }, [orders, approvalFilter])

  // Accessories in Wizard
  const [newAccName, setNewAccName] = useState("")
  const [newAccQty, setNewAccQty] = useState(1)
  const [newAccPrice, setNewAccPrice] = useState(0)
  const [newAccIsFree, setNewAccIsFree] = useState(true)

  // ── Lookups State ──
  const [salesmenList, setSalesmenList] = useState<SalesmanOption[]>([])
  const [modelsList, setModelsList] = useState<ModelOption[]>([])
  const [colorsList, setColorsList] = useState<ColorOption[]>([])
  const [financeList, setFinanceList] = useState<FinanceOption[]>([])
  const [chassisList, setChassisList] = useState<ChassisOption[]>([])

  // F4 Search Modals State (Rule 14)
  const [isChassisModalOpen, setIsChassisModalOpen] = useState(false)
  const [chassisSearchQuery, setChassisSearchQuery] = useState("")
  const [isLookingUpChassis, setIsLookingUpChassis] = useState(false)
  const [chassisWarning, setChassisWarning] = useState("")

  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false)
  const [customerSearchQuery, setCustomerSearchQuery] = useState("")
  const [customerModalList, setCustomerModalList] = useState<CustomerOption[]>([])
  const [isLookingUpCustomer, setIsLookingUpCustomer] = useState(false)

  // ── Voucher Printing & Isolated Iframe (Rule 15, Rule 23) ──
  const [isPrintOpen, setIsPrintOpen] = useState(false)
  const [printOrderData, setPrintOrderData] = useState<any | null>(null)
  const printIframeRef = useRef<HTMLIFrameElement>(null)

  // ── 1. Fetch Orders ──
  const fetchOrders = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/car/orders", window.location.origin)
      url.searchParams.set("company_code", companyFilter)
      url.searchParams.set("branch_code", branchFilter)
      url.searchParams.set("status", statusFilter)
      url.searchParams.set("page", String(page))
      url.searchParams.set("limit", String(PAGE_SIZE))

      if (searchQuery.trim()) url.searchParams.set("search", searchQuery.trim())
      if (dateFrom.trim()) url.searchParams.set("date_from", dateFrom.trim())
      if (dateTo.trim()) url.searchParams.set("date_to", dateTo.trim())
      if (salesmanFilter.trim()) url.searchParams.set("salesman", salesmanFilter.trim())

      const res = await fetch(url.toString())
      if (res.ok) {
        const data = await res.json()
        setOrders(data.items || [])
        setTotalCount(data.total || 0)
        setTotalNetAmount(data.total_net_amount || 0)
        setSelectedRowIndex(0)
      } else {
        console.error("Failed to fetch car orders", res.status)
        setOrders([])
      }
    } catch (err) {
      console.error("Error fetching car orders", err)
      setOrders([])
    } finally {
      setLoading(false)
    }
  }, [companyFilter, branchFilter, statusFilter, page, searchQuery, dateFrom, dateTo, salesmanFilter])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  // ── 2. Fetch Lookups on Mount ──
  useEffect(() => {
    async function loadLookups() {
      try {
        const [salesmenRes, modelsRes, colorsRes, financeRes] = await Promise.all([
          fetch("/api/v1/car/lookups/salesmen"),
          fetch("/api/v1/car/lookups/models"),
          fetch("/api/v1/car/lookups/colors"),
          fetch("/api/v1/car/lookups/finance-companies"),
        ])
        if (salesmenRes.ok) setSalesmenList(await salesmenRes.json())
        if (modelsRes.ok) setModelsList(await modelsRes.json())
        if (colorsRes.ok) setColorsList(await colorsRes.json())
        if (financeRes.ok) setFinanceList(await financeRes.json())
      } catch (err) {
        console.error("Error loading car lookups", err)
      }
    }
    loadLookups()
  }, [])

  // ── 3. Fetch Next Order Number When Opening Create Wizard ──
  const handleOpenCreateWizard = async () => {
    try {
      const res = await fetch(`/api/v1/car/orders/next-no?company_code=${companyFilter}&branch_code=${branchFilter}`)
      let nextNo = 0
      if (res.ok) {
        const data = await res.json()
        nextNo = data.next_order_no
      }
      setFormData({
        ...getInitialWizardForm(),
        order_no: nextNo,
        company_code: companyFilter,
        branch_code: branchFilter,
      })
      setEditingOrderState({ status: "A", is_approved: false })
      setWizardMode("create")
      setWizardStep(1)
      setIsWizardOpen(true)
    } catch (err) {
      console.error("Error fetching next order no", err)
    }
  }

  // ── 4. Open Edit Wizard ──
  const handleOpenEditWizard = async (orderNo: number, rowOrder?: CarOrder) => {
    try {
      const res = await fetch(`/api/v1/car/orders/${orderNo}`)
      if (res.ok) {
        const data = await res.json()
        const resolvedStatus = data.status ?? rowOrder?.status ?? "A"
        const resolvedApproved = Boolean(data.is_approved || rowOrder?.is_approved)
        setEditingOrderState({
          status: resolvedStatus,
          is_approved: resolvedApproved,
        })
        setFormData({
          order_no: data.order_no,
          company_code: data.company_code || "99",
          branch_code: data.branch_code || "00",
          department_code: data.department_code || "01",
          order_date: data.order_date_formatted || getTodayAS400Date(),
          customer_code: data.customer_code || "",
          customer_name: data.customer_name || "",
          customer_type: (data.customer_code || "").startsWith("1") ? "1" : "2",
          customer_address1: data.customer_address1 || "",
          customer_address2: data.customer_address2 || "",
          customer_phone: data.customer_phone || "",
          customer_tax_id: data.customer_tax_id || "",
          salesman_code: data.salesman_code || 0,
          salesman_name: data.salesman_name || "",
          broker_code: data.broker_code || "",
          // Vehicle
          model_code: data.model_code || "",
          model_name: data.model_name || "",
          color_code: data.color_code || "",
          color_name: data.color_name || "",
          chassis_no: data.chassis_no || "",
          engine_no: data.engine_no || "",
          product_type: data.product_type || "N",
          warehouse: data.warehouse || "GD1",
          delivery_date: data.delivery_date_formatted || "",
          // Financials
          car_price: data.unit_price || 0,
          discount_pct: data.discount_pct || 0,
          discount_amount: data.discount_amount || 0,
          net_price: data.net_amount || 0,
          tax_amount: data.tax_amount || 0,
          sale_type: data.sale_type || "S",
          finance_code: data.finance_code || "",
          finance_name: data.finance_name || "",
          down_payment: data.down_payment || 0,
          finance_amount: data.finance_amount || (data.net_amount - data.down_payment),
          terms_months: data.terms_months || 60,
          interest_rate: data.interest_rate || 2.5,
          monthly_payment: data.monthly_payment || 0,
          red_plate_deposit: data.red_plate_deposit || 0,
          reg_fee: data.reg_fee || 0,
          booking_deposit: data.booking_deposit || 0,
          insurance_fee: data.insurance_fee || 0,
          other_expenses: data.other_expenses || 0,
          notes: data.note1 || "",
          accessories: (data.accessories || []).map((a: any) => ({
            item_code: a.item_code || "",
            item_name: a.item_name || "",
            quantity: a.quantity || 1,
            unit_price: a.unit_price || 0,
            total_amount: a.total_amount || 0,
            is_free: a.is_free,
            warehouse: a.warehouse || "GD1",
          })),
        })
        setWizardMode("edit")
        setWizardStep(1)
        setIsWizardOpen(true)
      }
    } catch (err) {
      console.error("Error loading order for edit", err)
    }
  }

  // ── 5. Driver Key: 2-Way Chassis Lookup & Auto-fill (Rule 5) ──
  const fetchChassisListModal = async (search: string) => {
    setIsLookingUpChassis(true)
    try {
      const url = new URL("/api/v1/car/lookups/chassis", window.location.origin)
      if (search.trim()) url.searchParams.set("search", search.trim())
      const res = await fetch(url.toString())
      if (res.ok) {
        setChassisList(await res.json())
      }
    } catch (err) {
      console.error("Error searching chassis", err)
    } finally {
      setIsLookingUpChassis(false)
    }
  }

  const handleSelectChassis = (ch: ChassisOption) => {
    setFormData((prev) => ({
      ...prev,
      chassis_no: ch.frame_no,
      engine_no: ch.engine_no,
      model_code: ch.item_code,
      model_name: ch.item_name,
      color_code: ch.color_code,
      color_name: ch.color_name,
      warehouse: ch.current_whs || "GD1",
      car_price: ch.unit_cost > 0 ? ch.unit_cost : prev.car_price,
      net_price: ch.unit_cost > 0 ? ch.unit_cost - prev.discount_amount : prev.net_price,
    }))
    setChassisWarning("")
    setIsChassisModalOpen(false)
  }

  const handleChassisBlurOrEnter = async (frameNo: string) => {
    const clean = frameNo.trim()
    if (!clean) return
    setIsLookingUpChassis(true)
    try {
      const url = new URL("/api/v1/car/lookups/chassis", window.location.origin)
      url.searchParams.set("search", clean)
      const res = await fetch(url.toString())
      if (res.ok) {
        const data: ChassisOption[] = await res.json()
        const exact = data.find((d) => d.frame_no.toUpperCase() === clean.toUpperCase())
        if (exact) {
          handleSelectChassis(exact)
          setChassisWarning("")
        } else if (data.length > 0) {
          setChassisList(data)
          setChassisSearchQuery(clean)
          setIsChassisModalOpen(true)
          setChassisWarning(`พบ ${data.length} รายการที่ใกล้เคียง กรุณาเลือกจากหน้าต่างค้นหา`)
        } else {
          setChassisWarning(`⚠️ ไม่พบเลขคัสซี "${clean}" ในคลังสินค้า`)
        }
      }
    } catch (err) {
      console.error("Error looking up chassis", err)
    } finally {
      setIsLookingUpChassis(false)
    }
  }

  // ── 6. Customer 2-Way Lookup & Auto-fill ──
  const searchCustomerModal = async (query: string) => {
    setIsLookingUpCustomer(true)
    try {
      const url = new URL("/api/v1/car/lookups/customers", window.location.origin)
      if (query.trim()) url.searchParams.set("search", query.trim())
      const res = await fetch(url.toString())
      if (res.ok) {
        setCustomerModalList(await res.json())
      }
    } catch (err) {
      console.error("Error searching customers", err)
    } finally {
      setIsLookingUpCustomer(false)
    }
  }

  const handleSelectCustomer = (c: CustomerOption) => {
    setFormData((prev) => ({
      ...prev,
      customer_code: c.code,
      customer_name: c.name,
      customer_type: c.customer_type || "1",
      customer_address1: c.address1,
      customer_address2: c.address2,
      customer_phone: c.tel,
      customer_tax_id: c.tax_id,
    }))
    setIsCustomerModalOpen(false)
  }

  const handleCustomerCodeBlur = async (code: string) => {
    const clean = code.trim()
    if (!clean) return
    try {
      const url = new URL("/api/v1/car/lookups/customers", window.location.origin)
      url.searchParams.set("search", clean)
      const res = await fetch(url.toString())
      if (res.ok) {
        const data: CustomerOption[] = await res.json()
        const exact = data.find((d) => d.code === clean)
        if (exact) {
          handleSelectCustomer(exact)
        }
      }
    } catch (err) {
      console.error("Error on customer blur", err)
    }
  }

  // ── 7. Real-Time Finance & Amount Calculations ──
  const calculateFinancials = (price: number, discAmt: number, down: number, terms: number, rate: number) => {
    const net = Math.max(0, price - discAmt)
    const vat = net * 0.07 // 7% VAT
    const famt = Math.max(0, net - down)
    const years = terms > 0 ? terms / 12.0 : 0
    const totalInterest = famt * (rate / 100.0) * years
    const totalPayable = famt + totalInterest
    const monthly = terms > 0 ? totalPayable / terms : 0
    return {
      net_price: net,
      tax_amount: vat,
      finance_amount: famt,
      monthly_payment: Math.round(monthly),
    }
  }

  const handlePriceOrDiscountChange = (newPrice: number, newDiscAmt: number) => {
    const calc = calculateFinancials(
      newPrice,
      newDiscAmt,
      formData.down_payment,
      formData.terms_months,
      formData.interest_rate
    )
    setFormData((prev) => ({
      ...prev,
      car_price: newPrice,
      discount_amount: newDiscAmt,
      discount_pct: newPrice > 0 ? Number(((newDiscAmt / newPrice) * 100).toFixed(2)) : 0,
      ...calc,
    }))
  }

  const handleDownPaymentChange = (down: number) => {
    const calc = calculateFinancials(
      formData.car_price,
      formData.discount_amount,
      down,
      formData.terms_months,
      formData.interest_rate
    )
    setFormData((prev) => ({
      ...prev,
      down_payment: down,
      ...calc,
    }))
  }

  const handleTermsOrRateChange = (terms: number, rate: number) => {
    const calc = calculateFinancials(
      formData.car_price,
      formData.discount_amount,
      formData.down_payment,
      terms,
      rate
    )
    setFormData((prev) => ({
      ...prev,
      terms_months: terms,
      interest_rate: rate,
      ...calc,
    }))
  }

  // ── 8. Accessory Handlers ──
  const handleAddAccessory = () => {
    if (!newAccName.trim()) return
    const newItem: AccessoryItem = {
      item_name: newAccName.trim(),
      quantity: newAccQty || 1,
      unit_price: newAccIsFree ? 0 : newAccPrice,
      total_amount: newAccIsFree ? 0 : (newAccQty || 1) * newAccPrice,
      is_free: newAccIsFree,
      warehouse: "GD1",
    }
    setFormData((prev) => ({
      ...prev,
      accessories: [...prev.accessories, newItem],
    }))
    setNewAccName("")
    setNewAccQty(1)
    setNewAccPrice(0)
    setNewAccIsFree(true)
  }

  const handleAddQuickChipAccessory = (title: string, defaultPrice: number = 0, isFree: boolean = true) => {
    const exists = formData.accessories.some((a) => a.item_name === title)
    if (exists) return
    const item: AccessoryItem = {
      item_name: title,
      quantity: 1,
      unit_price: isFree ? 0 : defaultPrice,
      total_amount: isFree ? 0 : defaultPrice,
      is_free: isFree,
      warehouse: "GD1",
    }
    setFormData((prev) => ({
      ...prev,
      accessories: [...prev.accessories, item],
    }))
  }

  const handleRemoveAccessory = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      accessories: prev.accessories.filter((_, i) => i !== idx),
    }))
  }

  // ── 9. Save Order (POST / PUT) ──
  const handleSaveOrder = async () => {
    if (!formData.customer_code.trim()) {
      alert("กรุณาระบุรหัสลูกค้า (Customer Code)")
      setWizardStep(1)
      return
    }
    if (!formData.model_code.trim()) {
      alert("กรุณาเลือกรุ่นรถยนต์ (Model Code)")
      setWizardStep(2)
      return
    }

    setIsSubmitting(true)
    try {
      const isCreate = wizardMode === "create"
      const url = isCreate ? "/api/v1/car/orders" : `/api/v1/car/orders/${formData.order_no}`
      const method = isCreate ? "POST" : "PUT"

      const payload = {
        company_code: formData.company_code,
        branch_code: formData.branch_code,
        department_code: formData.department_code,
        order_no: formData.order_no,
        order_date: formData.order_date,
        customer_code: formData.customer_code,
        customer_name: formData.customer_name,
        customer_type: formData.customer_type,
        salesman_code: formData.salesman_code || 0,
        broker_code: formData.broker_code,
        model_code: formData.model_code,
        color_code: formData.color_code,
        chassis_no: formData.chassis_no,
        engine_no: formData.engine_no,
        product_type: formData.product_type,
        warehouse: formData.warehouse,
        delivery_date: formData.delivery_date,
        car_price: formData.car_price,
        discount_pct: formData.discount_pct,
        discount_amount: formData.discount_amount,
        net_price: formData.net_price,
        tax_amount: formData.tax_amount,
        sale_type: formData.sale_type,
        finance_code: formData.finance_code,
        down_payment: formData.down_payment,
        finance_amount: formData.finance_amount,
        terms_months: formData.terms_months,
        interest_rate: formData.interest_rate,
        monthly_payment: formData.monthly_payment,
        red_plate_deposit: formData.red_plate_deposit,
        reg_fee: formData.reg_fee,
        booking_deposit: formData.booking_deposit,
        insurance_fee: formData.insurance_fee,
        other_expenses: formData.other_expenses,
        notes: formData.notes,
        accessories: formData.accessories,
      }

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (res.ok) {
        const result = await res.json()
        setIsWizardOpen(false)
        await fetchOrders()

        if (printImmediately) {
          handleOpenPrintPreview(result.order_no || formData.order_no)
        }
      } else {
        const err = await res.json()
        alert(`เกิดข้อผิดพลาดในการบันทึก: ${err.detail || res.statusText}`)
      }
    } catch (err) {
      console.error("Error saving order", err)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setIsSubmitting(false)
    }
  }

  // ── 10. Voucher Print Preview (CRM211P) & Isolated Iframe (Rule 15, Rule 23) ──
  const handleOpenPrintPreview = async (orderNo: number) => {
    try {
      const res = await fetch(`/api/v1/car/orders/${orderNo}`)
      if (res.ok) {
        const data = await res.json()
        setPrintOrderData(data)
        setIsPrintOpen(true)
      }
    } catch (err) {
      console.error("Error fetching order for print", err)
    }
  }

  const printViaIsolatedIframe = () => {
    if (!printOrderData) return
    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.left = "-9999px"
    iframe.style.top = "-9999px"
    iframe.style.width = "210mm"
    iframe.style.height = "297mm"
    iframe.style.border = "0"
    document.body.appendChild(iframe)

    const doc = iframe.contentWindow?.document
    if (!doc) return

    const d = printOrderData
    const itemsHtml = (d.accessories || [])
      .map(
        (a: any, i: number) => `
        <tr style="border-bottom: 1px dashed #cbd5e1;">
          <td style="padding: 4px 6px; text-align: center;">${i + 1}</td>
          <td style="padding: 4px 6px;">${a.item_name}</td>
          <td style="padding: 4px 6px; text-align: center;">${a.quantity}</td>
          <td style="padding: 4px 6px; text-align: right;">${a.is_free ? "แถมฟรี" : Number(a.unit_price).toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
          <td style="padding: 4px 6px; text-align: right;">${a.is_free ? "-" : Number(a.total_amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
        </tr>
      `
      )
      .join("")

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>CRM211P_ใบสั่งจองรถยนต์_${formatDocNo(d.order_no)}</title>
        <style>
          @page { size: A4 portrait; margin: 10mm; }
          body { font-family: 'Sarabun', 'Cordia New', sans-serif; font-size: 13px; color: #0f172a; margin: 0; padding: 0; line-height: 1.35; }
          .header-box { border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 10px; display: flex; justify-content: space-between; }
          .title-th { font-size: 18px; font-weight: bold; color: #b91c1c; }
          .title-en { font-size: 11px; color: #475569; }
          .grid-2 { display: flex; gap: 15px; margin-bottom: 8px; }
          .box { border: 1px solid #94a3b8; border-radius: 4px; padding: 8px; flex: 1; }
          .box-title { font-weight: bold; font-size: 13px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-bottom: 6px; color: #1e293b; background: #f8fafc; padding: 3px 6px; }
          table { width: 100%; border-collapse: collapse; font-size: 12px; }
          th { background: #f1f5f9; border-top: 1px solid #94a3b8; border-bottom: 1px solid #94a3b8; padding: 5px; font-weight: bold; }
          .num-col { text-align: right; }
          .sig-row { display: flex; justify-content: space-between; margin-top: 25px; padding-top: 15px; border-top: 1px solid #cbd5e1; }
          .sig-col { text-align: center; width: 23%; font-size: 11px; }
          .sig-line { margin-top: 35px; border-top: 1px dotted #64748b; padding-top: 4px; }
        </style>
      </head>
      <body>
        <!-- Header -->
        <div class="header-box">
          <div>
            <div style="font-size: 16px; font-weight: bold;">บริษัท ระยองอีซูซุเซลส์ จำกัด (RAYONG ISUZU SALES CO., LTD.)</div>
            <div style="font-size: 11px; color: #475569;">สำนักงานใหญ่: 99 หมู่ 1 ต.เชิงเนิน อ.เมืองระยอง จ.ระยอง 21000 โทร. 038-611111</div>
            <div class="title-th" style="margin-top: 4px;">ใบสั่งจองรถยนต์ / สัญญาจองรถยนต์</div>
            <div class="title-en">VEHICLE BOOKING AGREEMENT (CRM211P / AS-400 STANDARD)</div>
          </div>
          <div style="text-align: right;">
            <div style="font-size: 16px; font-weight: bold; color: #b91c1c;">เลขที่ใบจอง: ${formatDocNo(d.order_no)}</div>
            <div style="font-size: 12px;">วันที่จอง: <strong>${d.order_date_formatted || "-"}</strong></div>
            <div style="font-size: 12px;">แผนก: 01 (ฝ่ายขายรถใหม่)</div>
            <div style="font-size: 12px;">ที่ปรึกษาการขาย: <strong>${d.salesman_name || "-"}</strong></div>
          </div>
        </div>

        <!-- Section 1 & 2: Customer & Vehicle -->
        <div class="grid-2">
          <div class="box">
            <div class="box-title">1. ข้อมูลผู้สั่งจอง (Customer Information)</div>
            <div>ชื่อผู้สั่งจอง: <strong>${d.customer_name || "-"}</strong> (รหัส: ${d.customer_code})</div>
            <div>เลขประจำตัวประชาชน/ผู้เสียภาษี: <strong>${d.customer_tax_id || "-"}</strong></div>
            <div>ที่อยู่: ${d.customer_address1 || "-"} ${d.customer_address2 || ""}</div>
            <div>เบอร์โทรศัพท์: <strong>${d.customer_phone || "-"}</strong></div>
          </div>
          <div class="box">
            <div class="box-title">2. รายละเอียดรถยนต์ที่สั่งจอง (Vehicle Specification)</div>
            <div>ยี่ห้อ: <strong>ISUZU</strong> | รุ่น: <strong>${d.model_name || d.model_code || "-"}</strong></div>
            <div>สี: <strong>${d.color_name || d.color_code || "-"}</strong> | สภาพ: <strong>${d.product_type === "O" ? "รถใช้แล้ว" : "รถใหม่"}</strong></div>
            <div>เลขคัสซี (Chassis): <strong style="color: #b91c1c;">${d.chassis_no || "-"}</strong></div>
            <div>เลขเครื่องยนต์ (Engine): <strong>${d.engine_no || "-"}</strong> | คลัง: <strong>${d.warehouse || "GD1"}</strong></div>
            <div>กำหนดส่งมอบโดยประมาณ: <strong>${d.delivery_date_formatted || "ตามตกลง"}</strong></div>
          </div>
        </div>

        <!-- Section 3: Financial & Payment Terms -->
        <div class="box" style="margin-bottom: 8px;">
          <div class="box-title">3. เงื่อนไขทางการเงินและการชำระเงิน (Financial & Payment Terms)</div>
          <table style="margin-top: 4px;">
            <tr>
              <td style="width: 50%; vertical-align: top;">
                <div>ราคารถยนต์มาตรฐาน: <strong>${Number(d.unit_price).toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท</strong></div>
                <div>ส่วนลดเงินสดพิเศษ: <span style="color: #15803d;">-${Number(d.discount_amount).toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท</span> (${d.discount_pct}%)</div>
                <div>ราคาสุทธิ: <strong style="font-size: 14px; color: #b91c1c;">${Number(d.net_amount).toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท</strong> (รวม VAT 7%)</div>
                <div style="margin-top: 4px;">ประเภทการขาย: <strong>${d.sale_type === "F" ? "เช่าซื้อ / สถาบันการเงิน" : "เงินสด"}</strong></div>
                ${
                  d.sale_type === "F"
                    ? `<div>สถาบันการเงิน (ไฟแนนซ์): <strong>${d.finance_name || d.finance_code || "-"}</strong></div>
                       <div>เงินดาวน์: <strong>${Number(d.down_payment).toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท</strong> | ยอดจัด: <strong>${Number(d.finance_amount).toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท</strong></div>
                       <div>ผ่อนจำนวน: <strong>${d.terms_months} งวด</strong> | ดอกเบี้ย: <strong>${d.interest_rate}%</strong> | ค่างวดละ: <strong style="color: #1e3a8a;">${Number(d.monthly_payment).toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท/เดือน</strong></div>`
                    : ""
                }
              </td>
              <td style="width: 50%; vertical-align: top; border-left: 1px dashed #cbd5e1; padding-left: 10px;">
                <div>ค่ามัดจำป้ายแดง: ${Number(d.red_plate_deposit).toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท</div>
                <div>ค่าจดทะเบียน: ${Number(d.reg_fee).toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท</div>
                <div>ค่า พ.ร.บ. / ประกันภัย: ${Number(d.insurance_fee).toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท</div>
                <div>รวมค่าใช้จ่ายอื่นๆ: <strong>${Number(d.other_expenses).toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท</strong></div>
                <div style="margin-top: 4px; border-top: 1px solid #cbd5e1; padding-top: 4px;">
                  <div>หัก เงินมัดจำการจองชำระแล้ว: <strong style="color: #15803d;">${Number(d.booking_deposit).toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท</strong></div>
                  <div style="font-size: 14px; font-weight: bold; color: #b91c1c; margin-top: 2px;">
                    คงเหลือยอดเงินชำระวันรับรถ: ${Number(d.down_payment + d.other_expenses - d.booking_deposit).toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท
                  </div>
                </div>
              </td>
            </tr>
          </table>
        </div>

        <!-- Section 4: Free Goods & Accessories -->
        <div class="box" style="margin-bottom: 8px;">
          <div class="box-title">4. รายการของแถมและอุปกรณ์ตกแต่ง (Free Goods & Accessories)</div>
          <table>
            <thead>
              <tr>
                <th style="width: 8%;">ลำดับ</th>
                <th style="text-align: left;">รายการอุปกรณ์ตกแต่ง / ของแถม</th>
                <th style="width: 12%;">จำนวน</th>
                <th style="width: 20%;" class="num-col">ราคาต่อหน่วย</th>
                <th style="width: 20%;" class="num-col">รวมเงิน</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHtml || '<tr><td colspan="5" style="text-align: center; padding: 8px; color: #64748b;">ไม่มีรายการของแถมเพิ่มเติม</td></tr>'}
            </tbody>
          </table>
        </div>

        <!-- Section 5: Terms -->
        <div style="font-size: 11px; color: #475569; margin-top: 6px;">
          <strong>เงื่อนไขข้อตกลงการจอง:</strong> 1. เงินมัดจำการจองถือเป็นส่วนหนึ่งของราคารถยนต์ 2. ในกรณีจัดเช่าซื้อ หากสถาบันการเงินไม่อนุมัติสินเชื่อ บริษัทฯ ยินดีคืนเงินมัดจำเต็มจำนวน 3. ผู้สั่งจองตกลงรับรถตามกำหนดและสถานที่ที่ระบุไว้ข้างต้น
        </div>

        <!-- Section 6: 4-Column Signatures -->
        <div class="sig-row">
          <div class="sig-col">
            <div class="sig-line">ลงชื่อ ..........................................</div>
            <div>( ${d.customer_name || "ผู้สั่งจอง"} )</div>
            <div style="color: #64748b;">ผู้สั่งจอง / ลูกค้า</div>
          </div>
          <div class="sig-col">
            <div class="sig-line">ลงชื่อ ..........................................</div>
            <div>( ${d.salesman_name || "ที่ปรึกษาการขาย"} )</div>
            <div style="color: #64748b;">ที่ปรึกษาการขาย</div>
          </div>
          <div class="sig-col">
            <div class="sig-line">ลงชื่อ ..........................................</div>
            <div>( .......................................... )</div>
            <div style="color: #64748b;">ผู้จัดการฝ่ายขาย</div>
          </div>
          <div class="sig-col">
            <div class="sig-line">ลงชื่อ ..........................................</div>
            <div>( .......................................... )</div>
            <div style="color: #64748b;">ผู้จัดการทั่วไป / กก.ผจก.</div>
          </div>
        </div>
      </body>
      </html>
    `

    doc.open()
    doc.write(htmlContent)
    doc.close()

    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe)
        }
      }, 1000)
    }, 400)
  }

  // ── 11. Keyboard Navigation (Rule 21) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isWizardOpen || isChassisModalOpen || isCustomerModalOpen || isPrintOpen) {
        if (e.key === "Escape") {
          if (isChassisModalOpen) setIsChassisModalOpen(false)
          else if (isCustomerModalOpen) setIsCustomerModalOpen(false)
          else if (isPrintOpen) setIsPrintOpen(false)
          else if (isWizardOpen) setIsWizardOpen(false)
        }
        return
      }

      if (e.key === "F1" || e.key === "F6") {
        e.preventDefault()
        handleOpenCreateWizard()
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedRowIndex !== null && displayedOrders[selectedRowIndex]) {
          handleOpenEditWizard(displayedOrders[selectedRowIndex].order_no, displayedOrders[selectedRowIndex])
        }
      } else if (e.key === "F8") {
        e.preventDefault()
        if (selectedRowIndex !== null && displayedOrders[selectedRowIndex]) {
          handleOpenPrintPreview(displayedOrders[selectedRowIndex].order_no)
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/car-sales")
      } else if (e.key === "ArrowDown") {
        e.preventDefault()
        setSelectedRowIndex((prev) => (prev === null ? 0 : Math.min(displayedOrders.length - 1, prev + 1)))
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setSelectedRowIndex((prev) => (prev === null ? 0 : Math.max(0, prev - 1)))
      } else if (e.key === "Enter") {
        e.preventDefault()
        if (selectedRowIndex !== null && displayedOrders[selectedRowIndex]) {
          handleOpenEditWizard(displayedOrders[selectedRowIndex].order_no, displayedOrders[selectedRowIndex])
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isWizardOpen, isChassisModalOpen, isCustomerModalOpen, isPrintOpen, selectedRowIndex, displayedOrders, router])

  // ── 12. Export to Excel ──
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "CRM210C",
      reportTitle: "รายงานใบสั่งจองรถยนต์ (Car Booking Orders)",
      params: {
        "บริษัท": companyFilter === "99" ? "99 — บ.ระยองอีซูซุเซลส์ จก." : companyFilter,
        "สาขา": branchFilter === "00" ? "00 — สำนักงานใหญ่" : branchFilter,
        "สถานะ": statusFilter === "A" ? "ปกติ" : statusFilter === "C" ? "ยกเลิก" : "ทั้งหมด",
      },
      headers: [
        "ลำดับ",
        "เลขที่ใบจอง",
        "วันที่จอง",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "รุ่นรถ",
        "สี",
        "เลขคัสซี",
        "เลขเครื่องยนต์",
        "ประเภทการขาย",
        "ราคารถ",
        "ส่วนลด",
        "ราคาสุทธิ",
        "เงินดาวน์",
        "ค่างวดต่อเดือน",
        "พนักงานขาย",
        "กำหนดส่งมอบ",
        "สถานะ",
      ],
      rows: orders.map((o, idx) => [
        idx + 1,
        o.order_no,
        o.order_date_formatted,
        o.customer_code,
        o.customer_name,
        o.model_name || o.model_code,
        o.color_name || o.color_code,
        o.chassis_no,
        o.engine_no,
        o.sale_type === "F" ? "เช่าซื้อ" : "เงินสด",
        o.unit_price,
        o.discount_amount,
        o.net_amount,
        o.down_payment,
        o.monthly_payment,
        o.salesman_name,
        o.delivery_date_formatted,
        o.status === "C" ? "ยกเลิก" : "ปกติ",
      ]),
    })
  }

  const totalPages = Math.ceil(totalCount / PAGE_SIZE) || 1

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans">
      {/* ── Fixed Header (Zero-Action Clean Top Header) ── */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 flex items-center justify-between shadow-xs shrink-0">
        <div className="flex items-center gap-3">
          <Badge className="bg-red-700 text-white font-mono text-xs px-2 py-0.5">CRM210C</Badge>
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Car className="h-5 w-5 text-red-600" />
              CRM210C — บันทึก/แก้ไข ใบขอซื้อรถยนต์
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ระบบขายรถยนต์ — บันทึกใบขอซื้อรถยนต์ การจองสต็อกคัสซี และเงื่อนไขไฟแนนซ์
            </p>
          </div>
        </div>

        {/* Company & Branch Standard Display (Rule 5) */}
        <div className="flex items-center gap-2 text-xs">
          <Badge variant="outline" className="bg-slate-100 text-slate-700 border-slate-300 font-medium">
            <Building2 className="h-3 w-3 mr-1 text-slate-500" />
            99 — บริษัท ระยองอีซูซุเซลส์ จำกัด
          </Badge>
          <Badge variant="outline" className="bg-slate-100 text-slate-700 border-slate-300 font-medium">
            สาขา 00 — สำนักงานใหญ่
          </Badge>
        </div>
      </div>

      {/* ── 2-Row Balanced Filter Bar (Rule 20) ── */}
      <div className="bg-white dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 px-4 py-2 space-y-2 shrink-0 text-xs">
        {/* Row 1: Company, Branch, Status Tabs, Approval Filter, Search */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-600 font-medium">บริษัท:</span>
            <select
              value={companyFilter}
              onChange={(e) => {
                setCompanyFilter(e.target.value)
                setPage(1)
              }}
              className="h-7 px-2 border rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-300 text-xs"
            >
              <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
              <option value="77">77 — บริษัท ชลบุรีอีซูซุเซลส์ จำกัด</option>
              <option value="88">88 — บริษัท จันทบุรีอีซูซุเซลส์ จำกัด</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-600 font-medium">สาขา:</span>
            <select
              value={branchFilter}
              onChange={(e) => {
                setBranchFilter(e.target.value)
                setPage(1)
              }}
              className="h-7 px-2 border rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-300 text-xs"
            >
              <option value="00">00 — สำนักงานใหญ่</option>
              <option value="01">01 — สาขาบ้านฉาง</option>
              <option value="02">02 — สาขาแกลง</option>
              <option value="ALL">-- ทุกสาขา --</option>
            </select>
          </div>

          <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded p-0.5 border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => {
                setStatusFilter("ALL")
                setPage(1)
              }}
              className={cn(
                "px-2.5 py-1 rounded text-xs font-medium transition-colors",
                statusFilter === "ALL" ? "bg-white dark:bg-slate-900 shadow-xs text-slate-900 font-bold" : "text-slate-600"
              )}
            >
              ทั้งหมด
            </button>
            <button
              onClick={() => {
                setStatusFilter("A")
                setPage(1)
              }}
              className={cn(
                "px-2.5 py-1 rounded text-xs font-medium transition-colors",
                statusFilter === "A" ? "bg-white dark:bg-slate-900 shadow-xs text-emerald-700 font-bold" : "text-slate-600"
              )}
            >
              ปกติ
            </button>
            <button
              onClick={() => {
                setStatusFilter("C")
                setPage(1)
              }}
              className={cn(
                "px-2.5 py-1 rounded text-xs font-medium transition-colors",
                statusFilter === "C" ? "bg-white dark:bg-slate-900 shadow-xs text-red-700 font-bold" : "text-slate-600"
              )}
            >
              ยกเลิก
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-600 font-medium">การอนุมัติ:</span>
            <select
              value={approvalFilter}
              onChange={(e) => {
                setApprovalFilter(e.target.value)
                setSelectedRowIndex(0)
              }}
              className="h-7 px-2 border rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-300 text-xs font-medium"
            >
              <option value="ALL">ทั้งหมด (All)</option>
              <option value="EDITABLE">ค้างอนุมัติ / แก้ไขได้ (Editable)</option>
              <option value="APPROVED">อนุมัติแล้ว (Approved)</option>
            </select>
          </div>

          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              className="h-7 pl-8 text-xs bg-white dark:bg-slate-900 border-slate-300"
            />
          </div>
        </div>

        {/* Row 2: Date range, Salesman filter */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-600 font-medium">วันที่จอง:</span>
            <div className="w-32">
              <AS400DatePicker
                value={dateFrom}
                onChange={(v) => {
                  setDateFrom(v)
                  setPage(1)
                }}
              />
            </div>
            <span className="text-slate-400">-</span>
            <div className="w-32">
              <AS400DatePicker
                value={dateTo}
                onChange={(v) => {
                  setDateTo(v)
                  setPage(1)
                }}
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-600 font-medium">พนักงานขาย:</span>
            <select
              value={salesmanFilter}
              onChange={(e) => {
                setSalesmanFilter(e.target.value)
                setPage(1)
              }}
              className="h-7 px-2 border rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-300 text-xs max-w-[180px]"
            >
              <option value="">-- ทั้งหมด --</option>
              {salesmenList.map((s) => (
                <option key={s.code} value={String(s.code)}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </div>

          {(searchQuery || dateFrom || dateTo || salesmanFilter || approvalFilter !== "ALL") && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearchQuery("")
                setDateFrom("")
                setDateTo("")
                setSalesmanFilter("")
                setApprovalFilter("ALL")
                setPage(1)
              }}
              className="h-7 px-2 text-xs text-slate-500 hover:text-slate-800"
            >
              ล้างตัวกรอง
            </Button>
          )}
        </div>
      </div>

      {/* ── Table Viewport Bounded (Rule 12) ── */}
      <div className="flex-1 min-h-0 overflow-y-auto bg-white dark:bg-slate-900">
        <Table className="text-xs">
          <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10 shadow-xs border-b border-slate-200 dark:border-slate-700">
            <TableRow className="h-8">
              <TableHead className="w-10 text-center font-bold text-slate-700">#</TableHead>
              <TableHead className="w-20 text-center font-bold text-slate-700">สถานะ</TableHead>
              <TableHead className="w-24 font-bold text-slate-700">เลขที่ใบขอซื้อ</TableHead>
              <TableHead className="w-20 text-center font-bold text-slate-700">วันที่จอง</TableHead>
              <TableHead className="w-48 font-bold text-slate-700">ลูกค้า / ผู้สั่งจอง</TableHead>
              <TableHead className="w-40 font-bold text-slate-700">รุ่นรถยนต์</TableHead>
              <TableHead className="w-24 font-bold text-slate-700">สี</TableHead>
              <TableHead className="w-36 font-bold text-slate-700">เลขคัสซี (Chassis)</TableHead>
              <TableHead className="w-16 text-center font-bold text-slate-700">ประเภท</TableHead>
              <TableHead className="w-28 text-right font-bold text-slate-700">ราคาสุทธิ</TableHead>
              <TableHead className="w-24 text-right font-bold text-slate-700">เงินดาวน์</TableHead>
              <TableHead className="w-32 font-bold text-slate-700">พนักงานขาย</TableHead>
              <TableHead className="w-20 text-center font-bold text-slate-700">นัดส่งมอบ</TableHead>
              <TableHead className="w-16 text-center font-bold text-slate-700">ของแถม</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={14} className="h-48 text-center text-slate-500">
                  <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-slate-400" />
                  กำลังโหลดข้อมูลใบขอซื้อรถยนต์ (CRM210C)...
                </TableCell>
              </TableRow>
            ) : displayedOrders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={14} className="h-48 text-center text-slate-400">
                  <FileText className="h-8 w-8 mx-auto mb-2 opacity-40" />
                  ไม่พบข้อมูลใบขอซื้อรถยนต์ตามเงื่อนไขที่เลือก
                </TableCell>
              </TableRow>
            ) : (
              displayedOrders.map((o, idx) => {
                const isSelected = selectedRowIndex === idx
                return (
                  <TableRow
                    key={o.order_no}
                    onClick={() => setSelectedRowIndex(idx)}
                    onDoubleClick={() => handleOpenEditWizard(o.order_no, o)}
                    className={cn(
                      "h-8 cursor-pointer transition-colors border-b border-slate-100 dark:border-slate-800",
                      isSelected
                        ? "bg-amber-100/90 dark:bg-amber-950/50 text-slate-950 dark:text-amber-100 font-semibold border-l-4 border-l-red-600 shadow-xs"
                        : idx % 2 === 0
                        ? "bg-white dark:bg-slate-900"
                        : "bg-slate-50/60 dark:bg-slate-800/30",
                      "hover:bg-amber-50/60 dark:hover:bg-amber-900/30"
                    )}
                    title="ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล"
                  >
                    <TableCell className="text-center font-mono text-[11px] text-slate-700 dark:text-slate-300">
                      {isSelected ? <span className="text-red-600 font-bold">▶</span> : (page - 1) * PAGE_SIZE + idx + 1}
                    </TableCell>
                    <TableCell className="text-center">
                      {o.status === "C" ? (
                        <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                          ยกเลิก
                        </span>
                      ) : (
                        <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                          ปกติ
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono font-bold text-red-700 dark:text-red-400">
                      {formatDocNo(o.order_no)}
                    </TableCell>
                    <TableCell className="text-center font-mono text-slate-600">
                      {o.order_date_formatted || "-"}
                    </TableCell>
                    <TableCell className="truncate max-w-[200px]" title={o.customer_name}>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{o.customer_name}</span>
                      <span className="text-[10px] text-slate-400 ml-1">({o.customer_code})</span>
                    </TableCell>
                    <TableCell className="truncate max-w-[180px]" title={o.model_name || o.model_code}>
                      <span className="font-medium">{o.model_name || o.model_code}</span>
                    </TableCell>
                    <TableCell className="truncate text-slate-600" title={o.color_name || o.color_code}>
                      {o.color_name || o.color_code || "-"}
                    </TableCell>
                    <TableCell className="font-mono text-slate-700 dark:text-slate-300 truncate max-w-[150px]">
                      {o.chassis_no || "-"}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className="text-[10px] px-1 py-0">
                        {o.sale_type === "F" ? "เช่าซื้อ" : "เงินสด"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {formatCurrency(o.net_amount)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-slate-700 dark:text-slate-300">
                      {formatCurrency(o.down_payment)}
                    </TableCell>
                    <TableCell className="truncate max-w-[140px]" title={o.salesman_name}>
                      {o.salesman_name || "-"}
                    </TableCell>
                    <TableCell className="text-center font-mono text-slate-600">
                      {o.delivery_date_formatted || "-"}
                    </TableCell>
                    <TableCell className="text-center">
                      {o.accessories_count > 0 ? (
                        <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-200 text-[10px] px-1.5 py-0">
                          {o.accessories_count} รายการ
                        </Badge>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* ── Pinned Footer Action Bar (APM110 Standard) ── */}
      <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between shadow-md shrink-0 text-xs">
        {/* Left: Instruction + Summary Stats */}
        <div className="flex items-center gap-3 text-slate-600 dark:text-slate-400">
          <span className="text-slate-500 font-medium">
            (ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล)
          </span>
          <span className="text-slate-300">|</span>
          <span className="font-mono">
            จำนวน: <strong className="text-slate-900 dark:text-slate-100">{totalCount}</strong> รายการ
          </span>
          <span className="font-mono">
            ยอดรวม:{" "}
            <strong className="text-emerald-700 dark:text-emerald-400 font-bold">
              {formatCurrency(totalNetAmount)}
            </strong>{" "}
            บาท
          </span>
        </div>

        {/* Middle: 10-Row Pagination */}
        <div className="flex items-center gap-1.5 font-mono">
          <span className="text-[11px] text-slate-500 mr-1">แสดงหน้าละ 10 แถว</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="h-7 w-7 p-0 text-slate-600"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs px-2">
            หน้า {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="h-7 w-7 p-0 text-slate-600"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {/* Right: APM110 Standard Action Buttons */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const idx = selectedRowIndex !== null && displayedOrders[selectedRowIndex] ? selectedRowIndex : 0
              if (displayedOrders[idx]) {
                handleOpenPrintPreview(displayedOrders[idx].order_no)
              }
            }}
            disabled={displayedOrders.length === 0}
            className="h-7 px-3 text-xs text-blue-700 border-blue-300 hover:bg-blue-50 font-semibold"
          >
            <Printer className="h-3.5 w-3.5 mr-1 text-blue-600" />
            รายละเอียด/สั่งพิมพ์
          </Button>

          <Button
            size="sm"
            onClick={handleOpenCreateWizard}
            className="h-7 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs"
          >
            + เพิ่มใบขอซื้อรถยนต์ (F1)
          </Button>

          <Button
            size="sm"
            onClick={() => router.push("/car-sales")}
            className="h-7 px-3 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold"
          >
            ← ออก (F3)
          </Button>
        </div>
      </div>

      {/* ── 4-Step Booking Transaction Wizard Dialog (Rule 9, Rule 26, Rule 27) ── */}
      <Dialog open={isWizardOpen} onOpenChange={setIsWizardOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border-slate-300 shadow-2xl [&>button]:hidden">
          {/* Wizard Header */}
          <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between border-b border-slate-800 shrink-0">
            <div>
              <div className="flex items-center gap-2">
                <Badge className="bg-red-700 text-white text-[11px] font-mono">CRM210S</Badge>
                <h2 className="text-sm font-bold tracking-wide">
                  {wizardMode === "create"
                    ? "บันทึกใบขอซื้อรถยนต์ใหม่"
                    : `แก้ไขใบขอซื้อรถยนต์ เลขที่ ${formatDocNo(formData.order_no)}`}
                </h2>
                {isReadOnlyOrder && (
                  <Badge className="bg-red-600 text-white border border-red-400 text-[11px] font-bold px-2 py-0.5">
                    {editingOrderState.status === "C"
                      ? "ยกเลิกแล้ว / แก้ไขไม่ได้ (No Active)"
                      : "อนุมัติแล้ว / แก้ไขไม่ได้ (No Active)"}
                  </Badge>
                )}
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                กำหนดข้อมูลลูกค้า เลือกรุ่นรถ แชสซีสต็อก เงื่อนไขไฟแนนซ์ และรายการของแถม
              </p>
            </div>
            <div className="text-right">
              <span className="text-[11px] text-slate-400">เลขที่ใบขอซื้อ:</span>
              <div className="text-base font-bold font-mono text-red-400">
                {formData.order_no > 0 ? formatDocNo(formData.order_no) : "รอรันอัตโนมัติ"}
              </div>
            </div>
          </div>

          {/* Wizard Step Indicator Pills */}
          <div className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-5 py-2 flex items-center justify-between shrink-0 text-xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setWizardStep(1)}
                className={cn(
                  "px-3 py-1 rounded-full font-medium transition-all flex items-center gap-1.5",
                  wizardStep === 1
                    ? "bg-red-700 text-white shadow-xs font-bold"
                    : "bg-white dark:bg-slate-900 text-slate-600 hover:bg-slate-200"
                )}
              >
                <span>1</span> ข้อมูลลูกค้าและผู้ขาย
              </button>
              <span className="text-slate-300">›</span>
              <button
                type="button"
                onClick={() => setWizardStep(2)}
                className={cn(
                  "px-3 py-1 rounded-full font-medium transition-all flex items-center gap-1.5",
                  wizardStep === 2
                    ? "bg-red-700 text-white shadow-xs font-bold"
                    : "bg-white dark:bg-slate-900 text-slate-600 hover:bg-slate-200"
                )}
              >
                <span>2</span> รถยนต์และเงื่อนไขการเงิน
              </button>
              <span className="text-slate-300">›</span>
              <button
                type="button"
                onClick={() => setWizardStep(3)}
                className={cn(
                  "px-3 py-1 rounded-full font-medium transition-all flex items-center gap-1.5",
                  wizardStep === 3
                    ? "bg-red-700 text-white shadow-xs font-bold"
                    : "bg-white dark:bg-slate-900 text-slate-600 hover:bg-slate-200"
                )}
              >
                <span>3</span> ของแถมและอุปกรณ์
              </button>
              <span className="text-slate-300">›</span>
              <button
                type="button"
                onClick={() => setWizardStep(4)}
                className={cn(
                  "px-3 py-1 rounded-full font-medium transition-all flex items-center gap-1.5",
                  wizardStep === 4
                    ? "bg-red-700 text-white shadow-xs font-bold"
                    : "bg-white dark:bg-slate-900 text-slate-600 hover:bg-slate-200"
                )}
              >
                <span>4</span> สรุปและยืนยัน
              </button>
            </div>
            <span className="text-slate-500 font-mono text-[11px]">ขั้นตอน {wizardStep} จาก 4</span>
          </div>

          {/* Wizard Body (Internal Scroll) */}
          <div className="flex-1 overflow-y-auto p-5 text-xs space-y-4">
            {/* ── STEP 1: ข้อมูลลูกค้าและผู้ขาย (SCRN02) ── */}
            {wizardStep === 1 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg border border-slate-200">
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      เลขที่ใบขอซื้อ
                    </label>
                    <Input
                      disabled
                      value={formData.order_no > 0 ? formatDocNo(formData.order_no) : "รอรันอัตโนมัติ"}
                      className="bg-slate-100 text-red-700 dark:text-red-400 font-bold font-mono border-slate-300 h-8 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      วันที่จองรถยนต์
                    </label>
                    <AS400DatePicker
                      value={formData.order_date}
                      onChange={(v) => !isReadOnlyOrder && setFormData((prev) => ({ ...prev, order_date: v }))}
                      disabled={isReadOnlyOrder}
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      บริษัท (Company)
                    </label>
                    <Input
                      disabled
                      value="99 — บ.ระยองอีซูซุเซลส์ จก."
                      className="bg-slate-100 text-slate-900 font-semibold border-slate-300 h-8 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      สาขา (Branch)
                    </label>
                    <Input
                      disabled
                      value="00 — สำนักงานใหญ่"
                      className="bg-slate-100 text-slate-900 font-semibold border-slate-300 h-8 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                </div>

                <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-white dark:bg-slate-900 shadow-xs">
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 border-b pb-2">
                    <User className="h-4 w-4 text-red-600" />
                    ข้อมูลผู้สั่งจอง / ลูกค้า (Customer Profile)
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        ประเภทลูกค้า
                      </label>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFormData((prev) => ({ ...prev, customer_type: "1" }))}
                          className={cn(
                            "flex-1 h-8 rounded border text-xs font-semibold transition-colors",
                            formData.customer_type === "1"
                              ? "bg-red-700 text-white border-red-700 shadow-xs"
                              : "bg-slate-50 text-slate-700 border-slate-300"
                          )}
                        >
                          1 — บุคคลทั่วไป
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormData((prev) => ({ ...prev, customer_type: "2" }))}
                          className={cn(
                            "flex-1 h-8 rounded border text-xs font-semibold transition-colors",
                            formData.customer_type === "2"
                              ? "bg-red-700 text-white border-red-700 shadow-xs"
                              : "bg-slate-50 text-slate-700 border-slate-300"
                          )}
                        >
                          2 — นิติบุคคล
                        </button>
                      </div>
                    </div>

                    <div className="md:col-span-2">
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        รหัสลูกค้า (Customer Code 7 หลัก)
                      </label>
                      <div className="flex gap-2">
                        <Input
                          maxLength={7}
                          value={formData.customer_code}
                          onChange={(e) => setFormData((prev) => ({ ...prev, customer_code: e.target.value }))}
                          onBlur={(e) => handleCustomerCodeBlur(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && handleCustomerCodeBlur(formData.customer_code)}
                          className="h-8 font-mono font-bold text-red-700 dark:text-red-400 w-36"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            searchCustomerModal("")
                            setIsCustomerModalOpen(true)
                          }}
                          className="h-8 text-xs px-2.5 text-blue-700 border-blue-300 hover:bg-blue-50"
                        >
                          <Search className="h-3.5 w-3.5 mr-1" />
                          ค้นหาลูกค้า (F4)
                        </Button>
                        <Input
                          maxLength={30}
                          value={formData.customer_name}
                          onChange={(e) => setFormData((prev) => ({ ...prev, customer_name: e.target.value }))}
                          className="h-8 flex-1 font-semibold"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        ที่อยู่ผู้สั่งจอง บรรทัด 1
                      </label>
                      <Input
                        maxLength={35}
                        value={formData.customer_address1}
                        onChange={(e) => setFormData((prev) => ({ ...prev, customer_address1: e.target.value }))}
                        className="h-8"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        ที่อยู่ผู้สั่งจอง บรรทัด 2
                      </label>
                      <Input
                        maxLength={35}
                        value={formData.customer_address2}
                        onChange={(e) => setFormData((prev) => ({ ...prev, customer_address2: e.target.value }))}
                        className="h-8"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        เบอร์โทรศัพท์ติดต่อ
                      </label>
                      <Input
                        maxLength={15}
                        value={formData.customer_phone}
                        onChange={(e) => setFormData((prev) => ({ ...prev, customer_phone: e.target.value }))}
                        className="h-8 font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        เลขประจำตัวประชาชน / ผู้เสียภาษี
                      </label>
                      <Input
                        maxLength={13}
                        value={formData.customer_tax_id}
                        onChange={(e) => setFormData((prev) => ({ ...prev, customer_tax_id: e.target.value }))}
                        className="h-8 font-mono"
                      />
                    </div>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-white dark:bg-slate-900 shadow-xs">
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 border-b pb-2">
                    <User className="h-4 w-4 text-slate-600" />
                    ข้อมูลที่ปรึกษาการขายและผู้แนะนำ (Sales Consultant)
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        ที่ปรึกษาการขาย (Salesman)
                      </label>
                      <select
                        value={formData.salesman_code ? String(formData.salesman_code) : ""}
                        onChange={(e) => {
                          const code = Number(e.target.value)
                          const found = salesmenList.find((s) => s.code === code)
                          setFormData((prev) => ({
                            ...prev,
                            salesman_code: code,
                            salesman_name: found ? found.name : "",
                          }))
                        }}
                        className="h-8 px-2 border rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-300 text-xs w-full"
                      >
                        <option value="">-- เลือกที่ปรึกษาการขาย --</option>
                        {salesmenList.map((s) => (
                          <option key={s.code} value={String(s.code)}>
                            {s.name} ({s.code}) - {s.department || "ขาย"}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        ผู้แนะนำ / นายหน้า (Broker)
                      </label>
                      <Input
                        maxLength={30}
                        value={formData.broker_code}
                        onChange={(e) => setFormData((prev) => ({ ...prev, broker_code: e.target.value }))}
                        className="h-8"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 2: รถยนต์และเงื่อนไขการเงิน (SCRN04) ── */}
            {wizardStep === 2 && (
              <div className="space-y-4">
                {/* Vehicle Selection Box */}
                <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-white dark:bg-slate-900 shadow-xs">
                  <div className="flex items-center justify-between border-b pb-2">
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Car className="h-4 w-4 text-red-600" />
                      เลือกรถยนต์และเลขคัสซี (Vehicle & Chassis Driver Key)
                    </h3>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        fetchChassisListModal("")
                        setIsChassisModalOpen(true)
                      }}
                      className="h-7 text-xs bg-red-700 hover:bg-red-800 text-white"
                    >
                      <Search className="h-3 w-3 mr-1" />
                      ค้นหาแชสซีสต็อก (F4)
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        เลขคัสซี (Chassis / Frame No)
                      </label>
                      <div className="relative">
                        <Input
                          maxLength={20}
                          value={formData.chassis_no}
                          onChange={(e) => setFormData((prev) => ({ ...prev, chassis_no: e.target.value }))}
                          onBlur={(e) => handleChassisBlurOrEnter(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && handleChassisBlurOrEnter(formData.chassis_no)}
                          className="h-8 font-mono font-bold text-red-700 dark:text-red-400"
                        />
                        {isLookingUpChassis && (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin text-slate-400 absolute right-2 top-2" />
                        )}
                      </div>
                      {chassisWarning && (
                        <p className="text-[11px] text-amber-600 font-medium mt-1">{chassisWarning}</p>
                      )}
                    </div>

                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        เลขเครื่องยนต์ (Engine No)
                      </label>
                      <Input
                        disabled
                        value={formData.engine_no}
                        className="h-8 font-mono bg-slate-100 text-red-700 font-bold"
                      />
                    </div>

                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        คลังสินค้าที่จัดเก็บ
                      </label>
                      <Input
                        disabled
                        value={formData.warehouse || "GD1"}
                        className="h-8 font-mono bg-slate-100 text-slate-700"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        รหัสรุ่นรถยนต์ (Model Code)
                      </label>
                      <Input
                        disabled
                        value={formData.model_code}
                        className="h-8 font-mono bg-slate-100 text-red-700 font-bold"
                      />
                    </div>

                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        ชื่อรุ่นรถยนต์ (Model Name)
                      </label>
                      <Input
                        disabled
                        value={formData.model_name}
                        className="h-8 font-semibold bg-slate-100 text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        สีรถยนต์ (Color)
                      </label>
                      <Input
                        disabled
                        value={formData.color_name ? `${formData.color_name} (${formData.color_code})` : formData.color_code}
                        className="h-8 bg-slate-100 text-slate-800"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        สภาพรถยนต์
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setFormData((prev) => ({ ...prev, product_type: "N" }))}
                          className={cn(
                            "flex-1 h-8 rounded border text-xs font-semibold",
                            formData.product_type === "N" ? "bg-red-700 text-white border-red-700" : "bg-slate-50 border-slate-300 text-slate-700"
                          )}
                        >
                          N — รถใหม่ป้ายแดง
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormData((prev) => ({ ...prev, product_type: "O" }))}
                          className={cn(
                            "flex-1 h-8 rounded border text-xs font-semibold",
                            formData.product_type === "O" ? "bg-red-700 text-white border-red-700" : "bg-slate-50 border-slate-300 text-slate-700"
                          )}
                        >
                          O — รถใช้แล้ว / มือสอง
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        กำหนดส่งมอบรถยนต์โดยประมาณ
                      </label>
                      <AS400DatePicker
                        value={formData.delivery_date}
                        onChange={(v) => setFormData((prev) => ({ ...prev, delivery_date: v }))}
                      />
                    </div>
                  </div>
                </div>

                {/* Financial Terms Box */}
                <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-white dark:bg-slate-900 shadow-xs">
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 border-b pb-2">
                    <DollarSign className="h-4 w-4 text-emerald-600" />
                    เงื่อนไขทางการเงินและการชำระเงิน (Financial & Terms)
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        ราคารถยนต์มาตรฐาน (บาท)
                      </label>
                      <Input
                        type="number"
                        value={formData.car_price || 0}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => handlePriceOrDiscountChange(parseFloat(e.target.value) || 0, formData.discount_amount)}
                        className="h-8 font-mono text-right font-bold"
                      />
                    </div>

                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        ส่วนลดเงินสด (บาท)
                      </label>
                      <Input
                        type="number"
                        value={formData.discount_amount || 0}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => handlePriceOrDiscountChange(formData.car_price, parseFloat(e.target.value) || 0)}
                        className="h-8 font-mono text-right text-emerald-700 font-semibold"
                      />
                    </div>

                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        ส่วนลด (%)
                      </label>
                      <Input
                        disabled
                        value={`${formData.discount_pct}%`}
                        className="h-8 font-mono text-right bg-slate-100 text-slate-700"
                      />
                    </div>

                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        ราคาสุทธิรวม VAT (บาท)
                      </label>
                      <Input
                        disabled
                        value={formatCurrency(formData.net_price)}
                        className="h-8 font-mono text-right bg-slate-100 text-red-700 font-bold"
                      />
                    </div>
                  </div>

                  {/* Sale Type Selector */}
                  <div className="pt-2">
                    <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                      ประเภทการซื้อขาย (Sale Type)
                    </label>
                    <div className="flex gap-3">
                      <label className="flex items-center gap-2 p-2 border rounded cursor-pointer hover:bg-slate-50 flex-1">
                        <input
                          type="radio"
                          name="sale_type"
                          value="S"
                          checked={formData.sale_type === "S"}
                          onChange={() => setFormData((prev) => ({ ...prev, sale_type: "S" }))}
                          className="h-4 w-4 text-red-600"
                        />
                        <div>
                          <div className="font-bold text-slate-900">S — เงินสด (Cash)</div>
                          <div className="text-[11px] text-slate-500">ชำระยอดเต็มในวันรับรถยนต์</div>
                        </div>
                      </label>

                      <label className="flex items-center gap-2 p-2 border rounded cursor-pointer hover:bg-slate-50 flex-1">
                        <input
                          type="radio"
                          name="sale_type"
                          value="F"
                          checked={formData.sale_type === "F"}
                          onChange={() => setFormData((prev) => ({ ...prev, sale_type: "F" }))}
                          className="h-4 w-4 text-red-600"
                        />
                        <div>
                          <div className="font-bold text-slate-900">F — เช่าซื้อ / ไฟแนนซ์ (Hire Purchase)</div>
                          <div className="text-[11px] text-slate-500">ผ่านสถาบันการเงินหรือลีสซิ่ง</div>
                        </div>
                      </label>
                    </div>
                  </div>

                  {/* Finance Sub-Form (Only if sale_type == 'F') */}
                  {formData.sale_type === "F" && (
                    <div className="bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 p-3.5 rounded-lg space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="md:col-span-2">
                          <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                            สถาบันการเงิน / ไฟแนนซ์
                          </label>
                          <select
                            value={formData.finance_code}
                            onChange={(e) => {
                              const found = financeList.find((f) => f.code === e.target.value)
                              setFormData((prev) => ({
                                ...prev,
                                finance_code: e.target.value,
                                finance_name: found ? found.name : "",
                              }))
                            }}
                            className="h-8 px-2 border rounded bg-white text-slate-900 border-slate-300 text-xs w-full font-semibold"
                          >
                            <option value="">-- เลือกสถาบันการเงิน / ลิสซิ่ง --</option>
                            {financeList.map((f) => (
                              <option key={f.code} value={f.code}>
                                {f.name} ({f.code})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                            เงินดาวน์ (บาท)
                          </label>
                          <Input
                            type="number"
                            value={formData.down_payment || 0}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => handleDownPaymentChange(parseFloat(e.target.value) || 0)}
                            className="h-8 font-mono text-right font-bold text-blue-700"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                        <div>
                          <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                            ยอดจัดเช่าซื้อ (บาท)
                          </label>
                          <Input
                            disabled
                            value={formatCurrency(formData.finance_amount)}
                            className="h-8 font-mono text-right bg-white text-red-700 font-bold"
                          />
                        </div>

                        <div>
                          <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                            จำนวนงวดผ่อน
                          </label>
                          <select
                            value={formData.terms_months}
                            onChange={(e) => handleTermsOrRateChange(parseInt(e.target.value) || 60, formData.interest_rate)}
                            className="h-8 px-2 border rounded bg-white text-slate-900 border-slate-300 text-xs w-full"
                          >
                            <option value={48}>48 งวด (4 ปี)</option>
                            <option value={60}>60 งวด (5 ปี)</option>
                            <option value={72}>72 งวด (6 ปี)</option>
                            <option value={84}>84 งวด (7 ปี)</option>
                          </select>
                        </div>

                        <div>
                          <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                            อัตราดอกเบี้ย (% ต่อปี)
                          </label>
                          <Input
                            type="number"
                            step="0.05"
                            value={formData.interest_rate || 0}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => handleTermsOrRateChange(formData.terms_months, parseFloat(e.target.value) || 0)}
                            className="h-8 font-mono text-right"
                          />
                        </div>

                        <div>
                          <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                            ค่างวดต่อเดือน (บาท)
                          </label>
                          <Input
                            disabled
                            value={formatCurrency(formData.monthly_payment)}
                            className="h-8 font-mono text-right bg-white text-blue-900 font-bold"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Expenses & Booking Deposit */}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-1 border-t">
                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        มัดจำป้ายแดง (บาท)
                      </label>
                      <Input
                        type="number"
                        value={formData.red_plate_deposit || 0}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0
                          setFormData((prev) => ({
                            ...prev,
                            red_plate_deposit: val,
                            other_expenses: val + prev.reg_fee + prev.insurance_fee,
                          }))
                        }}
                        className="h-8 font-mono text-right"
                      />
                    </div>

                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        ค่าจดทะเบียน (บาท)
                      </label>
                      <Input
                        type="number"
                        value={formData.reg_fee || 0}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0
                          setFormData((prev) => ({
                            ...prev,
                            reg_fee: val,
                            other_expenses: prev.red_plate_deposit + val + prev.insurance_fee,
                          }))
                        }}
                        className="h-8 font-mono text-right"
                      />
                    </div>

                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        เงินมัดจำการจอง (บาท)
                      </label>
                      <Input
                        type="number"
                        value={formData.booking_deposit || 0}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setFormData((prev) => ({ ...prev, booking_deposit: parseFloat(e.target.value) || 0 }))}
                        className="h-8 font-mono text-right text-emerald-700 font-bold"
                      />
                    </div>

                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        ยอดชำระวันรับรถสุทธิ
                      </label>
                      <Input
                        disabled
                        value={formatCurrency(
                          formData.sale_type === "F"
                            ? formData.down_payment + formData.other_expenses - formData.booking_deposit
                            : formData.net_price + formData.other_expenses - formData.booking_deposit
                        )}
                        className="h-8 font-mono text-right bg-amber-50 text-amber-900 font-bold"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 3: ของแถมและอุปกรณ์ (SCRN05) ── */}
            {wizardStep === 3 && (
              <div className="space-y-4">
                {!isReadOnlyOrder && (
                  <>
                    {/* Quick Chips for Common Free Gifts */}
                    <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-lg border border-slate-200">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block mb-2">
                        ⚡ เลือกของแถมยอดนิยม (คลิกเดียวเพิ่มลงตาราง):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { name: "ฟิล์มกรองแสงเซรามิก รอบคัน", price: 4500 },
                          { name: "ประกันภัยชั้น 1 วิริยะ", price: 21000 },
                          { name: "พรมปูพื้นเข้ารูป กระดุม", price: 1500 },
                          { name: "กรอบป้ายทะเบียนสแตนเลส ISUZU", price: 650 },
                          { name: "ล็อคเทคตัดสตาร์ท กล่องส้ม", price: 3200 },
                          { name: "กล้องบันทึกหน้ารถยนต์ FHD", price: 2000 },
                          { name: "พ่นกันสนิม & เคลือบสี 5 ปี", price: 4000 },
                          { name: "บัตรกำนัลน้ำมัน 2,000 บาท", price: 2000 },
                        ].map((g) => (
                          <button
                            key={g.name}
                            type="button"
                            onClick={() => handleAddQuickChipAccessory(g.name, g.price, true)}
                            className="px-2.5 py-1 bg-white hover:bg-red-50 text-slate-700 hover:text-red-700 border border-slate-300 rounded text-xs transition-colors flex items-center gap-1 shadow-2xs"
                          >
                            <Sparkles className="h-3 w-3 text-amber-500" />
                            {g.name}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Manual Add Line */}
                    <div className="border border-slate-200 rounded-lg p-3 bg-white dark:bg-slate-900 flex flex-wrap items-end gap-2">
                      <div className="flex-1 min-w-[220px]">
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ชื่อรายการอุปกรณ์ / ของแถม
                        </label>
                        <Input
                          maxLength={40}
                          value={newAccName}
                          onChange={(e) => setNewAccName(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && handleAddAccessory()}
                          className="h-8"
                        />
                      </div>

                      <div className="w-20">
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          จำนวน
                        </label>
                        <Input
                          type="number"
                          value={newAccQty}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => setNewAccQty(parseInt(e.target.value) || 1)}
                          className="h-8 text-center font-mono"
                        />
                      </div>

                      <div className="w-28">
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ราคา / มูลค่า
                        </label>
                        <Input
                          type="number"
                          value={newAccPrice}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => setNewAccPrice(parseFloat(e.target.value) || 0)}
                          className="h-8 font-mono text-right"
                        />
                      </div>

                      <div className="flex items-center gap-2 pb-1.5">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newAccIsFree}
                            onChange={(e) => setNewAccIsFree(e.target.checked)}
                            className="h-4 w-4 text-emerald-600 rounded"
                          />
                          <span className="font-medium text-emerald-700">แถมฟรี</span>
                        </label>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        onClick={handleAddAccessory}
                        className="h-8 px-3 bg-slate-800 hover:bg-slate-900 text-white"
                      >
                        <Plus className="h-3.5 w-3.5 mr-1" />
                        เพิ่มรายการ
                      </Button>
                    </div>
                  </>
                )}

                {/* Accessories Table */}
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <Table className="text-xs">
                    <TableHeader className="bg-slate-100 dark:bg-slate-800">
                      <TableRow className="h-7">
                        <TableHead className="w-10 text-center font-bold">#</TableHead>
                        <TableHead className="font-bold">รายการอุปกรณ์ / ของแถม</TableHead>
                        <TableHead className="w-16 text-center font-bold">จำนวน</TableHead>
                        <TableHead className="w-24 text-right font-bold">ราคาต่อหน่วย</TableHead>
                        <TableHead className="w-24 text-right font-bold">รวมเงิน</TableHead>
                        <TableHead className="w-20 text-center font-bold">ประเภท</TableHead>
                        {!isReadOnlyOrder && (
                          <TableHead className="w-12 text-center font-bold"></TableHead>
                        )}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {formData.accessories.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={isReadOnlyOrder ? 6 : 7} className="h-24 text-center text-slate-400">
                            ยังไม่มีรายการของแถม
                          </TableCell>
                        </TableRow>
                      ) : (
                        formData.accessories.map((item, idx) => (
                          <TableRow
                            key={idx}
                            className={cn(
                              "h-8",
                              isReadOnlyOrder && "text-red-700 font-bold bg-red-50/20"
                            )}
                          >
                            <TableCell
                              className={cn(
                                "text-center font-mono",
                                isReadOnlyOrder ? "text-red-700 font-bold" : "text-slate-500"
                              )}
                            >
                              {idx + 1}
                            </TableCell>
                            <TableCell className={cn("font-medium", isReadOnlyOrder && "text-red-700 font-bold")}>
                              {item.item_name}
                            </TableCell>
                            <TableCell className={cn("text-center font-mono", isReadOnlyOrder && "text-red-700 font-bold")}>
                              {item.quantity}
                            </TableCell>
                            <TableCell className={cn("text-right font-mono", isReadOnlyOrder && "text-red-700 font-bold")}>
                              {item.is_free ? "0.00" : formatCurrency(item.unit_price)}
                            </TableCell>
                            <TableCell className={cn("text-right font-mono font-semibold", isReadOnlyOrder && "text-red-700 font-bold")}>
                              {item.is_free ? "0.00" : formatCurrency(item.total_amount)}
                            </TableCell>
                            <TableCell className="text-center">
                              {item.is_free ? (
                                <Badge
                                  className={cn(
                                    "text-[10px] px-1.5 py-0",
                                    isReadOnlyOrder
                                      ? "bg-red-100 text-red-700 font-bold"
                                      : "bg-emerald-100 text-emerald-800"
                                  )}
                                >
                                  แถมฟรี
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "text-[10px] px-1.5 py-0",
                                    isReadOnlyOrder ? "text-red-700 border-red-300 font-bold" : "text-slate-600"
                                  )}
                                >
                                  ชำระเพิ่ม
                                </Badge>
                              )}
                            </TableCell>
                            {!isReadOnlyOrder && (
                              <TableCell className="text-center">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleRemoveAccessory(idx)}
                                  className="h-6 w-6 p-0 text-red-500 hover:text-red-700"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </TableCell>
                            )}
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            {/* ── STEP 4: สรุปและยืนยัน (SCRN07) ── */}
            {wizardStep === 4 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Card 1: Customer */}
                  <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50 dark:bg-slate-800/50 space-y-1.5">
                    <h4 className="font-bold text-slate-900 border-b pb-1 flex items-center gap-1.5">
                      <User className="h-4 w-4 text-red-600" />
                      1. ผู้สั่งจอง / ลูกค้า
                    </h4>
                    <div>ชื่อ: <strong>{formData.customer_name || "-"}</strong></div>
                    <div>รหัสลูกค้า: <span className="font-mono text-red-700 font-bold">{formData.customer_code}</span> ({formData.customer_type === "1" ? "บุคคลทั่วไป" : "นิติบุคคล"})</div>
                    <div>ที่อยู่: {formData.customer_address1} {formData.customer_address2}</div>
                    <div>โทรศัพท์: {formData.customer_phone || "-"} | เลขภาษี: {formData.customer_tax_id || "-"}</div>
                    <div>ที่ปรึกษาการขาย: <strong>{formData.salesman_name || "-"}</strong></div>
                  </div>

                  {/* Card 2: Vehicle */}
                  <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50 dark:bg-slate-800/50 space-y-1.5">
                    <h4 className="font-bold text-slate-900 border-b pb-1 flex items-center gap-1.5">
                      <Car className="h-4 w-4 text-red-600" />
                      2. รถยนต์ที่สั่งจอง
                    </h4>
                    <div>รุ่น: <strong>{formData.model_name || formData.model_code}</strong></div>
                    <div>สี: <strong>{formData.color_name || formData.color_code}</strong> | สภาพ: {formData.product_type === "N" ? "รถใหม่" : "รถใช้แล้ว"}</div>
                    <div>เลขคัสซี: <strong className="font-mono text-red-700">{formData.chassis_no || "ยังไม่ระบุคัสซี"}</strong></div>
                    <div>เลขเครื่อง: <span className="font-mono">{formData.engine_no || "-"}</span> | คลัง: {formData.warehouse}</div>
                    <div>กำหนดส่งมอบ: <strong>{formData.delivery_date || "ตามตกลง"}</strong></div>
                  </div>

                  {/* Card 3: Financials */}
                  <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50 dark:bg-slate-800/50 space-y-1.5">
                    <h4 className="font-bold text-slate-900 border-b pb-1 flex items-center gap-1.5">
                      <DollarSign className="h-4 w-4 text-emerald-600" />
                      3. สรุปยอดเงินและเงื่อนไข
                    </h4>
                    <div className="flex justify-between">
                      <span>ราคารถยนต์มาตรฐาน:</span>
                      <strong className="font-mono">{formatCurrency(formData.car_price)} บ.</strong>
                    </div>
                    <div className="flex justify-between text-emerald-700">
                      <span>หัก ส่วนลดพิเศษ:</span>
                      <strong className="font-mono">-{formatCurrency(formData.discount_amount)} บ.</strong>
                    </div>
                    <div className="flex justify-between text-base font-bold text-red-700 border-t pt-1">
                      <span>ราคาสุทธิ:</span>
                      <span className="font-mono">{formatCurrency(formData.net_price)} บาท</span>
                    </div>
                    {formData.sale_type === "F" ? (
                      <div className="text-[11px] text-blue-900 dark:text-blue-200 bg-blue-50 dark:bg-blue-950 p-1.5 rounded mt-1">
                        <div>ไฟแนนซ์: <strong>{formData.finance_name || formData.finance_code}</strong></div>
                        <div>ดาวน์: {formatCurrency(formData.down_payment)} บ. | ค่างวด: {formatCurrency(formData.monthly_payment)} บ. x {formData.terms_months} ด. ({formData.interest_rate}%)</div>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-600">ประเภท: ชำระเงินสดเต็มจำนวนในวันรับรถ</div>
                    )}
                  </div>

                  {/* Card 4: Accessories & Summary */}
                  <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50 dark:bg-slate-800/50 space-y-1.5">
                    <h4 className="font-bold text-slate-900 border-b pb-1 flex items-center gap-1.5">
                      <Gift className="h-4 w-4 text-amber-600" />
                      4. รายการของแถม ({formData.accessories.length} รายการ)
                    </h4>
                    <ul className="list-disc pl-4 text-[11px] text-slate-600 space-y-0.5 max-h-24 overflow-y-auto">
                      {formData.accessories.length > 0 ? (
                        formData.accessories.map((a, i) => (
                          <li key={i}>
                            {a.item_name} x {a.quantity} {a.is_free ? "(แถมฟรี)" : `(${formatCurrency(a.total_amount)} บ.)`}
                          </li>
                        ))
                      ) : (
                        <li>ไม่มีของแถม</li>
                      )}
                    </ul>
                    <div className="border-t pt-1 font-semibold text-emerald-700 flex justify-between">
                      <span>เงินมัดจำการจอง:</span>
                      <span className="font-mono font-bold">{formatCurrency(formData.booking_deposit)} บ.</span>
                    </div>
                  </div>
                </div>

                {/* Common Remarks Chips & Input */}
                <div className="border border-slate-200 rounded-lg p-3 bg-white dark:bg-slate-900 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-slate-700 dark:text-slate-300">
                      บันทึกช่วยจำ / เงื่อนไขเพิ่มเติม (Remarks)
                    </label>
                    <div className="flex gap-1">
                      {[
                        "ชำระเงินมัดจำวันจอง",
                        "ไฟแนนซ์ผ่านแล้วนัดรับรถ",
                        "แถมอุปกรณ์ตกแต่งครบชุด",
                        "รับรถฤกษ์เช้า",
                      ].map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => setFormData((prev) => ({ ...prev, notes: prev.notes ? `${prev.notes} / ${chip}` : chip }))}
                          className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded text-[10px]"
                        >
                          + {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Input
                    maxLength={60}
                    value={formData.notes}
                    onChange={(e) => setFormData((prev) => ({ ...prev, notes: e.target.value }))}
                    className="h-8"
                  />
                  <div className="flex items-center gap-2 pt-1">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={printImmediately}
                        onChange={(e) => setPrintImmediately(e.target.checked)}
                        className="h-4 w-4 text-red-600 rounded"
                      />
                      เปิดหน้าต่างพิมพ์ใบสั่งจองรถยนต์ (CRM211P) ทันทีหลังบันทึก
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Wizard Footer Navigation (Rule 26) */}
          <div className="bg-slate-100 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 px-5 py-3 flex items-center justify-between shrink-0">
            <span className="text-xs text-slate-500 font-mono">CRM210C Wizard Standard</span>
            <div className="flex items-center gap-2">
              {wizardStep > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setWizardStep((s) => (s > 1 ? ((s - 1) as any) : s))}
                  className="h-8 px-3 text-xs"
                >
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  ย้อนกลับ
                </Button>
              )}

              {wizardStep < 4 ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setWizardStep((s) => (s < 4 ? ((s + 1) as any) : s))}
                  className="h-8 px-4 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold"
                >
                  ถัดไป
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              ) : !isReadOnlyOrder ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={handleSaveOrder}
                  className="h-8 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs"
                >
                  <CheckCircle2 className="h-4 w-4 mr-1.5" />
                  {isSubmitting ? "กำลังบันทึก..." : "ยืนยันและบันทึกข้อมูล (F9)"}
                </Button>
              ) : null}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsWizardOpen(false)}
                className="h-8 px-3 text-xs text-slate-600 border-slate-300 ml-2"
              >
                ปิด (F12)
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── F4 Chassis Lookup Modal (Rule 14) ── */}
      <Dialog open={isChassisModalOpen} onOpenChange={setIsChassisModalOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col p-0 overflow-hidden bg-white border-slate-300 shadow-2xl [&>button]:hidden">
          <div className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between border-b shrink-0">
            <div className="flex items-center gap-2">
              <Badge className="bg-red-700 text-white text-xs font-mono">SFLSER</Badge>
              <h3 className="font-bold text-sm">ค้นหาเลขคัสซีรถยนต์ในสต็อก (Vehicle Stock Chassis Lookup)</h3>
            </div>
            <span className="text-xs text-slate-400">คลัง: GD1 / ทั้งหมด</span>
          </div>

          <div className="p-3 border-b bg-slate-50 flex items-center gap-2 shrink-0">
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2" />
              <Input
                value={chassisSearchQuery}
                onChange={(e) => {
                  setChassisSearchQuery(e.target.value)
                  fetchChassisListModal(e.target.value)
                }}
                className="h-8 pl-8 text-xs bg-white"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto min-h-0">
            <Table className="text-xs">
              <TableHeader className="sticky top-0 bg-slate-100 z-10">
                <TableRow className="h-7">
                  <TableHead className="font-bold">เลขคัสซี (Chassis No)</TableHead>
                  <TableHead className="font-bold">เลขเครื่องยนต์</TableHead>
                  <TableHead className="font-bold">รุ่นรถยนต์</TableHead>
                  <TableHead className="font-bold">สี</TableHead>
                  <TableHead className="text-center font-bold">คลัง</TableHead>
                  <TableHead className="text-center font-bold">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {chassisList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-32 text-center text-slate-400">
                      ไม่พบรถยนต์ในสต็อกตามเงื่อนไขที่ค้นหา
                    </TableCell>
                  </TableRow>
                ) : (
                  chassisList.map((ch) => (
                    <TableRow
                      key={ch.frame_no}
                      onClick={() => handleSelectChassis(ch)}
                      className="cursor-pointer hover:bg-blue-50 h-8"
                    >
                      <TableCell className="font-mono font-bold text-red-700">{ch.frame_no}</TableCell>
                      <TableCell className="font-mono text-slate-600">{ch.engine_no || "-"}</TableCell>
                      <TableCell className="font-semibold text-slate-800">{ch.item_name || ch.item_code}</TableCell>
                      <TableCell>{ch.color_name || ch.color_code || "-"}</TableCell>
                      <TableCell className="text-center font-mono">{ch.current_whs}</TableCell>
                      <TableCell className="text-center">
                        <Button size="sm" className="h-6 px-2 text-[11px] bg-red-700 hover:bg-red-800 text-white">
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="bg-slate-100 p-2.5 flex justify-end border-t shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsChassisModalOpen(false)}
              className="h-7 px-3 text-xs"
            >
              ปิดหน้าต่างค้นหา
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── F4 Customer Lookup Modal (Rule 14) ── */}
      <Dialog open={isCustomerModalOpen} onOpenChange={setIsCustomerModalOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col p-0 overflow-hidden bg-white border-slate-300 shadow-2xl [&>button]:hidden">
          <div className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between border-b shrink-0">
            <div className="flex items-center gap-2">
              <Badge className="bg-blue-700 text-white text-xs font-mono">SFLCNO</Badge>
              <h3 className="font-bold text-sm">ค้นหาข้อมูลลูกค้า (Customer Profile Lookup)</h3>
            </div>
            <span className="text-xs text-slate-400">ฐานข้อมูล BIKCM1</span>
          </div>

          <div className="p-3 border-b bg-slate-50 flex items-center gap-2 shrink-0">
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2" />
              <Input
                value={customerSearchQuery}
                onChange={(e) => {
                  setCustomerSearchQuery(e.target.value)
                  searchCustomerModal(e.target.value)
                }}
                className="h-8 pl-8 text-xs bg-white"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto min-h-0">
            <Table className="text-xs">
              <TableHeader className="sticky top-0 bg-slate-100 z-10">
                <TableRow className="h-7">
                  <TableHead className="font-bold w-24">รหัสลูกค้า</TableHead>
                  <TableHead className="font-bold">ชื่อ-นามสกุล / บริษัท</TableHead>
                  <TableHead className="font-bold">ประเภท</TableHead>
                  <TableHead className="font-bold">ที่อยู่</TableHead>
                  <TableHead className="font-bold w-28">เบอร์โทร</TableHead>
                  <TableHead className="text-center font-bold w-16">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customerModalList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-32 text-center text-slate-400">
                      ไม่พบข้อมูลลูกค้า
                    </TableCell>
                  </TableRow>
                ) : (
                  customerModalList.map((c) => (
                    <TableRow
                      key={c.code}
                      onClick={() => handleSelectCustomer(c)}
                      className="cursor-pointer hover:bg-blue-50 h-8"
                    >
                      <TableCell className="font-mono font-bold text-blue-700">{c.code}</TableCell>
                      <TableCell className="font-semibold text-slate-800">{c.name}</TableCell>
                      <TableCell>{c.customer_type_label}</TableCell>
                      <TableCell className="truncate max-w-[200px]" title={`${c.address1} ${c.address2}`}>
                        {c.address1} {c.address2}
                      </TableCell>
                      <TableCell className="font-mono">{c.tel || "-"}</TableCell>
                      <TableCell className="text-center">
                        <Button size="sm" className="h-6 px-2 text-[11px] bg-blue-700 hover:bg-blue-800 text-white">
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="bg-slate-100 p-2.5 flex justify-end border-t shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsCustomerModalOpen(false)}
              className="h-7 px-3 text-xs"
            >
              ปิดหน้าต่างค้นหา
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Voucher Print Preview Dialog (Rule 15, Rule 23) ── */}
      <Dialog open={isPrintOpen} onOpenChange={setIsPrintOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-white border-slate-300 shadow-2xl [&>button]:hidden">
          <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between border-b shrink-0">
            <div className="flex items-center gap-2">
              <Badge className="bg-red-700 text-white text-xs font-mono">CRM211P</Badge>
              <h3 className="font-bold text-sm">ตัวอย่างแบบฟอร์มใบสั่งจองรถยนต์ (Voucher Print Preview)</h3>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={printViaIsolatedIframe}
                className="h-7 px-3 bg-red-700 hover:bg-red-800 text-white text-xs font-semibold shadow-xs"
              >
                <Printer className="h-3.5 w-3.5 mr-1" />
                พิมพ์เอกสาร (F8)
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsPrintOpen(false)}
                className="h-7 px-2.5 text-xs text-slate-300 border-slate-700 hover:bg-slate-800"
              >
                ปิด (ESC)
              </Button>
            </div>
          </div>

          {/* Printable Sheet Viewport */}
          <div className="flex-1 overflow-y-auto p-6 bg-slate-200/80 flex justify-center">
            {printOrderData && (
              <div
                id="voucher-print-area"
                className="w-[210mm] min-h-[297mm] bg-white p-8 shadow-xl border border-slate-300 text-slate-900 text-xs font-sans leading-normal flex flex-col justify-between"
              >
                <div>
                  {/* Print Document Header */}
                  <div className="border-b-2 border-slate-900 pb-3 mb-4 flex justify-between items-start">
                    <div>
                      <div className="text-base font-bold">บริษัท ระยองอีซูซุเซลส์ จำกัด</div>
                      <div className="text-[11px] text-slate-500">RAYONG ISUZU SALES CO., LTD.</div>
                      <div className="text-[11px] text-slate-600">
                        สำนักงานใหญ่: 99 หมู่ 1 ต.เชิงเนิน อ.เมืองระยอง จ.ระยอง 21000 โทร. 038-611111
                      </div>
                      <div className="text-lg font-bold text-red-700 mt-2">
                        ใบสั่งจองรถยนต์ / สัญญาการจองรถยนต์
                      </div>
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider font-mono">
                        Vehicle Booking Agreement (CRM211P / AS-400 Standard)
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-base font-bold font-mono text-red-700">
                        เลขที่: {formatDocNo(printOrderData.order_no)}
                      </div>
                      <div className="text-xs">
                        วันที่จอง: <strong>{printOrderData.order_date_formatted || "-"}</strong>
                      </div>
                      <div className="text-xs text-slate-600">แผนก: 01 (ฝ่ายขายรถใหม่)</div>
                      <div className="text-xs">
                        ที่ปรึกษาการขาย: <strong>{printOrderData.salesman_name || "-"}</strong>
                      </div>
                    </div>
                  </div>

                  {/* Section 1 & 2: Customer & Vehicle */}
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <div className="border border-slate-400 rounded p-2.5">
                      <div className="font-bold border-b pb-1 mb-1.5 text-slate-800 bg-slate-50 px-1">
                        1. ข้อมูลผู้สั่งจอง (Customer Information)
                      </div>
                      <div>
                        ชื่อผู้สั่งจอง: <strong>{printOrderData.customer_name || "-"}</strong>
                      </div>
                      <div>
                        รหัสลูกค้า: <span className="font-mono">{printOrderData.customer_code}</span>
                      </div>
                      <div>เลขประจำตัวผู้เสียภาษี/ปชช.: {printOrderData.customer_tax_id || "-"}</div>
                      <div>ที่อยู่: {printOrderData.customer_address1} {printOrderData.customer_address2}</div>
                      <div>เบอร์โทรศัพท์: <strong>{printOrderData.customer_phone || "-"}</strong></div>
                    </div>

                    <div className="border border-slate-400 rounded p-2.5">
                      <div className="font-bold border-b pb-1 mb-1.5 text-slate-800 bg-slate-50 px-1">
                        2. รายละเอียดรถยนต์ที่สั่งจอง (Vehicle Specification)
                      </div>
                      <div>
                        ยี่ห้อ: <strong>ISUZU</strong> | รุ่น: <strong>{printOrderData.model_name || printOrderData.model_code}</strong>
                      </div>
                      <div>
                        สี: <strong>{printOrderData.color_name || printOrderData.color_code || "-"}</strong> | สภาพ: {printOrderData.product_type === "O" ? "รถใช้แล้ว" : "รถใหม่"}
                      </div>
                      <div>
                        เลขคัสซี (Chassis): <strong className="font-mono text-red-700">{printOrderData.chassis_no || "-"}</strong>
                      </div>
                      <div>
                        เลขเครื่องยนต์ (Engine): <span className="font-mono">{printOrderData.engine_no || "-"}</span> | คลัง: {printOrderData.warehouse || "GD1"}
                      </div>
                      <div>
                        กำหนดส่งมอบโดยประมาณ: <strong>{printOrderData.delivery_date_formatted || "ตามตกลง"}</strong>
                      </div>
                    </div>
                  </div>

                  {/* Section 3: Financial & Terms */}
                  <div className="border border-slate-400 rounded p-2.5 mb-3">
                    <div className="font-bold border-b pb-1 mb-1.5 text-slate-800 bg-slate-50 px-1">
                      3. เงื่อนไขทางการเงินและการชำระเงิน (Financial & Payment Terms)
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className="flex justify-between py-0.5">
                          <span>ราคารถยนต์มาตรฐาน:</span>
                          <span className="font-mono">{formatCurrency(printOrderData.unit_price)} บาท</span>
                        </div>
                        <div className="flex justify-between py-0.5 text-emerald-700">
                          <span>หัก ส่วนลดพิเศษ:</span>
                          <span className="font-mono">-{formatCurrency(printOrderData.discount_amount)} บาท</span>
                        </div>
                        <div className="flex justify-between py-0.5 font-bold border-t text-red-700">
                          <span>ราคาสุทธิรวมภาษี (Net Price):</span>
                          <span className="font-mono">{formatCurrency(printOrderData.net_amount)} บาท</span>
                        </div>
                        <div className="mt-1 text-[11px]">
                          ประเภทการซื้อขาย: <strong>{printOrderData.sale_type === "F" ? "เช่าซื้อ / สถาบันการเงิน" : "เงินสด"}</strong>
                        </div>
                        {printOrderData.sale_type === "F" && (
                          <div className="text-[11px] bg-slate-50 p-1.5 rounded mt-1 border">
                            <div>สถาบันการเงิน: <strong>{printOrderData.finance_name || printOrderData.finance_code}</strong></div>
                            <div>เงินดาวน์: {formatCurrency(printOrderData.down_payment)} บ. | ยอดจัด: {formatCurrency(printOrderData.finance_amount)} บ.</div>
                            <div>ผ่อน {printOrderData.terms_months} งวด | ดอกเบี้ย {printOrderData.interest_rate}% | ค่างวด: {formatCurrency(printOrderData.monthly_payment)} บ./เดือน</div>
                          </div>
                        )}
                      </div>

                      <div className="border-l border-slate-300 pl-3">
                        <div className="flex justify-between py-0.5">
                          <span>ค่ามัดจำป้ายแดง:</span>
                          <span className="font-mono">{formatCurrency(printOrderData.red_plate_deposit)} บาท</span>
                        </div>
                        <div className="flex justify-between py-0.5">
                          <span>ค่าจดทะเบียน:</span>
                          <span className="font-mono">{formatCurrency(printOrderData.reg_fee)} บาท</span>
                        </div>
                        <div className="flex justify-between py-0.5">
                          <span>ค่า พ.ร.บ. / ประกันภัย:</span>
                          <span className="font-mono">{formatCurrency(printOrderData.insurance_fee)} บาท</span>
                        </div>
                        <div className="flex justify-between py-0.5 font-semibold border-t">
                          <span>รวมค่าใช้จ่ายอื่นๆ:</span>
                          <span className="font-mono">{formatCurrency(printOrderData.other_expenses)} บาท</span>
                        </div>
                        <div className="flex justify-between py-0.5 text-emerald-700 font-semibold border-t">
                          <span>หัก เงินมัดจำการจองชำระแล้ว:</span>
                          <span className="font-mono">-{formatCurrency(printOrderData.booking_deposit)} บาท</span>
                        </div>
                        <div className="flex justify-between py-1 font-bold text-red-700 border-t-2 text-xs">
                          <span>ยอดชำระวันรับรถสุทธิ:</span>
                          <span className="font-mono">
                            {formatCurrency(printOrderData.down_payment + printOrderData.other_expenses - printOrderData.booking_deposit)} บาท
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Section 4: Accessories Table */}
                  <div className="border border-slate-400 rounded p-2.5 mb-3">
                    <div className="font-bold border-b pb-1 mb-1.5 text-slate-800 bg-slate-50 px-1">
                      4. รายการของแถมและอุปกรณ์ตกแต่ง (Free Goods & Accessories)
                    </div>
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b bg-slate-50">
                          <th className="w-8 text-center p-1">ลำดับ</th>
                          <th className="text-left p-1">รายการของแถม / อุปกรณ์</th>
                          <th className="w-16 text-center p-1">จำนวน</th>
                          <th className="w-24 text-right p-1">ราคาต่อหน่วย</th>
                          <th className="w-24 text-right p-1">รวมเงิน</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(printOrderData.accessories || []).map((a: any, i: number) => (
                          <tr key={i} className="border-b border-slate-200">
                            <td className="text-center font-mono p-1">{i + 1}</td>
                            <td className="p-1 font-medium">{a.item_name}</td>
                            <td className="text-center font-mono p-1">{a.quantity}</td>
                            <td className="text-right font-mono p-1">
                              {a.is_free ? "แถมฟรี" : formatCurrency(a.unit_price)}
                            </td>
                            <td className="text-right font-mono p-1">
                              {a.is_free ? "-" : formatCurrency(a.total_amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Section 5: Terms */}
                  <div className="text-[10px] text-slate-500 mb-4">
                    <strong>ข้อตกลงและเงื่อนไขการจอง:</strong> 1. เงินมัดจำการจองถือเป็นส่วนหนึ่งของราคารถยนต์ 2. ในกรณีจัดเช่าซื้อ หากสถาบันการเงินไม่อนุมัติสินเชื่อ บริษัทฯ ยินดีคืนเงินมัดจำการจองเต็มจำนวน 3. ผู้สั่งจองตกลงรับรถยนต์ตามกำหนดและสถานที่ที่ระบุไว้ข้างต้น
                  </div>
                </div>

                {/* Section 6: 4-Column Signature Block (Rule 15) */}
                <div className="grid grid-cols-4 gap-4 text-center text-xs pt-4 border-t border-slate-400">
                  <div>
                    <div className="h-10"></div>
                    <div className="border-t border-dotted border-slate-600 pt-1">
                      ( {printOrderData.customer_name || "ผู้สั่งจอง"} )
                    </div>
                    <div className="text-[11px] text-slate-500">ผู้สั่งจอง / ลูกค้า</div>
                  </div>

                  <div>
                    <div className="h-10"></div>
                    <div className="border-t border-dotted border-slate-600 pt-1">
                      ( {printOrderData.salesman_name || "ที่ปรึกษาการขาย"} )
                    </div>
                    <div className="text-[11px] text-slate-500">ที่ปรึกษาการขาย</div>
                  </div>

                  <div>
                    <div className="h-10"></div>
                    <div className="border-t border-dotted border-slate-600 pt-1">
                      ( .......................................... )
                    </div>
                    <div className="text-[11px] text-slate-500">ผู้จัดการฝ่ายขาย</div>
                  </div>

                  <div>
                    <div className="h-10"></div>
                    <div className="border-t border-dotted border-slate-600 pt-1">
                      ( .......................................... )
                    </div>
                    <div className="text-[11px] text-slate-500">ผู้จัดการทั่วไป / กก.ผจก.</div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="bg-slate-100 px-5 py-2.5 flex items-center justify-between border-t shrink-0">
            <span className="text-xs text-slate-500 font-mono">AS/400 Direct Print Isolation Standard</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsPrintOpen(false)}
              className="h-7 px-4 text-xs"
            >
              ปิดหน้าต่าง
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
