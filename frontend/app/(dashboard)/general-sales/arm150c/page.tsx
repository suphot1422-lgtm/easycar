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
  FileText,
  Plus,
  Printer,
  RefreshCw,
  Search,
  XCircle,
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
import { cn, formatCurrency } from "@/lib/utils"
import {
  Arm150DocumentDetail,
  Arm150DocumentSummary,
  Arm150GlEntry,
  Arm150LineItem,
  Arm150LookupKind,
  Arm150SettlementLine,
  Arm150TabKey,
  Arm150VatEntry,
  ChassisLookupItem,
  LookupOption,
  OpenInvoiceLookupItem,
  PartyLookupItem,
  ProductLookupItem,
  createEmptyLineItem,
  deriveGlPeriodFromDmy,
  getCurrentMonthStartDmy,
  getTodayDmy,
} from "./types"
import { Arm150HeaderCard } from "./Arm150HeaderCard"
import { Arm150DetailTabs } from "./Arm150DetailTabs"
import { Arm150CancelDialog, Arm150LookupModal } from "./Arm150Modals"
import { Arm150PrintModal } from "./Arm150PrintModal"

const PAGE_SIZE = 10
const API_PREFIX = "/api/v1/billing/arm150"

export default function Arm150CreditDebitNotePage() {
  const router = useRouter()

  const [screen, setScreen] = useState<"LIST" | "FORM">("LIST")
  const [formMode, setFormMode] = useState<"CREATE" | "EDIT" | "VIEW">("CREATE")
  const [activeTab, setActiveTab] = useState<Arm150TabKey>("ITEMS")

  // ข้อมูลตัวเลือกหลักจากฐานข้อมูล
  const [companies, setCompanies] = useState<LookupOption[]>([{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }])
  const [allBranches, setAllBranches] = useState<LookupOption[]>([{ code: "00", company_code: "99", name: "สำนักงานใหญ่" }])
  const [departments, setDepartments] = useState<LookupOption[]>([{ code: "00", name: "ส่วนกลาง" }])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([{ code: "CEN", name: "ส่วนกลาง" }])
  const [colors, setColors] = useState<LookupOption[]>([])
  const [salesmen, setSalesmen] = useState<LookupOption[]>([])
  const [defaultVatRate, setDefaultVatRate] = useState<number>(7)

  const [parties, setParties] = useState<PartyLookupItem[]>([])
  const [referParties, setReferParties] = useState<PartyLookupItem[]>([])
  const [products, setProducts] = useState<ProductLookupItem[]>([])
  const [chassisList, setChassisList] = useState<ChassisLookupItem[]>([])
  const [refInvoices, setRefInvoices] = useState<OpenInvoiceLookupItem[]>([])

  // ตัวกรองหน้ารายการหลัก
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterDepartment, setFilterDepartment] = useState("ALL")
  const [filterDocType, setFilterDocType] = useState("ALL")
  const [dateFrom, setDateFrom] = useState<string>(() => getCurrentMonthStartDmy())
  const [dateTo, setDateTo] = useState<string>(() => getTodayDmy())
  const [filterStatus, setFilterStatus] = useState("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  const [documents, setDocuments] = useState<Arm150DocumentSummary[]>([])
  const [summaryStats, setSummaryStats] = useState({ total_count: 0, cn_count: 0, dn_count: 0, net_amount: 0 })
  const [loadingList, setLoadingList] = useState(false)
  const [listError, setListError] = useState("")
  const [successBanner, setSuccessBanner] = useState("")
  const [currentPage, setCurrentPage] = useState(1)

  // สถานะฟอร์มบันทึก/แก้ไขเอกสาร
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [accfa, setAccfa] = useState("N")
  const [glPeriod, setGlPeriod] = useState(() => deriveGlPeriodFromDmy(getTodayDmy()))
  const [docDate, setDocDate] = useState(() => getTodayDmy())
  const [dueDate, setDueDate] = useState(() => getTodayDmy())
  const [docNo, setDocNo] = useState("")
  const [docYear, setDocYear] = useState<number>(26)
  const [docGroup, setDocGroup] = useState("15")
  const [docAction, setDocAction] = useState("1")
  const [docStatus, setDocStatus] = useState<"A" | "I" | string>("A")
  const [printed, setPrinted] = useState(false)
  const [canEditDoc, setCanEditDoc] = useState(true)
  const [canCancelDoc, setCanCancelDoc] = useState(false)
  const [lockReason, setLockReason] = useState("")

  const [customerType, setCustomerType] = useState("2")
  const [customerCode, setCustomerCode] = useState("")
  const [customerName, setCustomerName] = useState("")
  const [customerAddr1, setCustomerAddr1] = useState("")
  const [customerTaxId, setCustomerTaxId] = useState("")
  const [customerBranchLabel, setCustomerBranchLabel] = useState("สำนักงานใหญ่")
  const [creditDays, setCreditDays] = useState(30)

  const [referCustomerCode, setReferCustomerCode] = useState("")
  const [referCustomerName, setReferCustomerName] = useState("")
  const [salesmanCode, setSalesmanCode] = useState("")
  const [salesmanName, setSalesmanName] = useState("")
  const [departmentCode, setDepartmentCode] = useState("00")
  const [warehouseCode, setWarehouseCode] = useState("CEN")
  const [chassisNo, setChassisNo] = useState("")
  const [engineNo, setEngineNo] = useState("")
  const [modelName, setModelName] = useState("")

  const [vatFlag, setVatFlag] = useState("Y")
  const [vatRate, setVatRate] = useState(7)
  const [vatCalcType, setVatCalcType] = useState("E")
  const [originalInvoiceTotal, setOriginalInvoiceTotal] = useState(0)
  const [reason1, setReason1] = useState("")
  const [reason2, setReason2] = useState("")
  const [reason3, setReason3] = useState("")

  const [items, setItems] = useState<Arm150LineItem[]>(() => [createEmptyLineItem(1, "00", "00")])
  const [settlements, setSettlements] = useState<Arm150SettlementLine[]>([])
  const [loadingSettlements, setLoadingSettlements] = useState(false)
  const [vatEntry, setVatEntry] = useState<Arm150VatEntry | null>(null)
  const [glEntries, setGlEntries] = useState<Arm150GlEntry[]>([])

  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState("")
  const [errorFields, setErrorFields] = useState<Set<string>>(new Set())

  const [lookupKind, setLookupKind] = useState<Arm150LookupKind | null>(null)
  const [lookupLineIdx, setLookupLineIdx] = useState<number>(0)
  const [cancelTarget, setCancelTarget] = useState<{
    docNo: string
    docCode: string
    year: number
    companyCode: string
    branchCode: string
    docTypeDesc: string
    customerName: string
    totalAmount: number
  } | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [printDoc, setPrintDoc] = useState<Arm150DocumentDetail | null>(null)

  const isReadOnly = formMode === "VIEW" || !canEditDoc

  const branchesForFilter = useMemo(() => {
    const list = allBranches.filter((b) => !b.company_code || b.company_code === filterCompany)
    return list.length > 0 ? list : [{ code: "00", name: "สำนักงานใหญ่" }]
  }, [allBranches, filterCompany])

  const branchesForForm = useMemo(() => {
    const list = allBranches.filter((b) => !b.company_code || b.company_code === companyCode)
    return list.length > 0 ? list : [{ code: "00", name: "สำนักงานใหญ่" }]
  }, [allBranches, companyCode])

  const clearFieldError = useCallback((field: string) => {
    setErrorFields((prev) => {
      if (!prev.has(field)) return prev
      const next = new Set(prev)
      next.delete(field)
      return next
    })
  }, [])

  const { beforeVat, vatAmount, totalAmount } = useMemo(() => {
    const rawSum = items.reduce((acc, ln) => (ln.status === "I" ? acc : acc + (Number(ln.amount) || 0)), 0)
    const wa03 = Math.round(rawSum * 100) / 100
    if (vatFlag !== "Y" || vatRate <= 0) {
      return { beforeVat: wa03, vatAmount: 0, totalAmount: wa03 }
    }
    if (vatCalcType === "I") {
      const bv = Math.round((wa03 / (1 + vatRate / 100)) * 100) / 100
      const va = Math.round((wa03 - bv) * 100) / 100
      return { beforeVat: bv, vatAmount: va, totalAmount: wa03 }
    }
    const va = Math.round(wa03 * (vatRate / 100) * 100) / 100
    return { beforeVat: wa03, vatAmount: va, totalAmount: Math.round((wa03 + va) * 100) / 100 }
  }, [items, vatFlag, vatRate, vatCalcType])

  const allocatedAmount = useMemo(
    () =>
      Math.round(
        settlements.reduce((acc, s) => (s.status === "I" ? acc : acc + (Number(s.allocated_amount) || 0)), 0) * 100
      ) / 100,
    [settlements]
  )
  const unallocatedAmount = useMemo(
    () => Math.max(0, Math.round((totalAmount - allocatedAmount) * 100) / 100),
    [totalAmount, allocatedAmount]
  )

  useEffect(() => {
    const loadMaster = async () => {
      try {
        const res = await fetch(`${API_PREFIX}/options?company_code=99&branch_code=00`)
        if (res.ok) {
          const d = await res.json()
          if (Array.isArray(d.companies) && d.companies.length > 0) setCompanies(d.companies)
          if (Array.isArray(d.branches) && d.branches.length > 0) setAllBranches(d.branches)
          if (Array.isArray(d.departments) && d.departments.length > 0) setDepartments(d.departments)
          if (Array.isArray(d.warehouses) && d.warehouses.length > 0) setWarehouses(d.warehouses)
          if (Array.isArray(d.colors)) setColors(d.colors)
          if (Array.isArray(d.salesmen)) setSalesmen(d.salesmen)
          if (typeof d.default_vat_rate === "number") setDefaultVatRate(d.default_vat_rate)
        }
      } catch {
        // ใช้ค่าเริ่มต้นเมื่อระบบกำลังเชื่อมต่อ
      }
    }
    loadMaster()
  }, [])

  const fetchDocuments = useCallback(
    async (resetPage = true) => {
      setLoadingList(true)
      setListError("")
      try {
        const qs = new URLSearchParams({
          company_code: filterCompany,
          branch_code: filterBranch,
        })
        if (filterDepartment && filterDepartment !== "ALL") qs.set("department_code", filterDepartment)
        if (filterDocType === "15" || filterDocType === "13") {
          qs.set("doc_group", filterDocType)
        } else if (filterDocType && filterDocType !== "ALL") {
          qs.set("doc_code", filterDocType)
        }
        if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
        if (dateTo.trim()) qs.set("date_to", dateTo.trim())
        if (filterStatus && filterStatus !== "ALL") qs.set("status_filter", filterStatus)
        if (searchQuery.trim()) qs.set("q", searchQuery.trim())

        const res = await fetch(`${API_PREFIX}/documents?${qs.toString()}`)
        const data = await res.json()
        if (!res.ok) {
          setListError(data?.detail || "ไม่สามารถโหลดรายการเอกสารได้")
          return
        }
        setDocuments(Array.isArray(data.records) ? data.records : [])
        if (data.summary) setSummaryStats(data.summary)
        if (resetPage) setCurrentPage(1)
      } catch {
        setListError("ไม่สามารถเชื่อมต่อระบบฐานข้อมูลได้ กรุณาลองใหม่อีกครั้ง")
      } finally {
        setLoadingList(false)
      }
    },
    [filterCompany, filterBranch, filterDepartment, filterDocType, dateFrom, dateTo, filterStatus, searchQuery]
  )

  useEffect(() => {
    fetchDocuments(true)
  }, [fetchDocuments])

  const loadFormLookups = useCallback(async (cmp: string, brn: string, whs: string, cType: string) => {
    try {
      const [pRes, refRes, prdRes, chRes, invRes] = await Promise.all([
        fetch(`${API_PREFIX}/lookups/parties?company_code=${cmp}&customer_type=${cType}&limit=250`),
        fetch(`${API_PREFIX}/lookups/parties?company_code=${cmp}&customer_type=2&limit=250`),
        fetch(`${API_PREFIX}/lookups/products?company_code=${cmp}&warehouse_code=${whs}&limit=250`),
        fetch(`${API_PREFIX}/lookups/chassis?company_code=${cmp}&branch_code=${brn}&limit=150`),
        fetch(`${API_PREFIX}/lookups/open-invoices?company_code=${cmp}&branch_code=${brn}&include_settled=true&limit=200`),
      ])
      if (pRes.ok) setParties((await pRes.json()).records || [])
      if (refRes.ok) setReferParties((await refRes.json()).records || [])
      if (prdRes.ok) setProducts((await prdRes.json()).records || [])
      if (chRes.ok) setChassisList((await chRes.json()).records || [])
      if (invRes.ok) setRefInvoices((await invRes.json()).records || [])
    } catch {
      // ทำงานต่อได้ตามปกติ
    }
  }, [])

  useEffect(() => {
    if (screen === "FORM") {
      loadFormLookups(companyCode, branchCode, warehouseCode, customerType)
    }
  }, [screen, companyCode, branchCode, warehouseCode, customerType, loadFormLookups])

  const refreshNextDocNo = useCallback(async (cmp: string, brn: string, dDate: string) => {
    if (!dDate.trim()) return
    try {
      const qs = new URLSearchParams({ company_code: cmp, branch_code: brn, doc_date: dDate })
      const res = await fetch(`${API_PREFIX}/next-doc-no?${qs.toString()}`)
      if (res.ok) {
        const d = await res.json()
        if (d.next_doc_no) setDocNo(d.next_doc_no)
        if (d.gl_period) setGlPeriod(d.gl_period)
      }
    } catch {
      // ข้ามกรณีวันที่ยังกรอกไม่ครบ
    }
  }, [])

  const loadOpenInvoicesForCustomer = useCallback(
    async (cmp: string, brn: string, cno: string, ser = "", edNo = "", edDcd = "") => {
      if (!cno.trim() && !ser.trim()) {
        setSettlements([])
        return
      }
      setLoadingSettlements(true)
      try {
        const qs = new URLSearchParams({ company_code: cmp, branch_code: brn })
        if (cno.trim()) qs.set("customer_code", cno.trim())
        if (ser.trim()) qs.set("chassis_no", ser.trim())
        if (edNo) qs.set("editing_doc_no", edNo)
        if (edDcd) qs.set("editing_doc_code", edDcd)
        const res = await fetch(`${API_PREFIX}/lookups/open-invoices?${qs.toString()}`)
        if (res.ok) {
          const rows: OpenInvoiceLookupItem[] = (await res.json()).records || []
          setSettlements(
            rows.map((r, i) => ({
              seq: i + 1,
              status: "A",
              invoice_year: r.invoice_year,
              invoice_doc_code: r.invoice_doc_code,
              invoice_no: r.invoice_no,
              invoice_seq: r.invoice_seq,
              invoice_date: r.invoice_date,
              due_date: r.due_date,
              department_code: r.department_code,
              invoice_amount: r.invoice_amount,
              open_balance: r.open_balance,
              allocated_amount: r.allocated_amount || 0,
              narration: "",
            }))
          )
        }
      } finally {
        setLoadingSettlements(false)
      }
    },
    []
  )

  const handleStartCreate = useCallback(() => {
    const today = getTodayDmy()
    const initDep = filterDepartment !== "ALL" ? filterDepartment : departments[0]?.code || "00"
    const initWhs = warehouses[0]?.code || "CEN"
    setFormMode("CREATE")
    setActiveTab("ITEMS")
    setFormError("")
    setErrorFields(new Set())
    setCompanyCode(filterCompany)
    setBranchCode(filterBranch)
    setAccfa("N")
    setDocDate(today)
    setDueDate(today)
    setGlPeriod(deriveGlPeriodFromDmy(today))
    setDocGroup("15")
    setDocAction("1")
    setDocStatus("A")
    setPrinted(false)
    setCanEditDoc(true)
    setCanCancelDoc(false)
    setLockReason("")
    setCustomerType("2")
    setCustomerCode("")
    setCustomerName("")
    setCustomerAddr1("")
    setCustomerTaxId("")
    setCustomerBranchLabel("สำนักงานใหญ่")
    setCreditDays(30)
    setReferCustomerCode("")
    setReferCustomerName("")
    setSalesmanCode("")
    setSalesmanName("")
    setDepartmentCode(initDep)
    setWarehouseCode(initWhs)
    setChassisNo("")
    setEngineNo("")
    setModelName("")
    setVatFlag("Y")
    setVatRate(defaultVatRate)
    setVatCalcType("E")
    setOriginalInvoiceTotal(0)
    setReason1("")
    setReason2("")
    setReason3("")
    setItems([createEmptyLineItem(1, filterBranch, initDep)])
    setSettlements([])
    setVatEntry(null)
    setGlEntries([])
    setScreen("FORM")
    refreshNextDocNo(filterCompany, filterBranch, today)
  }, [filterCompany, filterBranch, filterDepartment, departments, warehouses, defaultVatRate, refreshNextDocNo])

  const handleOpenDocument = useCallback(
    async (summary: Arm150DocumentSummary, targetMode: "VIEW" | "EDIT" = "VIEW") => {
      setFormError("")
      setErrorFields(new Set())
      try {
        const qs = new URLSearchParams({
          company_code: summary.company_code,
          branch_code: summary.branch_code,
          doc_code: summary.doc_code,
          year: String(summary.year),
        })
        const res = await fetch(`${API_PREFIX}/documents/${summary.doc_no}?${qs.toString()}`)
        const d: Arm150DocumentDetail = await res.json()
        if (!res.ok) {
          setListError((d as unknown as { detail?: string })?.detail || "ไม่สามารถเปิดรายละเอียดเอกสารได้")
          return
        }
        setCompanyCode(d.company_code)
        setBranchCode(d.branch_code)
        setAccfa(d.accfa || "N")
        setGlPeriod(d.gl_period)
        setDocDate(d.doc_date)
        setDueDate(d.due_date || d.doc_date)
        setDocNo(d.doc_no)
        setDocYear(d.year)
        setDocGroup(d.doc_group)
        setDocAction(d.doc_action)
        setDocStatus(d.status)
        setPrinted(d.printed)
        setCanEditDoc(d.can_edit)
        setCanCancelDoc(d.can_cancel)
        setLockReason(d.lock_reason || "")
        setCustomerType(d.customer_type || "2")
        setCustomerCode(d.customer_code)
        setCustomerName(d.customer_name)
        setCustomerAddr1(d.customer_addr1)
        setCustomerTaxId(d.customer_tax_id)
        setCustomerBranchLabel(d.customer_branch_label)
        setCreditDays(d.credit_days)
        setReferCustomerCode(d.refer_customer_code)
        setReferCustomerName(d.refer_customer_name)
        setSalesmanCode(d.salesman_code)
        setSalesmanName(d.salesman_name)
        setDepartmentCode(d.department_code)
        setWarehouseCode(d.warehouse_code)
        setChassisNo(d.chassis_no)
        setEngineNo(d.engine_no)
        setModelName(d.model_name)
        setVatFlag(d.vat_flag)
        setVatRate(d.vat_rate)
        setVatCalcType(d.vat_calc_type)
        setOriginalInvoiceTotal(d.original_invoice_total)
        setReason1(d.reason_1)
        setReason2(d.reason_2)
        setReason3(d.reason_3)
        setItems(d.items.length > 0 ? d.items : [createEmptyLineItem(1, d.branch_code, d.department_code)])
        setSettlements(d.settlements || [])
        setVatEntry(d.vat_entry)
        setGlEntries(d.gl_entries || [])
        const effMode = targetMode === "EDIT" && d.can_edit ? "EDIT" : "VIEW"
        setFormMode(effMode)
        setActiveTab("ITEMS")
        setScreen("FORM")
        if (effMode === "EDIT") {
          loadOpenInvoicesForCustomer(d.company_code, d.branch_code, d.customer_code, d.chassis_no, d.doc_no, d.doc_code)
        }
      } catch {
        setListError("เกิดข้อผิดพลาดในการดึงรายละเอียดเอกสาร")
      }
    },
    [loadOpenInvoicesForCustomer]
  )

  const handleDocDateChange = (val: string) => {
    setDocDate(val)
    const derived = deriveGlPeriodFromDmy(val)
    setGlPeriod(derived)
    if (formMode === "CREATE") {
      refreshNextDocNo(companyCode, branchCode, val)
    }
  }

  const applyPartySelection = useCallback(
    (p: PartyLookupItem, isRefer: boolean) => {
      if (isRefer) {
        setReferCustomerCode(p.code)
        setReferCustomerName(p.name)
        return
      }
      setCustomerCode(p.code)
      setCustomerName(p.name)
      setCustomerAddr1(p.addr1)
      setCustomerTaxId(p.tax_id)
      setCustomerBranchLabel(p.branch_label)
      setCreditDays(p.credit_days || 0)
      if (!referCustomerCode.trim()) {
        setReferCustomerCode(p.code)
        setReferCustomerName(p.name)
      }
      loadOpenInvoicesForCustomer(
        companyCode,
        branchCode,
        p.code,
        chassisNo,
        formMode === "EDIT" ? docNo : "",
        formMode === "EDIT" ? `${docGroup}${docAction}` : ""
      )
    },
    [companyCode, branchCode, chassisNo, docNo, docGroup, docAction, formMode, referCustomerCode, loadOpenInvoicesForCustomer]
  )

  const handleCustomerCodeChange = (val: string) => {
    setCustomerCode(val)
    const hit = parties.find((p) => p.code.toLowerCase() === val.trim().toLowerCase())
    if (hit) {
      applyPartySelection(hit, false)
    } else {
      setCustomerName("")
    }
  }

  const handleReferCustomerCodeChange = (val: string) => {
    setReferCustomerCode(val)
    const hit = referParties.find((p) => p.code.toLowerCase() === val.trim().toLowerCase())
    setReferCustomerName(hit ? hit.name : "")
  }

  const handleSalesmanCodeChange = (val: string) => {
    setSalesmanCode(val)
    const hit = salesmen.find((s) => s.code === val.trim().padStart(6, "0") || s.code === val.trim())
    setSalesmanName(hit ? hit.name : "")
  }

  const handleChassisNoChange = (val: string) => {
    setChassisNo(val)
    const hit = chassisList.find((c) => c.chassis_no.toLowerCase() === val.trim().toLowerCase())
    setEngineNo(hit ? hit.engine_no : "")
    setModelName(hit ? hit.model_name : "")
  }

  const handleUpdateLine = (idx: number, patch: Partial<Arm150LineItem>) => {
    setItems((prev) =>
      prev.map((ln, i) => {
        if (i !== idx) return ln
        const next: Arm150LineItem = { ...ln, ...patch }
        if ("product_code" in patch && patch.product_code !== undefined) {
          const hit = products.find((p) => p.product_code.toLowerCase() === patch.product_code!.trim().toLowerCase())
          if (hit) {
            next.description = hit.name.slice(0, 40)
            next.unit_major = hit.unit_major
            next.unit_minor = hit.unit_minor
            next.pack_size = hit.pack_size || 1
            if (next.unit_price_major === 0 && hit.unit_price_major > 0) {
              next.unit_price_major = hit.unit_price_major
              next.unit_price_minor = hit.unit_price_minor
            }
            if (!next.color_code && hit.default_color) next.color_code = hit.default_color
          }
        }
        if (
          "qty_major" in patch ||
          "qty_minor" in patch ||
          "unit_price_major" in patch ||
          "unit_price_minor" in patch ||
          "discount_pct" in patch
        ) {
          const cvt = Math.max(1, next.pack_size || 1)
          const up2 = next.unit_price_minor > 0 ? next.unit_price_minor : cvt > 1 ? next.unit_price_major / cvt : 0
          const gross = (next.qty_major || 0) * (next.unit_price_major || 0) + (next.qty_minor || 0) * up2
          const discMul = 1 - Math.max(0, Math.min(99.9, next.discount_pct || 0)) / 100
          next.amount = Math.round(gross * discMul * 100) / 100
        }
        return next
      })
    )
  }

  const handleAddLine = () => {
    setItems((prev) => [...prev, createEmptyLineItem(prev.length + 1, branchCode, departmentCode)])
  }

  const handleRemoveLine = (idx: number) => {
    setItems((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx).map((l, k) => ({ ...l, seq: k + 1 }))))
  }

  const handleOpenLineLookup = (idx: number, kind: Arm150LookupKind) => {
    setLookupLineIdx(idx)
    setLookupKind(kind)
  }

  const handleSelectOption = (kind: Arm150LookupKind, opt: LookupOption) => {
    if (kind === "SALESMAN") {
      setSalesmanCode(opt.code)
      setSalesmanName(opt.name)
    } else if (kind === "DEPARTMENT") {
      setDepartmentCode(opt.code)
    } else if (kind === "WAREHOUSE") {
      setWarehouseCode(opt.code)
    } else if (kind === "COLOR_CODE" || kind === "COLOR_NAME") {
      handleUpdateLine(lookupLineIdx, { color_code: opt.code, color_name: opt.name })
    }
  }

  const handleSelectProduct = (p: ProductLookupItem) => {
    handleUpdateLine(lookupLineIdx, {
      product_code: p.product_code,
      description: p.name.slice(0, 40),
      unit_major: p.unit_major,
      unit_minor: p.unit_minor,
      pack_size: p.pack_size || 1,
      unit_price_major: p.unit_price_major,
      unit_price_minor: p.unit_price_minor,
      color_code: p.default_color || items[lookupLineIdx]?.color_code || "",
    })
  }

  const handleSelectChassis = (c: ChassisLookupItem) => {
    setChassisNo(c.chassis_no)
    setEngineNo(c.engine_no)
    setModelName(c.model_name)
    if (c.customer_code && !customerCode.trim()) {
      const hit = parties.find((p) => p.code === c.customer_code)
      if (hit) applyPartySelection(hit, false)
      else {
        setCustomerCode(c.customer_code)
        setCustomerName(c.customer_name)
        loadOpenInvoicesForCustomer(companyCode, branchCode, c.customer_code, c.chassis_no)
      }
    } else {
      loadOpenInvoicesForCustomer(companyCode, branchCode, customerCode, c.chassis_no)
    }
  }

  const handleSelectRefInvoice = async (inv: OpenInvoiceLookupItem) => {
    if (inv.customer_code && inv.customer_code !== customerCode) {
      const hit = parties.find((p) => p.code === inv.customer_code)
      if (hit) applyPartySelection(hit, false)
      else {
        setCustomerCode(inv.customer_code)
        setCustomerName(inv.customer_name)
      }
    }
    setOriginalInvoiceTotal(inv.invoice_amount)
    if (inv.chassis_no) setChassisNo(inv.chassis_no)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        invoice_doc_code: inv.invoice_doc_code,
        invoice_no: inv.invoice_no,
      })
      const res = await fetch(`${API_PREFIX}/lookups/invoice-items?${qs.toString()}`)
      if (res.ok) {
        const d = await res.json()
        if (Array.isArray(d.items) && d.items.length > 0) {
          setItems(d.items)
          if (d.original_before_vat > 0) setOriginalInvoiceTotal(d.original_before_vat)
        } else {
          setItems((prev) =>
            prev.map((ln, idx) =>
              idx === 0
                ? { ...ln, ref_invoice_no: inv.invoice_no, ref_invoice_date: inv.invoice_date, ref_invoice_amount: inv.invoice_amount }
                : ln
            )
          )
        }
      }
    } catch {
      // กรณีไม่พบรายละเอียดรายบรรทัด ยังคงผูกเลขใบกำกับเดิมให้
    }
    loadOpenInvoicesForCustomer(companyCode, branchCode, inv.customer_code || customerCode, inv.chassis_no || chassisNo)
  }

  const handleAutoAllocateSettlements = () => {
    let rem = totalAmount
    const isCn = docGroup === "15"
    setSettlements((prev) =>
      prev.map((st) => {
        if (rem <= 0) return { ...st, allocated_amount: 0 }
        const cap = isCn ? Math.max(0, st.open_balance) : rem
        const alloc = Math.round(Math.min(rem, cap) * 100) / 100
        rem = Math.round((rem - alloc) * 100) / 100
        return { ...st, allocated_amount: alloc }
      })
    )
  }

  const handleClearSettlements = () => {
    setSettlements((prev) => prev.map((st) => ({ ...st, allocated_amount: 0 })))
  }

  const handleUpdateSettlementAmount = (idx: number, val: number) => {
    setSettlements((prev) => prev.map((st, i) => (i === idx ? { ...st, allocated_amount: Math.max(0, val) } : st)))
  }

  const handleUpdateSettlementNarration = (idx: number, val: string) => {
    setSettlements((prev) => prev.map((st, i) => (i === idx ? { ...st, narration: val } : st)))
  }

  const handleSave = async () => {
    setFormError("")
    const badFields = new Set<string>()
    if (!docDate.trim()) badFields.add("doc_date")
    if (!glPeriod.trim()) badFields.add("gl_period")
    if (!customerCode.trim()) badFields.add("customer_code")
    if (!departmentCode.trim()) badFields.add("department_code")
    if (!warehouseCode.trim()) badFields.add("warehouse_code")

    if (badFields.size > 0) {
      setErrorFields(badFields)
      setFormError("กรุณากรอกข้อมูลบังคับในส่วนหัวเอกสาร (วันที่เอกสาร งวดบัญชี รหัสลูกหนี้ แผนก และคลังสินค้า) ให้ครบถ้วน")
      return
    }

    const activeLines = items.filter((l) => l.status !== "I")
    if (activeLines.length === 0 || activeLines.some((l) => !l.product_code.trim() || (l.amount || 0) <= 0)) {
      setActiveTab("ITEMS")
      setFormError("กรุณาระบุรหัสสินค้าและจำนวนเงินมากกว่า 0.00 อย่างน้อย 1 รายการ")
      return
    }

    if (allocatedAmount - totalAmount > 0.009) {
      setActiveTab("SETTLEMENTS")
      setFormError(`ยอดจัดสรรตัดใบกำกับรวม (${formatCurrency(allocatedAmount)}) เกินกว่ายอดสุทธิของเอกสาร (${formatCurrency(totalAmount)})`)
      return
    }

    setSaving(true)
    try {
      const payload = {
        accfa,
        company_code: companyCode,
        branch_code: branchCode,
        gl_period: glPeriod,
        doc_date: docDate,
        doc_group: docGroup,
        doc_action: docAction,
        customer_type: customerType,
        customer_code: customerCode.trim(),
        refer_customer_code: referCustomerCode.trim() || customerCode.trim(),
        salesman_code: salesmanCode.trim(),
        department_code: departmentCode,
        warehouse_code: warehouseCode,
        chassis_no: chassisNo.trim(),
        vat_flag: vatFlag,
        vat_rate: vatFlag === "Y" ? vatRate : 0,
        vat_calc_type: vatCalcType,
        reason_1: reason1,
        reason_2: reason2,
        reason_3: reason3,
        original_invoice_total: originalInvoiceTotal,
        items,
        settlements: settlements.filter((s) => (s.allocated_amount || 0) > 0),
      }
      const url = formMode === "EDIT" ? `${API_PREFIX}/documents/${docNo}` : `${API_PREFIX}/documents`
      const method = formMode === "EDIT" ? "PUT" : "POST"
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        const msg: string = data?.detail || "ไม่สามารถบันทึกเอกสารได้ กรุณาตรวจสอบข้อมูลอีกครั้ง"
        const nextErr = new Set<string>()
        if (msg.includes("งวดบัญชี")) nextErr.add("gl_period")
        if (msg.includes("วันที่เอกสาร") || msg.includes("ปิดการบันทึก")) nextErr.add("doc_date")
        if (msg.includes("รหัสลูกหนี้")) nextErr.add("customer_code")
        if (msg.includes("ลูกค้าอ้างอิง")) nextErr.add("refer_customer_code")
        if (msg.includes("พนักงานขาย")) nextErr.add("salesman_code")
        if (msg.includes("ตัวถัง")) nextErr.add("chassis_no")
        setErrorFields(nextErr)
        setFormError(msg)
        return
      }
      setSuccessBanner(data.message || "บันทึกข้อมูลเรียบร้อยแล้ว")
      const savedDoc: Arm150DocumentDetail = data.document
      if (savedDoc) {
        await handleOpenDocument(savedDoc, "VIEW")
        setPrintDoc(savedDoc)
      }
      fetchDocuments(false)
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อขณะบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmCancel = async (reason: string) => {
    if (!cancelTarget) return
    setCancelling(true)
    try {
      const res = await fetch(`${API_PREFIX}/documents/${cancelTarget.docNo}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: cancelTarget.companyCode,
          branch_code: cancelTarget.branchCode,
          doc_code: cancelTarget.docCode,
          year: cancelTarget.year,
          reason,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        const msg = data?.detail || "ไม่สามารถยกเลิกเอกสารได้"
        if (screen === "FORM") setFormError(msg)
        else setListError(msg)
        setCancelTarget(null)
        return
      }
      setSuccessBanner(data.message || "ยกเลิกเอกสารเรียบร้อยแล้ว")
      setCancelTarget(null)
      if (screen === "FORM" && data.document) {
        await handleOpenDocument(data.document, "VIEW")
      }
      fetchDocuments(false)
    } catch {
      setFormError("เกิดข้อผิดพลาดขณะยกเลิกเอกสาร")
    } finally {
      setCancelling(false)
    }
  }

  const handleOpenPrintSummary = async (summary: Arm150DocumentSummary) => {
    try {
      const qs = new URLSearchParams({
        company_code: summary.company_code,
        branch_code: summary.branch_code,
        doc_code: summary.doc_code,
        year: String(summary.year),
      })
      const res = await fetch(`${API_PREFIX}/documents/${summary.doc_no}?${qs.toString()}`)
      if (res.ok) {
        setPrintDoc(await res.json())
      }
    } catch {
      setListError("ไม่สามารถโหลดข้อมูลสำหรับพิมพ์ได้")
    }
  }

  const handleMarkPrinted = async () => {
    if (!printDoc) return
    try {
      const qs = new URLSearchParams({
        company_code: printDoc.company_code,
        branch_code: printDoc.branch_code,
        doc_code: printDoc.doc_code,
        year: String(printDoc.year),
        mark_printed: "true",
      })
      const res = await fetch(`${API_PREFIX}/documents/${printDoc.doc_no}/reprint?${qs.toString()}`, { method: "POST" })
      if (res.ok) {
        setPrinted(true)
        fetchDocuments(false)
      }
    } catch {
      // ดำเนินการสั่งพิมพ์ต่อได้
    }
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (screen === "FORM") setScreen("LIST")
        else router.push("/")
      } else if (e.key === "F5" && screen === "LIST") {
        e.preventDefault()
        fetchDocuments(false)
      } else if (e.key === "F6" && screen === "LIST") {
        e.preventDefault()
        handleStartCreate()
      } else if (e.key === "F2" && screen === "FORM" && !isReadOnly) {
        e.preventDefault()
        setLookupKind(activeTab === "ITEMS" ? "PRODUCT_CODE" : "CUSTOMER")
      } else if (e.key === "F4" && screen === "FORM" && !isReadOnly) {
        e.preventDefault()
        setLookupKind(activeTab === "ITEMS" ? "PRODUCT_NAME" : "REF_INVOICE")
      } else if (e.key === "F8" && screen === "FORM") {
        e.preventDefault()
        if (formMode !== "CREATE" && docNo) {
          handleOpenPrintSummary({
            year: docYear,
            company_code: companyCode,
            branch_code: branchCode,
            department_code: departmentCode,
            doc_code: `${docGroup}${docAction}`,
            doc_group: docGroup,
            doc_action: docAction,
            doc_type_desc: "",
            doc_no: docNo,
            doc_date: docDate,
            idt_ymd: 0,
            status: docStatus,
            customer_code: customerCode,
            customer_name: customerName,
            refer_customer_code: referCustomerCode,
            warehouse_code: warehouseCode,
            chassis_no: chassisNo,
            ref_invoice_no: "",
            ref_invoice_date: "",
            reason_1: reason1,
            line_count: items.length,
            before_vat: beforeVat,
            vat_amount: vatAmount,
            total_amount: totalAmount,
            allocated_amount: allocatedAmount,
            printed,
            can_edit: canEditDoc,
            can_cancel: canCancelDoc,
            lock_reason: lockReason,
          })
        } else {
          setLookupKind("RETRIEVE_DOC")
        }
      } else if (e.key === "F10" && screen === "FORM" && !isReadOnly && !saving) {
        e.preventDefault()
        handleSave()
      } else if (e.key === "F12" && screen === "FORM") {
        e.preventDefault()
        setScreen("LIST")
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  })

  const totalPages = Math.max(1, Math.ceil(documents.length / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const pagedDocs = documents.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const selectCls =
    "h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-rose-500"

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] pb-16 space-y-3">
      {successBanner && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>{successBanner}</span>
          </div>
          <button type="button" onClick={() => setSuccessBanner("")} className="text-[11px] underline">
            รับทราบ
          </button>
        </div>
      )}

      {screen === "LIST" ? (
        <>
          {/* การ์ดหัวหน้าจอ — ภาษาไทยล้วน ไม่มีรหัสโปรแกรม ไม่มีปุ่มคำสั่งด้านบน */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-600">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                  บันทึกใบลดหนี้และใบเพิ่มหนี้ตามใบกำกับภาษี
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  ทั้งหมด <strong className="text-slate-800 dark:text-slate-200">{summaryStats.total_count}</strong> รายการ
                  {" • "}ใบลดหนี้ <strong className="text-rose-600">{summaryStats.cn_count}</strong> ใบ
                  {" • "}ใบเพิ่มหนี้ <strong className="text-indigo-600">{summaryStats.dn_count}</strong> ใบ
                  {" • "}ยอดรวมสุทธิ{" "}
                  <strong className="font-mono text-slate-900 dark:text-slate-100">
                    {formatCurrency(summaryStats.net_amount)}
                  </strong>{" "}
                  บาท
                </p>
              </div>
            </div>
          </div>

          {/* การ์ดตัวกรองรายการ */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-3.5 space-y-2.5">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
              <div className="md:col-span-3 flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">บริษัท</span>
                <select
                  value={filterCompany}
                  onChange={(e) => setFilterCompany(e.target.value)}
                  className={cn(selectCls, "w-full")}
                >
                  {companies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3 flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">สาขา</span>
                <select
                  value={filterBranch}
                  onChange={(e) => setFilterBranch(e.target.value)}
                  className={cn(selectCls, "w-full")}
                >
                  {branchesForFilter.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3 flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">แผนก</span>
                <select
                  value={filterDepartment}
                  onChange={(e) => setFilterDepartment(e.target.value)}
                  className={cn(selectCls, "w-full")}
                >
                  <option value="ALL">ทุกแผนก</option>
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3 flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">ประเภท</span>
                <select
                  value={filterDocType}
                  onChange={(e) => setFilterDocType(e.target.value)}
                  className={cn(selectCls, "w-full")}
                >
                  <option value="ALL">ทุกประเภทเอกสาร</option>
                  <option value="15">เฉพาะใบลดหนี้ทั้งหมด</option>
                  <option value="13">เฉพาะใบเพิ่มหนี้ทั้งหมด</option>
                  <option value="151">ใบลดหนี้ - ปรับปรุงราคาสินค้า</option>
                  <option value="153">ใบลดหนี้ - รับคืนสินค้าเข้าคลัง</option>
                  <option value="154">ใบลดหนี้ - ยกเลิกใบกำกับภาษี/ใบส่งของ</option>
                  <option value="131">ใบเพิ่มหนี้ - ปรับปรุงราคาสินค้า</option>
                  <option value="133">ใบเพิ่มหนี้ - ปรับเพิ่มรายการสินค้า</option>
                  <option value="134">ใบเพิ่มหนี้ - อ้างอิงยกเลิกใบส่งของ</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
              <div className="md:col-span-5 flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">ช่วงระหว่างวันที่</span>
                <AS400DatePicker value={dateFrom} onChange={setDateFrom} className="h-8 text-xs" />
                <span className="text-xs text-slate-500 shrink-0">ถึง</span>
                <AS400DatePicker value={dateTo} onChange={setDateTo} className="h-8 text-xs" />
              </div>

              <div className="md:col-span-2 flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">สถานะ</span>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className={cn(selectCls, "w-full")}
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="A">ปกติ</option>
                  <option value="I">ยกเลิก</option>
                </select>
              </div>

              <div className="md:col-span-5 flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">คำค้น</span>
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && fetchDocuments(true)}
                    className="h-8 pl-8 text-xs"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => fetchDocuments(true)}
                  className="h-8 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shrink-0"
                >
                  ค้นหา
                </Button>
              </div>
            </div>

            {listError && (
              <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{listError}</span>
              </div>
            )}
          </div>

          {/* ตารางรายการใบลดหนี้และใบเพิ่มหนี้ (คอลัมน์สถานะอยู่ลำดับที่ 2 ถัดจาก #) */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50 dark:bg-slate-800/80">
                  <TableRow>
                    <TableHead className="w-12 text-center text-xs font-bold">#</TableHead>
                    <TableHead className="w-20 text-center text-xs font-bold">สถานะ</TableHead>
                    <TableHead className="min-w-[180px] text-xs font-bold">ประเภทเอกสาร</TableHead>
                    <TableHead className="w-28 text-xs font-bold">เลขที่เอกสาร</TableHead>
                    <TableHead className="w-24 text-center text-xs font-bold">วันที่</TableHead>
                    <TableHead className="w-32 text-xs font-bold">ใบกำกับอ้างอิง</TableHead>
                    <TableHead className="min-w-[200px] text-xs font-bold">รหัสลูกหนี้ / ชื่อลูกหนี้</TableHead>
                    <TableHead className="w-28 text-right text-xs font-bold">ก่อนภาษี</TableHead>
                    <TableHead className="w-24 text-right text-xs font-bold">ภาษี</TableHead>
                    <TableHead className="w-32 text-right text-xs font-bold">ยอดสุทธิรวม</TableHead>
                    <TableHead className="w-36 text-center text-xs font-bold">การจัดการ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingList ? (
                    <TableRow>
                      <TableCell colSpan={11} className="py-12 text-center text-xs text-slate-500">
                        กำลังโหลดข้อมูลรายการใบลดหนี้และใบเพิ่มหนี้...
                      </TableCell>
                    </TableRow>
                  ) : pagedDocs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={11} className="py-12 text-center text-xs text-slate-500">
                        ไม่พบรายการใบลดหนี้หรือใบเพิ่มหนี้ตามเงื่อนไขที่ระบุ
                      </TableCell>
                    </TableRow>
                  ) : (
                    pagedDocs.map((doc, idx) => {
                      const rowNo = (safePage - 1) * PAGE_SIZE + idx + 1
                      const isCn = doc.doc_group === "15"
                      return (
                        <TableRow
                          key={`${doc.year}-${doc.doc_code}-${doc.doc_no}`}
                          onDoubleClick={() => handleOpenDocument(doc, doc.can_edit ? "EDIT" : "VIEW")}
                          className={cn(
                            "cursor-pointer hover:bg-rose-50/40 dark:hover:bg-slate-800/60",
                            doc.status === "I" && "opacity-70 bg-slate-50/60 dark:bg-slate-900/40"
                          )}
                        >
                          <TableCell className="text-center text-xs font-mono font-bold">{rowNo}</TableCell>
                          <TableCell className="text-center">
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[11px] font-bold",
                                doc.status === "I"
                                  ? "border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"
                                  : "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                              )}
                            >
                              {doc.status === "I" ? "ยกเลิก" : "ปกติ"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">
                            <span className={cn("font-bold", isCn ? "text-rose-700 dark:text-rose-400" : "text-indigo-700 dark:text-indigo-400")}>
                              {doc.doc_type_desc}
                            </span>
                          </TableCell>
                          <TableCell className="text-xs font-mono font-bold">{doc.doc_no}</TableCell>
                          <TableCell className="text-center text-xs font-mono">{doc.doc_date}</TableCell>
                          <TableCell className="text-xs font-mono">{doc.ref_invoice_no || "-"}</TableCell>
                          <TableCell className="text-xs">
                            <span className="font-mono font-bold">{doc.customer_code}</span> — {doc.customer_name}
                          </TableCell>
                          <TableCell className="text-right text-xs font-mono">{formatCurrency(doc.before_vat)}</TableCell>
                          <TableCell className="text-right text-xs font-mono">{formatCurrency(doc.vat_amount)}</TableCell>
                          <TableCell
                            className={cn(
                              "text-right text-xs font-mono font-bold",
                              isCn ? "text-rose-700 dark:text-rose-400" : "text-indigo-700 dark:text-indigo-400"
                            )}
                          >
                            {formatCurrency(doc.total_amount)}
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="flex items-center justify-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                title="ดูรายละเอียด"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleOpenDocument(doc, "VIEW")
                                }}
                                className="h-7 w-7 p-0 text-slate-600 hover:bg-slate-100"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </Button>
                              {doc.can_edit && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  title="แก้ไขเอกสาร"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleOpenDocument(doc, "EDIT")
                                  }}
                                  className="h-7 w-7 p-0 text-blue-600 hover:bg-blue-50"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </Button>
                              )}
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                title="พิมพ์ใบลดหนี้/เพิ่มหนี้"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleOpenPrintSummary(doc)
                                }}
                                className="h-7 w-7 p-0 text-emerald-600 hover:bg-emerald-50"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </Button>
                              {doc.can_cancel && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  title="ยกเลิกเอกสาร"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setCancelTarget({
                                      docNo: doc.doc_no,
                                      docCode: doc.doc_code,
                                      year: doc.year,
                                      companyCode: doc.company_code,
                                      branchCode: doc.branch_code,
                                      docTypeDesc: doc.doc_type_desc,
                                      customerName: `${doc.customer_code} — ${doc.customer_name}`,
                                      totalAmount: doc.total_amount,
                                    })
                                  }}
                                  className="h-7 w-7 p-0 text-rose-600 hover:bg-rose-50"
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

            <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-4 py-2 text-xs">
              <div className="text-slate-600 dark:text-slate-400">
                ทั้งหมด <strong>{documents.length}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว) • ยอดรวมสุทธิ{" "}
                <strong className="font-mono">{formatCurrency(summaryStats.net_amount)}</strong> บาท
              </div>
              <div className="flex items-center gap-1.5">
                <span>
                  หน้า <strong>{safePage}</strong> / {totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="h-7 w-7 p-0"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="h-7 w-7 p-0"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </>
      ) : (

        <>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm px-4 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-600">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <h1 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  {formMode === "CREATE"
                    ? "ออกเอกสารใบลดหนี้ / ใบเพิ่มหนี้ใหม่"
                    : formMode === "EDIT"
                      ? `แก้ไขเอกสารเลขที่ ${docNo}`
                      : `รายละเอียดเอกสารเลขที่ ${docNo}`}
                </h1>
                <p className="text-[11px] text-slate-500">
                  คีย์ลัด: ค้นหารหัส (F2) • ค้นหาชื่อ/ใบกำกับ (F4) • พิมพ์/ดึงเอกสาร (F8) • บันทึก (F10) • ย้อนกลับ (F12)
                </p>
              </div>
            </div>
          </div>

          <Arm150HeaderCard
            formMode={formMode}
            isReadOnly={isReadOnly}
            docStatus={docStatus}
            printed={printed}
            lockReason={lockReason}
            formError={formError}
            errorFields={errorFields}
            clearFieldError={clearFieldError}
            companies={companies}
            branches={branchesForForm}
            departments={departments}
            warehouses={warehouses}
            companyCode={companyCode}
            setCompanyCode={setCompanyCode}
            branchCode={branchCode}
            setBranchCode={setBranchCode}
            accfa={accfa}
            setAccfa={setAccfa}
            glPeriod={glPeriod}
            setGlPeriod={setGlPeriod}
            docDate={docDate}
            onDocDateChange={handleDocDateChange}
            dueDate={dueDate}
            docNo={docNo}
            docGroup={docGroup}
            setDocGroup={setDocGroup}
            docAction={docAction}
            setDocAction={setDocAction}
            customerType={customerType}
            setCustomerType={setCustomerType}
            customerCode={customerCode}
            onCustomerCodeChange={handleCustomerCodeChange}
            customerName={customerName}
            customerAddr1={customerAddr1}
            customerTaxId={customerTaxId}
            customerBranchLabel={customerBranchLabel}
            creditDays={creditDays}
            referCustomerCode={referCustomerCode}
            onReferCustomerCodeChange={handleReferCustomerCodeChange}
            referCustomerName={referCustomerName}
            salesmanCode={salesmanCode}
            onSalesmanCodeChange={handleSalesmanCodeChange}
            salesmanName={salesmanName}
            departmentCode={departmentCode}
            setDepartmentCode={setDepartmentCode}
            warehouseCode={warehouseCode}
            setWarehouseCode={setWarehouseCode}
            chassisNo={chassisNo}
            onChassisNoChange={handleChassisNoChange}
            engineNo={engineNo}
            modelName={modelName}
            vatFlag={vatFlag}
            setVatFlag={setVatFlag}
            vatRate={vatRate}
            setVatRate={setVatRate}
            vatCalcType={vatCalcType}
            setVatCalcType={setVatCalcType}
            originalInvoiceTotal={originalInvoiceTotal}
            setOriginalInvoiceTotal={setOriginalInvoiceTotal}
            reason1={reason1}
            setReason1={setReason1}
            reason2={reason2}
            setReason2={setReason2}
            reason3={reason3}
            setReason3={setReason3}
            onOpenLookup={(k) => setLookupKind(k)}
          />

          <Arm150DetailTabs
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            isReadOnly={isReadOnly}
            docGroup={docGroup}
            docAction={docAction}
            vatFlag={vatFlag}
            vatRate={vatRate}
            vatCalcType={vatCalcType}
            originalInvoiceTotal={originalInvoiceTotal}
            items={items}
            onAddLine={handleAddLine}
            onRemoveLine={handleRemoveLine}
            onUpdateLine={handleUpdateLine}
            onOpenLineLookup={handleOpenLineLookup}
            settlements={settlements}
            loadingSettlements={loadingSettlements}
            onReloadSettlements={() =>
              loadOpenInvoicesForCustomer(
                companyCode,
                branchCode,
                customerCode,
                chassisNo,
                formMode === "EDIT" ? docNo : "",
                formMode === "EDIT" ? `${docGroup}${docAction}` : ""
              )
            }
            onAutoAllocateSettlements={handleAutoAllocateSettlements}
            onClearSettlements={handleClearSettlements}
            onUpdateSettlementAmount={handleUpdateSettlementAmount}
            onUpdateSettlementNarration={handleUpdateSettlementNarration}
            beforeVat={beforeVat}
            vatAmount={vatAmount}
            totalAmount={totalAmount}
            allocatedAmount={allocatedAmount}
            unallocatedAmount={unallocatedAmount}
            vatEntry={vatEntry}
            glEntries={glEntries}
          />
        </>
      )}

      {/* แถบปุ่มคำสั่งแถวเดียวติดขอบล่างสุด — ปุ่มออก (F3) อยู่ขวาสุดเสมอ */}
      <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur px-4 py-2 shadow-lg">
        <div className="mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-600 dark:text-slate-400">
            {screen === "LIST" ? (
              <span>ดับเบิลคลิกแถวในตารางเพื่อเปิดดูรายละเอียด แก้ไข ตัดยอดใบกำกับ หรือพิมพ์เอกสาร</span>
            ) : (
              <span>
                ยอดสุทธิเอกสาร:{" "}
                <strong className="font-mono text-rose-700 dark:text-rose-400">{formatCurrency(totalAmount)}</strong> บาท
                {" • "}จัดสรรตัดใบกำกับ:{" "}
                <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(allocatedAmount)}
                </strong>{" "}
                บาท
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {screen === "LIST" ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fetchDocuments(false)}
                  className="h-8 text-xs font-bold"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1" />
                  รีเฟรช (F5)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleStartCreate}
                  className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  ออกใบลดหนี้/เพิ่มหนี้ (F6)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => router.push("/")}
                  className="h-8 text-xs font-bold"
                >
                  ออก (F3)
                </Button>
              </>
            ) : (
              <>
                {formMode === "VIEW" && canEditDoc && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setFormMode("EDIT")
                      loadOpenInvoicesForCustomer(
                        companyCode,
                        branchCode,
                        customerCode,
                        chassisNo,
                        docNo,
                        `${docGroup}${docAction}`
                      )
                    }}
                    className="h-8 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                  >
                    <Edit3 className="w-3.5 h-3.5 mr-1" />
                    แก้ไขเอกสาร
                  </Button>
                )}

                {!isReadOnly && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={saving}
                    onClick={handleSave}
                    className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                  >
                    <Check className="w-3.5 h-3.5 mr-1" />
                    {saving ? "กำลังบันทึก..." : "บันทึกเอกสาร (F10)"}
                  </Button>
                )}

                {formMode !== "CREATE" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      handleOpenPrintSummary({
                        year: docYear,
                        company_code: companyCode,
                        branch_code: branchCode,
                        department_code: departmentCode,
                        doc_code: `${docGroup}${docAction}`,
                        doc_group: docGroup,
                        doc_action: docAction,
                        doc_type_desc: "",
                        doc_no: docNo,
                        doc_date: docDate,
                        idt_ymd: 0,
                        status: docStatus,
                        customer_code: customerCode,
                        customer_name: customerName,
                        refer_customer_code: referCustomerCode,
                        warehouse_code: warehouseCode,
                        chassis_no: chassisNo,
                        ref_invoice_no: "",
                        ref_invoice_date: "",
                        reason_1: reason1,
                        line_count: items.length,
                        before_vat: beforeVat,
                        vat_amount: vatAmount,
                        total_amount: totalAmount,
                        allocated_amount: allocatedAmount,
                        printed,
                        can_edit: canEditDoc,
                        can_cancel: canCancelDoc,
                        lock_reason: lockReason,
                      })
                    }
                    className="h-8 text-xs font-bold border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                  >
                    <Printer className="w-3.5 h-3.5 mr-1" />
                    พิมพ์เอกสาร (F8)
                  </Button>
                )}

                {formMode !== "CREATE" && canCancelDoc && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setCancelTarget({
                        docNo,
                        docCode: `${docGroup}${docAction}`,
                        year: docYear,
                        companyCode,
                        branchCode,
                        docTypeDesc: docGroup === "15" ? "ใบลดหนี้" : "ใบเพิ่มหนี้",
                        customerName: `${customerCode} — ${customerName}`,
                        totalAmount,
                      })
                    }
                    className="h-8 text-xs font-bold border-rose-300 text-rose-700 hover:bg-rose-50"
                  >
                    <XCircle className="w-3.5 h-3.5 mr-1" />
                    ยกเลิกเอกสาร
                  </Button>
                )}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setScreen("LIST")}
                  className="h-8 text-xs font-bold"
                >
                  <ArrowLeft className="w-3.5 h-3.5 mr-1" />
                  ย้อนกลับรายการ (F12)
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setScreen("LIST")}
                  className="h-8 text-xs font-bold"
                >
                  ออก (F3)
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      <Arm150LookupModal
        open={lookupKind !== null}
        kind={lookupKind}
        onClose={() => setLookupKind(null)}
        parties={parties}
        referParties={referParties}
        salesmen={salesmen}
        departments={departments}
        warehouses={warehouses}
        colors={colors}
        products={products}
        chassisList={chassisList}
        refInvoices={refInvoices}
        documents={documents}
        onSelectParty={applyPartySelection}
        onSelectOption={handleSelectOption}
        onSelectProduct={handleSelectProduct}
        onSelectChassis={handleSelectChassis}
        onSelectRefInvoice={handleSelectRefInvoice}
        onSelectDocument={(d) => handleOpenDocument(d, d.can_edit ? "EDIT" : "VIEW")}
      />

      <Arm150CancelDialog
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        docNo={cancelTarget?.docNo || ""}
        docTypeDesc={cancelTarget?.docTypeDesc || ""}
        customerName={cancelTarget?.customerName || ""}
        totalAmount={cancelTarget?.totalAmount || 0}
        cancelling={cancelling}
        onConfirm={handleConfirmCancel}
      />

      <Arm150PrintModal
        open={printDoc !== null}
        onClose={() => setPrintDoc(null)}
        doc={printDoc}
        onMarkPrinted={handleMarkPrinted}
      />
    </div>
  )
}
