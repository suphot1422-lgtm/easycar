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
  Truck,
  Eye,
  Edit3,
  XCircle,
  Check,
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
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency, formatDocNo, thaiBahtText } from "@/lib/utils"
import {
  CustomerMasterItem,
  DeliveryLineItem,
  GlJournalLine,
  InvoiceRecord,
  LOCKED_INPUT_CLS,
  LookupOption,
  PendingSalesOrder,
  TaxRegisterInfo,
  deriveGlPeriodFromDmy,
  dmyToIsoFilter,
  getCurrentMonthStartDmy,
  getTodayDmy,
} from "./types"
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

export default function Arm130SoDeliveryPage() {
  const router = useRouter()

  // สลับโหมดหน้าจอรายการหลักและหน้าจอบันทึกรายละเอียด
  const [screen, setScreen] = useState<"LIST" | "FORM">("LIST")
  const [formMode, setFormMode] = useState<"CREATE" | "EDIT" | "VIEW">("CREATE")
  const [activeTab, setActiveTab] = useState<Arm130TabKey>("ITEMS")

  // ข้อมูลตัวเลือกพื้นฐานจากฐานข้อมูล
  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
  ])
  const [branches, setBranches] = useState<LookupOption[]>([
    { code: "00", name: "สำนักงานใหญ่" },
  ])
  const [departments, setDepartments] = useState<LookupOption[]>([
    { code: "62", name: "ฝ่ายขายและการตลาด" },
  ])
  const [routes, setRoutes] = useState<LookupOption[]>([])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([
    { code: "MKS", name: "คลังสินค้าหลัก" },
  ])
  const [customers, setCustomers] = useState<CustomerMasterItem[]>([])

  // ตัวกรองหน้าจอที่ 1 (ตารางรายการใบส่งสินค้า)
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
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
  const [listError, setListError] = useState("")
  const [listSuccess, setListSuccess] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRowIdx, setSelectedRowIdx] = useState<number>(0)

  // สถานะฟอร์มหน้าจอที่ 2
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [glPeriod, setGlPeriod] = useState(() => deriveGlPeriodFromDmy(getTodayDmy()))
  const [docNoDisplay, setDocNoDisplay] = useState("ออกเลขเมื่อบันทึก")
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
  const [customerTaxId, setCustomerTaxId] = useState("")
  const [customerBranchLabel, setCustomerBranchLabel] = useState("สำนักงานใหญ่")

  const [shipToCustomer, setShipToCustomer] = useState("")
  const [shipToCustomerName, setShipToCustomerName] = useState("")
  const [departmentCode, setDepartmentCode] = useState("62")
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

  const [vatStatus, setVatStatus] = useState<"Y" | "N">("Y")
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
  const [lineWhsLookupIndex, setLineWhsLookupIndex] = useState<number | null>(null)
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

  // โหลดข้อมูลรหัสพื้นฐานและทะเบียนลูกค้า
  useEffect(() => {
    const loadMasterLookups = async () => {
      try {
        const [optRes, custRes] = await Promise.all([
          fetch(`/api/v1/general-sales/lookups/arm110-options?company_code=99`),
          fetch(`/api/v1/general-sales/lookups/customers?limit=500`),
        ])
        if (optRes.ok) {
          const data = await optRes.json()
          if (Array.isArray(data.companies) && data.companies.length > 0) setCompanies(data.companies)
          if (Array.isArray(data.branches) && data.branches.length > 0) setBranches(data.branches)
          if (Array.isArray(data.departments) && data.departments.length > 0) setDepartments(data.departments)
          if (Array.isArray(data.routes)) setRoutes(data.routes)
          if (Array.isArray(data.warehouses) && data.warehouses.length > 0) setWarehouses(data.warehouses)
        }
        if (custRes.ok) {
          const cData = await custRes.json()
          const arr = Array.isArray(cData) ? cData : cData.items || []
          setCustomers(arr)
        }
      } catch {
        // ใช้ค่าพื้นฐานกรณีเครือข่ายขัดข้องชั่วคราว
      }
    }
    loadMasterLookups()
  }, [])

  // ดึงรายการใบส่งสินค้าอ้างใบคำสั่งซื้อ (รหัสเอกสาร 112)
  const fetchInvoices = useCallback(async () => {
    setLoadingList(true)
    setListError("")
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
      if (statusFilter !== "ALL") qs.set("status", statusFilter)
      if (arStatusFilter !== "ALL") qs.set("ar_status", arStatusFilter)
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
    statusFilter,
    arStatusFilter,
    searchQuery,
    dateFrom,
    dateTo,
  ])

  useEffect(() => {
    fetchInvoices()
  }, [fetchInvoices])

  // ดึงเลขที่เอกสารตัวอย่างถัดไปจากตารางคุมเลขตามเดือนของวันที่เอกสาร
  const refreshPreviewDocNo = useCallback(
    async (cmp: string, brn: string, dmy: string) => {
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
    },
    []
  )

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

  const applyCustomerProfile = useCallback(
    (code: string) => {
      const clean = code.trim()
      const found = customers.find((c) => c.customer_code === clean)
      if (found) {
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
      }
    },
    [customers, shipToCustomer]
  )

  const handleSelectPendingOrder = useCallback(
    (so: PendingSalesOrder) => {
      clearFieldError("customerCode")
      clearFieldError("items")
      setCustomerCode(so.customer_code)
      setCustomerName(so.customer_name)
      const prof = customers.find((c) => c.customer_code === so.customer_code)
      setCustomerEngName(prof?.eng_name || "")
      setCustomerAddress1(prof?.address1 || "")
      setCustomerAddress2(prof?.address2 || "")
      setShipToCustomer(so.customer_code)
      setShipToCustomerName(so.customer_name)
      setDepartmentCode(so.department_code || "62")
      setDeliveryMethod(so.delivery_method || "L")
      if (so.route_code) setShipTo(so.route_code)
      setCreditDays(Number(so.credit_days) || 30)
      setCurrencyCode(so.currency_code || "BHT")
      setExchangeRate(Number(so.exchange_rate) || 1.0)
      setVatStatus(so.vat_flag === "N" ? "N" : "Y")
      if (so.note && !remark1) setRemark1(so.note)
      if (so.note2 && !remark2) setRemark2(so.note2)
      if (so.note3 && !remark3) setRemark3(so.note3)

      const mapped: DeliveryLineItem[] = so.items.map((it) => ({
        id: `${it.order_no}-${it.seq_no}`,
        order_no: it.order_no,
        seq_no: it.seq_no,
        product_code: it.product_code,
        product_name: it.product_name,
        color_code: it.color_code || "",
        serial_no: it.serial_no || "",
        unit1_name: it.unit1_name || "ชิ้น",
        unit2_name: it.unit2_name || "",
        conv_factor: Number(it.conv_factor) || 0,
        stock_flag: it.stock_flag || "N",
        stock_qty1: Number(it.stock_qty1) || 0,
        warehouse: it.warehouse || "MKS",
        order_qty: Number(it.order_qty) || 0,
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
        line_remark1: it.note || "",
        line_remark2: it.note2 || "",
      }))
      setItems(mapped)
      setVatOverride(null)
    },
    [clearFieldError, customers, remark1, remark2, remark3]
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
    setCanEditCurrent(false)
    setCanCancelCurrent(false)
    setCurrentRecordForCancel(null)
    setIsPrinted(false)
    setCustomerCode("")
    setCustomerName("")
    setCustomerEngName("")
    setCustomerAddress1("")
    setCustomerAddress2("")
    setCustomerTaxId("")
    setCustomerBranchLabel("สำนักงานใหญ่")
    setShipToCustomer("")
    setShipToCustomerName("")
    setDepartmentCode(filterDepartment !== "ALL" ? filterDepartment : "62")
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
    async (docNo: string, mode: "VIEW" | "EDIT", autoPrint = false) => {
      setListError("")
      setFormError("")
      setErrorFields({})
      try {
        const res = await fetch(`/api/v1/general-sales/invoices/${encodeURIComponent(docNo)}`)
        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          throw new Error(err.detail || `ไม่พบข้อมูลใบส่งสินค้าเลขที่ ${docNo}`)
        }
        const d = await res.json()
        const h = d.header || {}
        const packList: Array<Record<string, unknown>> = Array.isArray(d.packing) ? d.packing : []

        setEditingDocNo(String(h.DNOAM1 || docNo))
        setDocNoDisplay(formatDocNo(h.DNOAM1 || docNo))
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
        setCustomerTaxId(String(h.customer_tax_id || ""))
        setCustomerBranchLabel(String(h.customer_branch_label || "สำนักงานใหญ่"))

        setShipToCustomer(String(h.ship_to_customer || h.CNOAM1 || ""))
        setShipToCustomerName(String(h.ship_to_customer_name || h.customer_name || ""))
        setDepartmentCode(String(h.DEPAM1 || "62"))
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

        const vSts = String(h.vat_status || "Y") === "N" ? "N" : "Y"
        setVatStatus(vSts)
        setVatType(String(h.vat_type || "1") === "2" ? "2" : "1")
        setVatOverride(vSts === "Y" && d.vat_amount !== undefined ? Number(d.vat_amount) : null)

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
              product_code: String(it.product_code || ""),
              product_name: String(it.product_name || ""),
              color_code: String(it.color_code || ""),
              serial_no: String(it.serial_no || ""),
              unit1_name: String(it.unit1_name || "ชิ้น"),
              unit2_name: String(it.unit2_name || ""),
              conv_factor: Number(it.conv_factor || 0),
              stock_flag: "N",
              stock_qty1: 0,
              warehouse: String(it.warehouse || "MKS"),
              order_qty: Number(it.shipped_qty || 0),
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
          doc_no: String(h.DNOAM1 || docNo),
          doc_date: Number(h.IDTAM1 || 0),
          doc_date_formatted: invDt,
          due_date: Number(h.DDTAM1 || 0),
          due_date_formatted: String(h.due_date_formatted || invDt),
          company_code: String(h.CMPAM1 || "99"),
          branch_code: String(h.BRNAM1 || "00"),
          department_code: String(h.DEPAM1 || "62"),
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
        setListError(e instanceof Error ? e.message : "ไม่สามารถเปิดเอกสารได้")
      }
    },
    []
  )

  const subtotal = useMemo(() => {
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
    if (vatStatus !== "Y") return 0
    if (vatOverride !== null && vatOverride >= 0) return Math.round(vatOverride * 100) / 100
    return Math.round(subtotal * 0.07 * 100) / 100
  }, [subtotal, vatStatus, vatOverride])

  const netTotal = useMemo(
    () => Math.round((subtotal + computedVat) * 100) / 100,
    [subtotal, computedVat]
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
      if (errs.customerCode) {
        setFormError("กรุณาระบุรหัสลูกค้าก่อนบันทึกเอกสาร")
      } else if (errs.items) {
        setFormError("กรุณาเลือกรายการสินค้าจากใบคำสั่งซื้อค้างส่งอย่างน้อย 1 รายการ")
      } else {
        setFormError("กรุณากรอกข้อมูลที่มีเครื่องหมาย * ให้ครบถ้วน")
      }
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
      if ((ln.shipped_qty || 0) <= 0 && (ln.shipped_qty2 || 0) <= 0) {
        setErrorFields({ items: true })
        setActiveTab("ITEMS")
        setFormError(`รายการที่ ${i + 1} (${ln.product_code}): จำนวนจัดส่งต้องมากกว่า 0`)
        return
      }
      if (ln.max_qty > 0 && ln.shipped_qty > ln.max_qty) {
        setErrorFields({ items: true })
        setActiveTab("ITEMS")
        setFormError(
          `รายการที่ ${i + 1} (${ln.product_code}): จำนวนส่ง (${ln.shipped_qty}) เกินยอดค้างส่งในใบคำสั่งซื้อ (${ln.max_qty})`
        )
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
        vat_status: vatStatus,
        vat_type: vatStatus === "Y" ? vatType : "2",
        vat_pct: vatStatus === "Y" ? 7.0 : 0.0,
        vat_override: vatStatus === "Y" ? computedVat : 0.0,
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
      if (!res.ok) {
        throw new Error(data.detail || "ไม่สามารถบันทึกข้อมูลใบส่งสินค้าได้")
      }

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
              reason: reason || "ยกเลิกใบส่งสินค้าอ้างใบคำสั่งซื้อ",
            }),
          }
        )
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(data.detail || "ไม่สามารถยกเลิกเอกสารได้")
        }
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
  // คีย์ลัดมาตรฐานครบถ้วน
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (lookupKind || pendingSoOpen || Boolean(cancelTarget) || printOpen) return
      if (e.key === "F3") {
        e.preventDefault()
        if (screen === "FORM") setScreen("LIST")
        else router.push("/")
      } else if (e.key === "F5" && screen === "LIST") {
        e.preventDefault()
        fetchInvoices()
      } else if (e.key === "F6" && screen === "LIST") {
        e.preventDefault()
        handleStartCreate()
      } else if (e.key === "F4" && screen === "FORM" && !isReadOnly) {
        e.preventDefault()
        openPendingSoModal()
      } else if (e.key === "F9" && screen === "FORM" && !isReadOnly && !saving) {
        e.preventDefault()
        handleSaveDocument()
      } else if (e.key === "F12" && screen === "FORM") {
        e.preventDefault()
        setScreen("LIST")
      } else if (e.key === "F21" && screen === "FORM" && canCancelCurrent && currentRecordForCancel) {
        e.preventDefault()
        setCancelError("")
        setCancelTarget(currentRecordForCancel)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    lookupKind,
    pendingSoOpen,
    cancelTarget,
    printOpen,
    screen,
    isReadOnly,
    saving,
    canCancelCurrent,
    currentRecordForCancel,
    router,
    fetchInvoices,
    handleStartCreate,
    openPendingSoModal,
    handleSaveDocument,
  ])

  const totalPages = Math.max(1, Math.ceil(invoices.length / PAGE_SIZE))
  const paginatedInvoices = useMemo(
    () => invoices.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [invoices, page]
  )

  const handleResetFilters = () => {
    setFilterCompany("99")
    setFilterBranch("00")
    setFilterDepartment("ALL")
    setDateFrom("")
    setDateTo("")
    setStatusFilter("ALL")
    setArStatusFilter("ALL")
    setSearchQuery("")
    setListSuccess("")
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-background text-foreground overflow-hidden">
      {screen === "LIST" ? (
        <>
          {/* ส่วนหัวหน้าจอแบบสะอาด ไม่มีปุ่มคำสั่งปะปน */}
          <div className="px-4 py-2.5 border-b border-border bg-card flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-md bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Truck className="w-4 h-4" />
              </div>
              <div>
                <h1 className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  บันทึกและพิมพ์ใบส่งสินค้า/ใบกำกับภาษีอ้างใบคำสั่งซื้อ
                </h1>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{invoices.length}</strong> รายการ · ยอดรวมสุทธิ{" "}
                  <strong className="font-mono text-foreground">{formatCurrency(totalAmountSum)}</strong> บาท
                </div>
              </div>
            </div>
          </div>

          {/* แถบตัวกรอง 2 แถว */}
          <div className="bg-card border-b border-border p-2.5 text-xs shrink-0 space-y-2">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
              <div className="flex items-center gap-2">
                <span className="w-16 text-right font-medium text-muted-foreground shrink-0">บริษัท</span>
                <select
                  value={filterCompany}
                  onChange={(e) => setFilterCompany(e.target.value)}
                  className="flex-1 h-7 rounded border border-border bg-background px-2 text-xs"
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
                <span className="w-14 text-right font-medium text-muted-foreground shrink-0">สาขา</span>
                <select
                  value={filterBranch}
                  onChange={(e) => setFilterBranch(e.target.value)}
                  className="flex-1 h-7 rounded border border-border bg-background px-2 text-xs"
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
                <span className="w-14 text-right font-medium text-muted-foreground shrink-0">แผนก</span>
                <select
                  value={filterDepartment}
                  onChange={(e) => setFilterDepartment(e.target.value)}
                  className="flex-1 h-7 rounded border border-border bg-background px-2 text-xs"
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
                <span className="w-24 text-right font-medium text-muted-foreground shrink-0">ประเภทเอกสาร</span>
                <select
                  value={filterDocCode}
                  onChange={(e) => setFilterDocCode(e.target.value)}
                  className="flex-1 h-7 rounded border border-border bg-background px-2 text-xs font-semibold"
                >
                  <option value="112">112 — ใบส่งสินค้า</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-2 border-t border-border">
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-medium text-muted-foreground">ช่วงวันที่</span>
                <div className="w-28">
                  <AS400DatePicker value={dateFrom} onChange={setDateFrom} className="h-7 text-xs" />
                </div>
                <span className="text-muted-foreground">ถึง</span>
                <div className="w-28">
                  <AS400DatePicker value={dateTo} onChange={setDateTo} className="h-7 text-xs" />
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-medium text-muted-foreground">สถานะ</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as "ALL" | "A" | "I")}
                  className="h-7 rounded border border-border bg-background px-2 text-xs font-semibold"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="A">ปกติ</option>
                  <option value="I">ยกเลิก</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-medium text-muted-foreground">การตัดยอด</span>
                <select
                  value={arStatusFilter}
                  onChange={(e) => setArStatusFilter(e.target.value as "ALL" | "OPEN" | "SETTLED")}
                  className="h-7 rounded border border-border bg-background px-2 text-xs"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="OPEN">แก้ไขหรือยกเลิกได้</option>
                  <option value="SETTLED">รับชำระหรือตัดยอดแล้ว</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5 flex-1 min-w-[220px]">
                <span className="font-medium text-muted-foreground shrink-0">ค้นหา</span>
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    maxLength={30}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && fetchInvoices()}
                    className="h-7 pl-8 text-xs"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={fetchInvoices}
                  className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                >
                  ค้นหา
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleResetFilters}
                  className="h-7 px-2.5 text-xs"
                >
                  แสดงทุกช่วงวันที่
                </Button>
              </div>
            </div>

            {listError && (
              <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{listError}</span>
              </div>
            )}

            {listSuccess && !listError && (
              <div className="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  {listSuccess}
                </span>
                <button
                  type="button"
                  onClick={() => setListSuccess("")}
                  className="text-[11px] underline"
                >
                  ซ่อนข้อความ
                </button>
              </div>
            )}
          </div>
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
                        onDoubleClick={() => handleOpenDocument(inv.doc_no, "VIEW")}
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
                          <span className="font-mono font-semibold mr-1.5">{inv.customer_code}</span>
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
                            {isCancelled
                              ? "ยกเลิกแล้ว"
                              : inv.can_edit
                              ? "แก้ไขหรือยกเลิกได้"
                              : "รับชำระหรือตัดยอดแล้ว"}
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {formatCurrency(inv.before_vat ?? 0)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-muted-foreground">
                          {formatCurrency(inv.vat_amount ?? 0)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold">
                          {formatCurrency(inv.total_amount)}
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              title="ดูรายละเอียด"
                              onClick={() => handleOpenDocument(inv.doc_no, "VIEW")}
                              className="h-6 w-6 p-0"
                            >
                              <Eye className="w-3.5 h-3.5 text-slate-600" />
                            </Button>
                            {inv.can_edit && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                title="แก้ไขเอกสาร"
                                onClick={() => handleOpenDocument(inv.doc_no, "EDIT")}
                                className="h-6 w-6 p-0"
                              >
                                <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              title="พิมพ์เอกสาร"
                              onClick={() => handleOpenDocument(inv.doc_no, "VIEW", true)}
                              className="h-6 w-6 p-0"
                            >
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

          {/* แถบเปลี่ยนหน้าตาราง */}
          <div className="px-3 py-1.5 border-t border-border bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between text-xs shrink-0">
            <div className="text-muted-foreground">
              แสดงหน้า <strong className="font-mono text-foreground">{page}</strong> จาก{" "}
              <strong className="font-mono text-foreground">{totalPages}</strong> (ทั้งหมด {invoices.length} รายการ)
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-7 px-2 text-xs"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                ก่อนหน้า
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-7 px-2 text-xs"
              >
                ถัดไป
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          {/* แถบปุ่มคำสั่งด้านล่างแถวเดียวมาตรฐาน */}
          <div className="px-4 py-2 border-t border-border bg-card flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={handleStartCreate}
                className="h-8 px-3.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                ออกใบส่งสินค้าอ้างใบสั่งขาย (F6)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={fetchInvoices}
                className="h-8 px-3 text-xs gap-1.5"
              >
                <RefreshCw className={cn("w-3.5 h-3.5", loadingList && "animate-spin")} />
                รีเฟรชข้อมูล (F5)
              </Button>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push("/")}
              className="h-8 px-3 text-xs gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              ออก (F3)
            </Button>
          </div>
        </>
      ) : (
        <>
          {/* ส่วนหัวหน้าจอบันทึก/แสดงรายละเอียดใบส่งสินค้า */}
          <div className="px-4 py-2.5 border-b border-border bg-card flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-md bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Truck className="w-4 h-4" />
              </div>
              <div>
                <h1 className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <span>
                    {formMode === "CREATE"
                      ? "ออกใบส่งสินค้า/ใบกำกับภาษีอ้างใบคำสั่งซื้อ"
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
                  รหัสเอกสาร 112 — ใบส่งสินค้าอ้างใบคำสั่งซื้อลูกค้า
                </div>
              </div>
            </div>
          </div>

          {/* พื้นที่ฟอร์มหลัก 2 ส่วน + แถบสรุปยอดสุทธิ */}
          <div className="flex-1 overflow-auto p-3 space-y-3 min-h-0">
            <Arm130HeaderCard
              mode={formMode}
              isReadOnly={isReadOnly}
              companies={companies}
              branches={branches}
              departments={departments}
              routes={routes}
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
              customerName={customerName}
              customerEngName={customerEngName}
              customerAddress1={customerAddress1}
              customerAddress2={customerAddress2}
              departmentCode={departmentCode}
              onDepartmentChange={(v) => {
                clearFieldError("departmentCode")
                setDepartmentCode(v)
              }}
              deliveryMethod={deliveryMethod}
              onDeliveryMethodChange={setDeliveryMethod}
              shipFrom={shipFrom}
              onShipFromChange={setShipFrom}
              shipTo={shipTo}
              onShipToChange={setShipTo}
              shipToCustomer={shipToCustomer}
              onShipToCustomerChange={(v) => {
                setShipToCustomer(v)
                const found = customers.find((c) => c.customer_code === v.trim())
                if (found) setShipToCustomerName(found.customer_name || "")
              }}
              shipToCustomerName={shipToCustomerName}
              creditDays={creditDays}
              onCreditDaysChange={setCreditDays}
              currencyCode={currencyCode}
              onCurrencyCodeChange={(v) => {
                setCurrencyCode(v)
                if (v === "BHT") setExchangeRate(1.0)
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
              vatType={vatType}
              onVatTypeChange={setVatType}
              remark1={remark1}
              onRemark1Change={setRemark1}
              remark2={remark2}
              onRemark2Change={setRemark2}
              remark3={remark3}
              onRemark3Change={setRemark3}
              onOpenLookup={(k) => {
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
              onUpdateItem={(idx, key, val) => {
                clearFieldError("items")
                setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [key]: val } : it)))
                if (key === "shipped_qty" || key === "shipped_qty2" || key === "unit_price" || key === "discount_pct") {
                  setVatOverride(null)
                }
              }}
              onRemoveItem={(idx) => {
                setItems((prev) => prev.filter((_, i) => i !== idx))
                setVatOverride(null)
              }}
              onOpenLineWarehouseLookup={(idx) => {
                setLineWhsLookupIndex(idx)
                setLookupKind("WAREHOUSE")
              }}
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
                  <span className="font-mono font-bold text-red-700 dark:text-red-400">
                    {formatCurrency(subtotal)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground">ภาษีมูลค่าเพิ่ม:</span>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    disabled={isReadOnly || vatStatus !== "Y"}
                    value={computedVat}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setVatOverride(Number(e.target.value) || 0)}
                    className={cn(
                      "h-7 w-28 text-right text-xs font-mono font-bold",
                      (isReadOnly || vatStatus !== "Y") && LOCKED_INPUT_CLS
                    )}
                  />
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
          <div className="px-4 py-2 border-t border-border bg-card flex items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              {!isReadOnly && (
                <Button
                  type="button"
                  size="sm"
                  disabled={saving}
                  onClick={handleSaveDocument}
                  className="h-8 px-4 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  {saving ? "กำลังบันทึก..." : "บันทึกเอกสาร (F9)"}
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

              {formMode !== "CREATE" && canCancelCurrent && currentRecordForCancel && (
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

            <div className="flex items-center gap-2">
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
          </div>
        </>
      )}

      {/* หน้าต่างค้นหารหัส F2/F4 */}
      <Arm130CodeLookupModal
        kind={lookupKind}
        onClose={() => {
          setLookupKind(null)
          setLineWhsLookupIndex(null)
        }}
        customers={customers}
        departments={departments}
        routes={routes}
        warehouses={warehouses}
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
          setShipToCustomer(c.customer_code)
          setShipToCustomerName(c.customer_name || "")
        }}
        onSelectCode={(k, code) => {
          if (k === "DEPARTMENT") {
            clearFieldError("departmentCode")
            setDepartmentCode(code)
          } else if (k === "SHIP_FROM") {
            setShipFrom(code)
          } else if (k === "SHIP_TO_ROUTE") {
            setShipTo(code)
          } else if (k === "WAREHOUSE" && lineWhsLookupIndex !== null) {
            setItems((prev) =>
              prev.map((it, idx) => (idx === lineWhsLookupIndex ? { ...it, warehouse: code } : it))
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
        onSelectOrder={handleSelectPendingOrder}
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
        companyName={companies.find((c) => c.code === companyCode)?.name || ""}
        branchName={branches.find((b) => b.code === branchCode)?.name || ""}
        invoiceDate={invoiceDate}
        shipDate={shipDate}
        creditDays={creditDays}
        customerCode={customerCode}
        customerName={customerName}
        customerEngName={customerEngName}
        customerAddress1={customerAddress1}
        customerAddress2={customerAddress2}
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
        onMarkedPrinted={() => setIsPrinted(true)}
      />
    </div>
  )
}
