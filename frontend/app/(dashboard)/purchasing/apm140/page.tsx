"use client"

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ArrowLeft,
  ChevronLeft, ChevronRight, Check, XCircle,
  Printer, AlertTriangle, AlertCircle, Eye, Plus,
  Truck, PackageCheck, FileText, Trash2, Building2, Layers, Edit3, Lock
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
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { StandardGlPrintView } from "@/components/StandardGlPrintView"
import { ColorLookupModal, ColorOption } from "@/components/lookups/ColorLookupModal"
import { ChassisLookupModal, ChassisLookupItem, lookupExactChassis } from "@/components/lookups/ChassisLookupModal"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { calcLevel1FromLevel2, calcLevel2FromLevel1, effectiveCvt, normalizeDualQty } from "@/lib/unit-conversion"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"

interface GLLine {
  rc_no: number
  sq_no: number
  prefix_code: string
  account_code: string
  account_name: string
  description: string
  cheque_no?: string
  debit: number
  credit: number
  status: string
}

function formatDocNo(no: number | string | null | undefined): string {
  if (no === null || no === undefined || no === "") return ""
  const s = String(no).trim()
  if (!s) return ""
  return s.padStart(6, "0")
}

function calculateDueDate(receiptDateStr: string, days: number): string {
  if (!receiptDateStr || !days) return receiptDateStr || ""
  const parts = parseAS400Date(receiptDateStr)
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

function getCurrentMonthRange(): { from: string; to: string } {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return {
    from: `01/${mm}/${yy}`,
    to: `${dd}/${mm}/${yy}`,
  }
}

interface NonPoReceiptItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  receipt_no: number
  seq_no: number
  item_count?: number
  receipt_date: number
  receipt_date_formatted: string
  department_code: string
  dept_name?: string
  tax_invoice_no: string
  tax_invoice_date?: number
  tax_invoice_date_formatted?: string
  vendor_code: string
  vendor_name: string
  item_code: string
  item_name: string
  chassis_no: string
  color_code: string
  warehouse_code: string
  received_qty: number
  received_qty2: number
  unit_cost: number
  unit_cost2: number
  received_amount: number
  payment_type: string
  credit_term: number
  vat_flag: string
  vat_type?: string
  vat_rate: number
  vat_amount: number
  notes: string
  created_by: string
  doc_code_name?: string
  status_text?: string
  amount_before_vat?: number
  amount_after_vat?: number
  is_editable?: boolean
  is_cancellable?: boolean
  ap_status?: string
  ym_amt?: number | null
  ym_bal?: number | null
  ym_avb?: number | null
}

interface FormLineItem {
  seq_no?: number
  item_code: string
  item_name: string
  color_code: string
  chassis_no: string
  engine_no: string
  received_qty: number
  received_qty2: number
  unit_cost: number
  unit_cost2: number
  conv_qty?: number
  unit1?: string
  unit2?: string
  warehouse_code: string
  notes: string
  status?: string
}

const createDefaultBlankLine = (warehouse: string = "W00"): FormLineItem => ({
  item_code: "",
  item_name: "",
  color_code: "",
  chassis_no: "",
  engine_no: "",
  received_qty: 0,
  received_qty2: 0,
  unit_cost: 0,
  unit_cost2: 0,
  conv_qty: 1,
  unit1: "",
  unit2: "",
  warehouse_code: warehouse || "W00",
  notes: "",
  status: "A",
})

export default function APM140Page() {
  const router = useRouter()
  const defaultMonth = useMemo(() => getCurrentMonthRange(), [])

  // ─── STATE MANAGEMENT ───────────────────────────────────────────────
  const [viewMode, setViewMode] = useState<"list" | "detail">("list")
  const [detailMode, setDetailMode] = useState<"CREATE" | "EDIT" | "VIEW" | "REPRINT" | "CANCEL">("CREATE")
  const [loading, setLoading] = useState(false)
  const [receipts, setReceipts] = useState<NonPoReceiptItem[]>([])
  const [totalAmountSum, setTotalAmountSum] = useState<number>(0)
  const [selectedReceiptNo, setSelectedReceiptNo] = useState<number | null>(null)
  const [selectedReceiptItem, setSelectedReceiptItem] = useState<NonPoReceiptItem | null>(null)

  // Filters (AS/400 Gold Standard matching APM110 / APM120 / APM130)
  const [filterCompany, setFilterCompany] = useState<string>("99")
  const [filterBranch, setFilterBranch] = useState<string>("00")
  const [filterDepartment, setFilterDepartment] = useState<string>("ALL")
  const [filterDocCode, setFilterDocCode] = useState<string>("ALL")
  const [filterDateFrom, setFilterDateFrom] = useState<string>(defaultMonth.from)
  const [filterDateTo, setFilterDateTo] = useState<string>(defaultMonth.to)
  const [filterDocStatus, setFilterDocStatus] = useState<"ALL" | "A" | "I">("ALL")
  const [filterRvStatus, setFilterRvStatus] = useState<"ALL" | "EDITABLE" | "LOCKED">("ALL")
  const [filterSearch, setFilterSearch] = useState<string>("")

  // Pagination (Rule 12 Standard: 10 rows per page)
  const [page, setPage] = useState<number>(1)
  const pageSize = 10

  // Form State (Screen 2: Create / Edit / View / Reprint / Cancel Non-PO Receipt)
  const [isEditMode, setIsEditMode] = useState(false)
  const [formIsEditable, setFormIsEditable] = useState(true)
  const [formIsCancellable, setFormIsCancellable] = useState(true)
  const [formLockReason, setFormLockReason] = useState("")
  const [formCompany, setFormCompany] = useState("99")
  const [formBranch, setFormBranch] = useState("00")
  const [formDocCode, setFormDocCode] = useState("614")
  const [formReceiptNo, setFormReceiptNo] = useState<number | null>(null)
  const [nextReceiptPreview, setNextReceiptPreview] = useState<string>("")
  const [formReceiptDate, setFormReceiptDate] = useState("")
  const [formVendorCode, setFormVendorCode] = useState("")
  const [formVendorName, setFormVendorName] = useState("")
  const [formContactPerson, setFormContactPerson] = useState("")
  const [formDeptCode, setFormDeptCode] = useState("01")
  const [formTaxInvoiceNo, setFormTaxInvoiceNo] = useState("")
  const [duplicateInvoiceError, setDuplicateInvoiceError] = useState<string | null>(null)
  const [formTaxInvoiceDate, setFormTaxInvoiceDate] = useState("")
  const [formNotes, setFormNotes] = useState("")
  const [formPaymentType, setFormPaymentType] = useState("C") // C=Credit, S=Cash
  const [formCreditTerm, setFormCreditTerm] = useState(30)
  const [formDueDate, setFormDueDate] = useState("")
  const [formVatIncluded, setFormVatIncluded] = useState("E") // E=Exclude, I=Include, N=No VAT
  const [formVatType, setFormVatType] = useState("1") // 1=Normal, 2=Undue, 3=Ban
  const [formVatFlag, setFormVatFlag] = useState("Y")
  const [formVatRate, setFormVatRate] = useState(7.0)
  const [formWarehouse, setFormWarehouse] = useState("W00")
  const [formCurrencyType, setFormCurrencyType] = useState("BHT")
  const [formExchangeRate, setFormExchangeRate] = useState(1.0000)
  const [formCreatedBy, setFormCreatedBy] = useState("Admin")

  // 2-Tab Workflow & GL Distribution (AS/400 GSKGT1)
  const [formTab, setFormTab] = useState<"items" | "gl">("items")
  const [glLines, setGlLines] = useState<GLLine[]>([])
  const [hasLoadedGlFromDb, setHasLoadedGlFromDb] = useState(false)

  // Dynamic Lookups (Companies, Branches, Departments, Warehouses from BIKCDE)
  const [lookups, setLookups] = useState<{
    companies: { code: string; name_th: string }[]
    branches: { code: string; name_th: string; company_code?: string }[]
    departments: { code: string; name_th: string }[]
    warehouses: { code: string; name_th: string }[]
  }>({
    companies: [{ code: "99", name_th: "บ.ระยองอีซูซุเซลส์ จก." }],
    branches: [
      { code: "00", name_th: "สำนักงานใหญ่", company_code: "99" },
      { code: "01", name_th: "สาขาแกลง", company_code: "99" },
    ],
    departments: [
      { code: "01", name_th: "รถยนต์" },
      { code: "10", name_th: "ขาย" },
      { code: "11", name_th: "ขายรถยนต์" },
      { code: "20", name_th: "บริการ" },
      { code: "30", name_th: "อะไหล่" },
      { code: "40", name_th: "บริหาร / ทั่วไป" },
      { code: "41", name_th: "บัญชีและการเงิน" },
      { code: "77", name_th: "การตลาด" },
      { code: "90", name_th: "บริหารงานทั่วไป" },
    ],
    warehouses: [
      { code: "W00", name_th: "คลังกลางสำนักงานใหญ่" },
      { code: "GD1", name_th: "คลังรถยนต์/ทั่วไป" },
      { code: "W01", name_th: "คลังสินค้าหลัก" },
      { code: "W02", name_th: "คลังอะไหล่" },
      { code: "EXP", name_th: "ค่าใช้จ่าย" },
    ],
  })
  const [colors, setColors] = useState<ColorOption[]>([])

  useEffect(() => {
    const fetchLookups = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/purchasing/apm110/lookups`)
        if (res.ok) {
          const data = await res.json()
          if (Array.isArray(data.colors) && data.colors.length > 0) {
            setColors(data.colors)
          }
          setLookups(prev => ({
            companies: data.companies?.length
              ? data.companies.map((c: any) => ({
                code: c.code,
                name_th: c.name_th || c.name || "",
              }))
              : prev.companies,
            branches: data.branches?.length
              ? data.branches.map((b: any) => ({
                code: b.code || b.branch_code,
                name_th: b.name_th || b.name || "",
                company_code: b.company_code,
              }))
              : prev.branches,
            departments: data.departments?.length
              ? data.departments.map((d: any) => ({
                code: d.code,
                name_th: d.name_th || d.name || "",
              }))
              : prev.departments,
            warehouses: data.warehouses?.length
              ? data.warehouses.map((w: any) => ({
                code: w.code,
                name_th: w.name_th || w.name || "",
              }))
              : prev.warehouses,
          }))
        }
      } catch (e) {
        console.error("Failed to load APM140 lookups", e)
      }
    }
    fetchLookups()
  }, [])

  // Deduplicated branches filtered by selected company (matching APM130)
  const filterBranches = useMemo(() => {
    let list = lookups.branches
    if (filterCompany && filterCompany !== "ALL") {
      const filtered = list.filter(b => !b.company_code || b.company_code === filterCompany)
      if (filtered.length > 0) list = filtered
    }
    const seen = new Set<string>()
    return list.filter(b => {
      if (!b.code || seen.has(b.code)) return false
      seen.add(b.code)
      return true
    })
  }, [lookups.branches, filterCompany])

  const formBranches = useMemo(() => {
    let list = lookups.branches
    if (formCompany) {
      const filtered = list.filter(b => !b.company_code || b.company_code === formCompany)
      if (filtered.length > 0) list = filtered
    }
    const seen = new Set<string>()
    return list.filter(b => {
      if (!b.code || seen.has(b.code)) return false
      seen.add(b.code)
      return true
    })
  }, [lookups.branches, formCompany])

  // Quick Table Search inside Detail
  const [itemSearchText, setItemSearchText] = useState("")

  // Form Line Items: Initialize with 1 blank row
  const [formLines, setFormLines] = useState<FormLineItem[]>([createDefaultBlankLine("W00")])

  // Vendor Lookup Modal
  const [vendorModalOpen, setVendorModalOpen] = useState(false)
  const [vendorSearch, setVendorSearch] = useState("")
  const [vendorList, setVendorList] = useState<any[]>([])
  const [loadingVendors, setLoadingVendors] = useState(false)

  // Item Lookup Modal
  const [itemModalOpen, setItemModalOpen] = useState(false)
  const [itemSearch, setItemSearch] = useState("")
  const [itemList, setItemList] = useState<any[]>([])
  const [loadingItems, setLoadingItems] = useState(false)
  const [activeLineIndex, setActiveLineIndex] = useState<number | null>(null)

  // Color & Chassis Lookup Modals (AS/400 SCHCOL / SCHSER / SCHCSS)
  const [colorModalOpen, setColorModalOpen] = useState(false)
  const [colorModalSearch, setColorModalSearch] = useState("")
  const [chassisModalOpen, setChassisModalOpen] = useState(false)
  const [chassisModalSearch, setChassisModalSearch] = useState("")

  // Modals
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)
  const [printTab, setPrintTab] = useState<"doc" | "gl">("doc")
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "success" | "error"; text: string } | null>(null)

  // Whether inputs inside Screen 2 are editable
  const canEditFields = detailMode === "CREATE" || (detailMode === "EDIT" && formIsEditable)

  // ─── FETCH NEXT RECEIPT NO PREVIEW (BIKNB1) ─────────────────────────
  useEffect(() => {
    if (viewMode !== "detail" || detailMode !== "CREATE") return
    let cancelled = false
    const loadNextNo = async () => {
      try {
        const params = new URLSearchParams({
          company_code: formCompany || "99",
          branch_code: formBranch || "00",
          doc_code: formDocCode || "614",
          receipt_date: formReceiptDate || getTodayAS400Date(),
        })
        const res = await fetch(`${API_BASE}/api/purchasing/apm140/next-receipt-number?${params.toString()}`)
        if (res.ok && !cancelled) {
          const data = await res.json()
          if (data.success && data.next_receipt_no_formatted) {
            setNextReceiptPreview(data.next_receipt_no_formatted)
          }
        }
      } catch {
        // Ignore preview error
      }
    }
    loadNextNo()
    return () => {
      cancelled = true
    }
  }, [viewMode, detailMode, formCompany, formBranch, formDocCode, formReceiptDate])

  // ─── DATA FETCHING (BIKPT1 + BIKYM1 + BIKVM1 + BIKPM1) ──────────────
  const fetchReceipts = async (overrideFrom?: string, overrideTo?: string) => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (filterDocCode !== "ALL") params.append("doc_code", filterDocCode)
      if (filterCompany !== "ALL") params.append("company_code", filterCompany)
      if (filterBranch !== "ALL") params.append("branch_code", filterBranch)
      if (filterDepartment !== "ALL") params.append("department", filterDepartment)
      params.append("rv_status", filterRvStatus)

      const dFrom = overrideFrom !== undefined ? overrideFrom : filterDateFrom
      const dTo = overrideTo !== undefined ? overrideTo : filterDateTo
      if (dFrom) params.append("date_from", dFrom)
      if (dTo) params.append("date_to", dTo)
      if (filterSearch.trim()) params.append("search", filterSearch.trim())
      params.append("limit", "500")

      const res = await fetch(`${API_BASE}/api/purchasing/apm140/receipts?${params.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลจาก AS/400 iszdta.BIKPT1 ได้")
      const json = await res.json()
      if (json.success) {
        const list: NonPoReceiptItem[] = json.receipts || []
        setReceipts(list)
        setTotalAmountSum(json.total_amount_sum || 0)
      }
    } catch (err: any) {
      console.error(err)
      setFeedbackMsg({ type: "error", text: err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล" })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchReceipts()
  }, [filterDocCode, filterCompany, filterBranch, filterDepartment, filterRvStatus, filterDateFrom, filterDateTo])

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1)
      fetchReceipts()
    }, 350)
    return () => clearTimeout(timer)
  }, [filterSearch])

  // Reset page to 1 when search or filters change
  useEffect(() => {
    setPage(1)
  }, [filterSearch, filterDocCode, filterRvStatus])

  // Client-side Filtered Receipts & Pagination (Rule 12)
  const filteredReceipts = useMemo(() => {
    return receipts.filter(r => {
      if (filterDocStatus !== "ALL" && (r.status || "A") !== filterDocStatus) return false
      if (!filterSearch) return true
      const q = filterSearch.toLowerCase().trim()
      return (
        String(r.receipt_no).includes(q) ||
        formatDocNo(r.receipt_no).includes(q) ||
        (r.tax_invoice_no && r.tax_invoice_no.toLowerCase().includes(q)) ||
        (r.vendor_code && r.vendor_code.toLowerCase().includes(q)) ||
        (r.vendor_name && r.vendor_name.toLowerCase().includes(q)) ||
        (r.item_code && r.item_code.toLowerCase().includes(q)) ||
        (r.item_name && r.item_name.toLowerCase().includes(q)) ||
        (r.chassis_no && r.chassis_no.toLowerCase().includes(q)) ||
        (r.notes && r.notes.toLowerCase().includes(q))
      )
    })
  }, [receipts, filterSearch, filterDocStatus])

  const totalPages = Math.ceil(filteredReceipts.length / pageSize) || 1
  const paginatedReceipts = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredReceipts.slice(start, start + pageSize)
  }, [filteredReceipts, page, pageSize])

  // ─── KEYBOARD SHORTCUTS ─────────────────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        if (viewMode === "list") handleOpenCreate()
      } else if (e.key === "F2" && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        if (viewMode === "detail") {
          if (canEditFields) {
            handleOpenVendorModal()
          } else {
            setIsPrintModalOpen(true)
          }
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "detail") {
          setViewMode("list")
        } else {
          router.push("/purchasing")
        }
      } else if (e.key === "F4") {
        if (viewMode === "detail" && isEditMode && formIsCancellable && !vendorModalOpen && !itemModalOpen && !colorModalOpen && !chassisModalOpen) {
          e.preventDefault()
          setIsCancelModalOpen(true)
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "list") {
          fetchReceipts()
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "detail") {
          setViewMode("list")
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [viewMode, selectedReceiptNo, isEditMode, canEditFields, formIsCancellable, vendorModalOpen, itemModalOpen, colorModalOpen, chassisModalOpen])

  // ─── HANDLERS ───────────────────────────────────────────────────────
  const handleOpenCreate = () => {
    setIsEditMode(false)
    setDetailMode("CREATE")
    setFormIsEditable(true)
    setFormIsCancellable(false)
    setFormLockReason("")
    setFormCompany(filterCompany !== "ALL" ? filterCompany : "99")
    setFormBranch(filterBranch !== "ALL" ? filterBranch : "00")
    const initDocCode = filterDocCode !== "ALL" ? filterDocCode : "614"
    setFormDocCode(initDocCode)
    setFormReceiptNo(null)
    const todayStr = getTodayAS400Date()
    setFormReceiptDate(todayStr)
    setFormVendorCode("")
    setFormVendorName("")
    setFormContactPerson("")
    setFormNotes("")
    setFormDeptCode(filterDepartment !== "ALL" ? filterDepartment : "01")
    setFormTaxInvoiceNo("")
    setFormTaxInvoiceDate(todayStr)
    setFormPaymentType("C")
    setFormCreditTerm(30)
    setFormDueDate(calculateDueDate(todayStr, 30))
    setFormVatIncluded(initDocCode === "611" ? "I" : "E")
    setFormVatType("1")
    setFormVatFlag("Y")
    setFormVatRate(7.0)
    setFormWarehouse("W00")
    setFormCurrencyType("BHT")
    setFormExchangeRate(1.0000)
    setFormCreatedBy("Admin")
    setItemSearchText("")
    setFormLines([createDefaultBlankLine("W00")])
    setFormTab("items")
    setGlLines([])
    setHasLoadedGlFromDb(false)
    setFeedbackMsg(null)
    setViewMode("detail")
  }

  const handleOpenDetail = async (
    receipt: NonPoReceiptItem,
    forcedMode?: "EDIT" | "VIEW" | "REPRINT" | "CANCEL"
  ) => {
    setSelectedReceiptNo(receipt.receipt_no)
    setSelectedReceiptItem(receipt)
    setIsEditMode(true)
    setFeedbackMsg(null)

    const targetMode =
      forcedMode ||
      (receipt.is_editable !== false && receipt.status === "A"
        ? "EDIT"
        : "VIEW")
    setDetailMode(targetMode)
    setLoading(true)

    try {
      const docParam = receipt.doc_code ? `&doc_code=${encodeURIComponent(receipt.doc_code)}` : ""
      const brnParam = receipt.branch_code ? `&branch_code=${encodeURIComponent(receipt.branch_code)}` : ""
      const res = await fetch(
        `${API_BASE}/api/purchasing/apm140/receipts/${receipt.receipt_no}?company_code=${receipt.company_code || "99"}${docParam}${brnParam}`
      )
      if (res.ok) {
        const json = await res.json()
        if (json.success && json.receipt) {
          const rec = json.receipt
          setFormCompany(rec.company_code || receipt.company_code || "99")
          setFormBranch(rec.branch_code || receipt.branch_code || "00")
          setFormDocCode(rec.doc_code || receipt.doc_code || "614")
          setFormReceiptNo(rec.receipt_no)
          setFormReceiptDate(rec.receipt_date_formatted || receipt.receipt_date_formatted || "")
          setFormVendorCode(rec.vendor_code || "")
          setFormVendorName(rec.vendor_name || "")
          setFormContactPerson(rec.contact_person || "")
          setFormNotes(rec.notes || "")
          setFormDeptCode(rec.department_code || "01")
          setFormWarehouse(rec.warehouse_code || "W00")
          setFormTaxInvoiceNo(rec.tax_invoice_no && rec.tax_invoice_no !== "-" ? rec.tax_invoice_no : "")
          setFormTaxInvoiceDate(rec.tax_invoice_date_formatted || rec.receipt_date_formatted || "")
          setFormPaymentType(rec.payment_type || "C")
          const term = Number(rec.credit_term) || 0
          setFormCreditTerm(term)
          setFormDueDate(rec.due_date_formatted || calculateDueDate(rec.receipt_date_formatted, term))
          setFormCurrencyType(rec.currency_type || "BHT")
          setFormExchangeRate(Number(rec.exchange_rate) || 1.0000)
          setFormVatFlag(rec.vat_flag || "Y")
          setFormVatType(rec.vat_type || "1")
          setFormVatIncluded(rec.vat_included || (rec.vat_flag === "N" ? "N" : "E"))
          setFormVatRate(Number(rec.vat_rate) || 7.0)
          setFormCreatedBy(rec.created_by || "Admin")
          setFormIsEditable(Boolean(rec.is_editable))
          setFormIsCancellable(Boolean(rec.is_cancellable))
          setFormLockReason(rec.lock_reason || "")

          if (!rec.is_editable && targetMode === "EDIT") {
            setDetailMode("VIEW")
          }

          setItemSearchText("")
          setFormLines(
            (rec.items || []).map((it: any) => ({
              seq_no: it.seq_no,
              item_code: it.item_code || "",
              item_name: it.item_name || "",
              color_code: it.color_code || "",
              chassis_no: it.chassis_no || "",
              engine_no: it.engine_no || "",
              received_qty: Number(it.received_qty ?? 0),
              received_qty2: Number(it.received_qty2) || 0,
              unit_cost: Number(it.unit_cost) || 0,
              unit_cost2: Number(it.unit_cost2) || 0,
              conv_qty: effectiveCvt(it.conv_qty),
              unit1: it.unit1 || "",
              unit2: it.unit2 || "",
              warehouse_code: it.warehouse_code || rec.warehouse_code || "W00",
              notes: it.notes || "",
              status: it.status === "I" ? "I" : "A",
            }))
          )
          if (Array.isArray(rec.gl_entries) && rec.gl_entries.length > 0) {
            setGlLines(
              rec.gl_entries.map((g: any, idx: number) => {
                const rawPfx = String(g.prefix_code || "").trim()
                const formattedPfx =
                  rawPfx.length === 4 && !rawPfx.includes("-")
                    ? `${rawPfx.slice(0, 2)}-${rawPfx.slice(2, 4)}`
                    : rawPfx || `${rec.branch_code || "00"}-${rec.department_code || "01"}`
                return {
                  rc_no: g.rc_no || g.seq || idx + 1,
                  sq_no: g.sq_no || 1,
                  prefix_code: formattedPfx,
                  account_code: g.account_code || "1-1-20-00",
                  account_name: g.account_name || g.description || "",
                  description: g.description || "",
                  debit: Number(g.debit) || 0,
                  credit: Number(g.credit) || 0,
                  status: g.status || "ปกติ",
                }
              })
            )
            setHasLoadedGlFromDb(true)
          } else {
            setHasLoadedGlFromDb(false)
          }
        }
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
      setFormTab("items")
      setViewMode("detail")
    }
  }

  const handleAddLine = () => {
    if (!canEditFields) return
    setHasLoadedGlFromDb(false)
    setFormLines(prev => [...prev, createDefaultBlankLine(formWarehouse)])
  }

  const handleRemoveLine = (index: number) => {
    if (!canEditFields) return
    setHasLoadedGlFromDb(false)
    setFormLines(prev => {
      const filtered = prev.filter((_, idx) => idx !== index)
      if (filtered.length === 0) {
        return [createDefaultBlankLine(formWarehouse)]
      }
      return filtered
    })
  }

  const handleLineChange = (index: number, field: keyof FormLineItem, val: any) => {
    if (!canEditFields) return
    setHasLoadedGlFromDb(false)
    setFormLines(prev => {
      const updated = [...prev]
      const next = { ...updated[index], [field]: val }
      const cvt = effectiveCvt(next.conv_qty)
      if (field === "received_qty" || field === "received_qty2") {
        next.received_qty = Math.max(0, Math.round(Number(next.received_qty) || 0))
        next.received_qty2 = cvt > 1 ? Math.max(0, Math.round(Number(next.received_qty2) || 0)) : 0
      } else if (field === "unit_cost") {
        const u1 = Math.max(0, Math.round((Number(val) || 0) * 100) / 100)
        next.unit_cost = u1
        next.unit_cost2 = calcLevel2FromLevel1(u1, cvt)
      } else if (field === "unit_cost2") {
        const u2 = cvt > 1 ? Math.max(0, Math.round((Number(val) || 0) * 1000) / 1000) : 0
        next.unit_cost2 = u2
        if (cvt > 1) {
          next.unit_cost = calcLevel1FromLevel2(u2, cvt)
        }
      }
      updated[index] = next
      return updated
    })
  }

  const handleNormalizeLineQty = (index: number) => {
    if (!canEditFields) return
    setFormLines(prev => {
      const cur = prev[index]
      if (!cur) return prev
      const cvt = effectiveCvt(cur.conv_qty)
      const norm = normalizeDualQty(cur.received_qty, cur.received_qty2, cvt)
      if (norm.qty1 === Number(cur.received_qty || 0) && norm.qty2 === Number(cur.received_qty2 || 0)) return prev
      const updated = [...prev]
      updated[index] = { ...cur, received_qty: norm.qty1, received_qty2: norm.qty2 }
      return updated
    })
  }

  const applyChassisToLine = (targetIndex: number, v: ChassisLookupItem) => {
    if (!canEditFields) return
    setHasLoadedGlFromDb(false)
    setFormLines(prev => prev.map((cur, idx) => {
      if (idx !== targetIndex) return cur
      const nextItemCode = !(cur.item_code || "").trim() && v.product_code ? v.product_code : cur.item_code
      const nextItemName = !(cur.item_code || "").trim() && v.product_code
        ? (v.product_name || v.model_name || v.product_code)
        : cur.item_name
      const nextUnitCost = !(cur.item_code || "").trim() && v.product_code && cur.unit_cost === 0 && v.unit_cost1
        ? Number(v.unit_cost1)
        : cur.unit_cost
      return {
        ...cur,
        item_code: nextItemCode,
        item_name: nextItemName,
        unit_cost: nextUnitCost,
        chassis_no: v.chassis_no,
        engine_no: v.engine_no || cur.engine_no,
        color_code: !(cur.color_code || "").trim() && v.color_code ? v.color_code : cur.color_code,
      }
    }))
  }

  // ── Vendor Lookup Modal & Auto-fill ──
  const handleOpenVendorModal = async () => {
    if (!canEditFields) return
    setVendorModalOpen(true)
    setVendorSearch(formVendorCode || "")
    setLoadingVendors(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/vendors?search=${encodeURIComponent(formVendorCode || "")}&limit=100`)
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

  // Live Search (1st character, 150ms debounce) for Vendor & Item Modals
  useEffect(() => {
    if (!vendorModalOpen) return
    const timer = setTimeout(() => { handleSearchVendors() }, 150)
    return () => clearTimeout(timer)
  }, [vendorModalOpen, vendorSearch])

  useEffect(() => {
    if (!itemModalOpen) return
    const timer = setTimeout(() => { handleSearchItems() }, 150)
    return () => clearTimeout(timer)
  }, [itemModalOpen, itemSearch])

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

  const handleSelectVendor = (v: any) => {
    setHasLoadedGlFromDb(false)
    setFormVendorCode(v.vendor_code)
    setFormVendorName(v.vendor_name_th || v.vendor_name_en || "")
    if (v.contact_person) {
      setFormContactPerson(v.contact_person)
    }
    if (v.credit_term !== undefined && v.credit_term !== null) {
      setFormCreditTerm(Number(v.credit_term) || 0)
      setFormDueDate(calculateDueDate(formReceiptDate, Number(v.credit_term) || 0))
    }
    setVendorModalOpen(false)
  }

  const handleVendorCodeBlur = async () => {
    if (!canEditFields) return
    setHasLoadedGlFromDb(false)
    const code = formVendorCode.trim()
    if (!code) {
      setFormVendorName("")
      return
    }
    try {
      const res = await fetch(
        `${API_BASE}/api/purchasing/apm110/vendor-info?vendor_code=${encodeURIComponent(code)}&company_code=${formCompany}&dept_code=${formDeptCode}`
      )
      if (res.ok) {
        const vInfo = await res.json()
        if (vInfo && (vInfo.vendor_code || vInfo.vendor_name_th)) {
          setFormVendorCode(vInfo.vendor_code || code)
          setFormVendorName(vInfo.vendor_name_th || "")
          if (vInfo.contact_person) setFormContactPerson(vInfo.contact_person)
          if (vInfo.credit_term) {
            setFormCreditTerm(vInfo.credit_term)
            setFormDueDate(calculateDueDate(formReceiptDate, vInfo.credit_term))
          }
          return
        }
      }
      const res2 = await fetch(`${API_BASE}/api/purchasing/apm110/vendors?search=${encodeURIComponent(code)}&limit=10`)
      if (res2.ok) {
        const list = await res2.json()
        const found = list?.find((v: any) => v.vendor_code?.trim() === code) || list?.[0]
        if (found) {
          setFormVendorCode(found.vendor_code)
          setFormVendorName(found.vendor_name_th || found.vendor_name_en || "")
          if (found.contact_person) setFormContactPerson(found.contact_person)
          if (found.credit_term) {
            setFormCreditTerm(found.credit_term)
            setFormDueDate(calculateDueDate(formReceiptDate, found.credit_term))
          }
          return
        }
      }
      setFormVendorName(`ผู้จำหน่าย ${code}`)
    } catch {
      setFormVendorName(`ผู้จำหน่าย ${code}`)
    }
  }

  // ── Item Lookup Modal & Auto-fill ──
  const handleOpenItemModal = async (index: number) => {
    if (!canEditFields) return
    setActiveLineIndex(index)
    setItemModalOpen(true)
    setItemSearch(formLines[index]?.item_code || "")
    setLoadingItems(true)
    try {
      const poTypeParam = formDocCode === "611" ? "&po_type=Y" : ""
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/products?search=${encodeURIComponent(formLines[index]?.item_code || "")}${poTypeParam}&limit=100`)
      if (res.ok) {
        const data = await res.json()
        setItemList(data || [])
      }
    } catch (e) {
      console.error("Failed to load products", e)
    } finally {
      setLoadingItems(false)
    }
  }

  const handleSearchItems = async () => {
    setLoadingItems(true)
    try {
      const poTypeParam = formDocCode === "611" ? "&po_type=Y" : ""
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/products?search=${encodeURIComponent(itemSearch)}${poTypeParam}&limit=100`)
      if (res.ok) {
        const data = await res.json()
        setItemList(data || [])
      }
    } catch (e) {
      console.error("Failed to load products", e)
    } finally {
      setLoadingItems(false)
    }
  }

  const handleSelectItem = (item: any) => {
    setHasLoadedGlFromDb(false)
    let targetIdx = activeLineIndex
    if (targetIdx === null || targetIdx >= formLines.length) {
      const emptyIdx = formLines.findIndex(l => !l.item_code.trim())
      targetIdx = emptyIdx >= 0 ? emptyIdx : formLines.length
    }

    const cvt = effectiveCvt(item.conv_qty)
    const c1 = Math.round((Number(item.cost1) || 0) * 100) / 100
    const c2 = cvt > 1
      ? ((item.cost2 && Number(item.cost2) > 0) ? Math.round(Number(item.cost2) * 1000) / 1000 : calcLevel2FromLevel1(c1, cvt))
      : 0

    if (targetIdx < formLines.length) {
      setFormLines(prev => prev.map((ln, idx) => {
        if (idx !== targetIdx) return ln
        const u1 = ln.unit_cost > 0 ? ln.unit_cost : c1
        const u2 = cvt > 1 ? ((ln.unit_cost2 > 0 && ln.unit_cost > 0) ? ln.unit_cost2 : calcLevel2FromLevel1(u1, cvt)) : 0
        const norm = normalizeDualQty(ln.received_qty, ln.received_qty2, cvt)
        return {
          ...ln,
          item_code: item.product_code || "",
          item_name: item.name_th || item.name_en || item.product_code || "",
          conv_qty: cvt,
          unit1: item.unit1 || "",
          unit2: item.unit2 || "",
          received_qty: norm.qty1,
          received_qty2: norm.qty2,
          unit_cost: u1,
          unit_cost2: u2,
          warehouse_code: item.default_warehouse || ln.warehouse_code,
        }
      }))
    } else {
      setFormLines(prev => [
        ...prev,
        {
          item_code: item.product_code || "",
          item_name: item.name_th || item.name_en || item.product_code || "",
          color_code: "",
          chassis_no: "",
          engine_no: "",
          conv_qty: cvt,
          unit1: item.unit1 || "",
          unit2: item.unit2 || "",
          received_qty: 0,
          received_qty2: 0,
          unit_cost: c1,
          unit_cost2: c2,
          warehouse_code: item.default_warehouse || formWarehouse || "W00",
          notes: "",
          status: "A",
        }
      ])
    }
    setItemModalOpen(false)
  }

  const handleItemCodeBlur = async (index: number) => {
    if (!canEditFields) return
    const code = formLines[index]?.item_code?.trim()
    if (!code) {
      handleLineChange(index, "item_name", "")
      return
    }
    try {
      const poTypeParam = formDocCode === "611" ? "&po_type=Y" : ""
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/products?search=${encodeURIComponent(code)}${poTypeParam}&limit=10`)
      if (res.ok) {
        const items = await res.json()
        const found = items?.find((i: any) => i.product_code?.trim().toLowerCase() === code.toLowerCase()) || items?.[0]
        if (found) {
          const cvt = effectiveCvt(found.conv_qty)
          const c1 = Math.round((Number(found.cost1) || 0) * 100) / 100
          setFormLines(prev => prev.map((ln, idx) => {
            if (idx !== index) return ln
            const u1 = ln.unit_cost > 0 ? ln.unit_cost : c1
            const u2 = cvt > 1 ? ((ln.unit_cost2 > 0 && ln.unit_cost > 0) ? ln.unit_cost2 : calcLevel2FromLevel1(u1, cvt)) : 0
            const norm = normalizeDualQty(ln.received_qty, ln.received_qty2, cvt)
            return {
              ...ln,
              item_name: found.name_th || found.product_code,
              conv_qty: cvt,
              unit1: found.unit1 || "",
              unit2: found.unit2 || "",
              received_qty: norm.qty1,
              received_qty2: norm.qty2,
              unit_cost: u1,
              unit_cost2: u2,
              warehouse_code: (!ln.warehouse_code && found.default_warehouse) ? found.default_warehouse : ln.warehouse_code,
            }
          }))
        }
      }
    } catch {
      // Keep existing name
    }
  }

  // Filter lines for quick search in table
  const displayedLines = useMemo(() => {
    if (!itemSearchText.trim()) {
      return formLines.map((line, idx) => ({ ...line, originalIndex: idx }))
    }
    const q = itemSearchText.trim().toLowerCase()
    return formLines
      .map((line, idx) => ({ ...line, originalIndex: idx }))
      .filter(line =>
        (line.item_code || "").toLowerCase().includes(q) ||
        (line.item_name || "").toLowerCase().includes(q) ||
        (line.chassis_no || "").toLowerCase().includes(q) ||
        (line.color_code || "").toLowerCase().includes(q) ||
        (line.engine_no || "").toLowerCase().includes(q) ||
        (line.notes || "").toLowerCase().includes(q)
      )
  }, [formLines, itemSearchText])

  // Calculations (Exclude, Include, No VAT)
  const lineItemsSum = useMemo(() => {
    return formLines.reduce((sum, ln) => {
      if (ln.status === "I") return sum
      return sum + (Number(ln.received_qty) * Number(ln.unit_cost))
    }, 0)
  }, [formLines])

  const { calculatedBeforeVat, calculatedVatAmount, calculatedNetAmount } = useMemo(() => {
    const gross = lineItemsSum
    if (gross <= 0) {
      return { calculatedBeforeVat: 0.00, calculatedVatAmount: 0.00, calculatedNetAmount: 0.00 }
    }

    if (formVatIncluded === "I") {
      const vat = Math.round((gross * 7 / 107) * 100) / 100
      const net = Math.round((gross - vat) * 100) / 100
      return { calculatedBeforeVat: net, calculatedVatAmount: vat, calculatedNetAmount: gross }
    } else if (formVatIncluded === "E") {
      const vat = Math.round((gross * 0.07) * 100) / 100
      const total = Math.round((gross + vat) * 100) / 100
      return { calculatedBeforeVat: gross, calculatedVatAmount: vat, calculatedNetAmount: total }
    } else {
      return { calculatedBeforeVat: gross, calculatedVatAmount: 0.00, calculatedNetAmount: gross }
    }
  }, [lineItemsSum, formVatIncluded])

  // ── Auto-generate G/L Distribution (AS/400 GSKGT1) ──
  useEffect(() => {
    if (viewMode !== "detail") return
    if (hasLoadedGlFromDb) return

    const prefix = `${formBranch}-${formDeptCode}`
    const vendorShort = (formVendorName || "").split(" ")[0] || formVendorCode || ""
    const firstLine = formLines[0]
    const narrative = `INV.${formTaxInvoiceNo || "-"} ,${firstLine?.chassis_no || firstLine?.item_code || "-"},${vendorShort}`

    const beforeVat = calculatedBeforeVat
    const vat = calculatedVatAmount
    const net = calculatedNetAmount

    if (beforeVat <= 0 && net <= 0) {
      setGlLines([])
      return
    }

    if (formDocCode === "611") {
      const lines: GLLine[] = [
        {
          rc_no: 1,
          sq_no: 1,
          prefix_code: prefix,
          account_code: "0-7-21-01",
          account_name: "สินค้ารถยนต์ในสต็อก / สินค้าระหว่างทาง",
          description: narrative,
          debit: beforeVat,
          credit: 0,
          status: "ปกติ",
        },
        {
          rc_no: 2,
          sq_no: 1,
          prefix_code: prefix,
          account_code: "9-1-21-01",
          account_name: "ต้นทุนส่งมอบรถยนต์",
          description: narrative,
          debit: 0,
          credit: beforeVat,
          status: "ปกติ",
        },
        {
          rc_no: 3,
          sq_no: 1,
          prefix_code: prefix,
          account_code: "9-1-11-01",
          account_name: "สต็อกรถยนต์สำเร็จรูป",
          description: narrative,
          debit: beforeVat,
          credit: 0,
          status: "ปกติ",
        },
      ]

      if (vat > 0) {
        lines.push({
          rc_no: 4,
          sq_no: 1,
          prefix_code: prefix,
          account_code: "5-4-10-00",
          account_name: "ภาษีซื้อ 7%",
          description: narrative,
          debit: vat,
          credit: 0,
          status: "ปกติ",
        })
        lines.push({
          rc_no: 5,
          sq_no: 1,
          prefix_code: prefix,
          account_code: "5-3-01-00",
          account_name: `เจ้าหนี้การค้า ${vendorShort}`,
          description: narrative,
          debit: 0,
          credit: net,
          status: "ปกติ",
        })
      } else {
        lines.push({
          rc_no: 4,
          sq_no: 1,
          prefix_code: prefix,
          account_code: "5-3-01-00",
          account_name: `เจ้าหนี้การค้า ${vendorShort}`,
          description: narrative,
          debit: 0,
          credit: net,
          status: "ปกติ",
        })
      }
      setGlLines(lines)
    } else {
      // Check if first item code is an expense account code (e.g. OX-924310, MK-930100, SX-931113)
      const codeStr = (firstLine?.item_code || "").trim()
      let drAccCode = "1-1-20-00"
      let drAccName = firstLine?.item_name || "สินค้าคงคลังอะไหล่และอุปกรณ์"
      if (codeStr.length >= 9 && codeStr[2] === "-" && /^\d{6}$/.test(codeStr.slice(3, 9))) {
        const d6 = codeStr.slice(3, 9)
        drAccCode = `${d6[0]}-${d6[1]}-${d6.slice(2, 4)}-${d6.slice(4, 6)}`
        drAccName = firstLine?.item_name || `ค่าใช้จ่าย (${codeStr})`
      }

      const lines: GLLine[] = [
        {
          rc_no: 1,
          sq_no: 1,
          prefix_code: prefix,
          account_code: drAccCode,
          account_name: drAccName,
          description: narrative,
          debit: beforeVat,
          credit: 0,
          status: "ปกติ",
        },
      ]

      if (vat > 0) {
        lines.push({
          rc_no: 2,
          sq_no: 1,
          prefix_code: prefix,
          account_code: "0-9-30-00",
          account_name: "ภาษีซื้อ 7%",
          description: narrative,
          debit: vat,
          credit: 0,
          status: "ปกติ",
        })
        lines.push({
          rc_no: 3,
          sq_no: 1,
          prefix_code: prefix,
          account_code: "5-3-55-00",
          account_name: `เจ้าหนี้การค้าทั่วไป ${vendorShort}`,
          description: narrative,
          debit: 0,
          credit: net,
          status: "ปกติ",
        })
      } else {
        lines.push({
          rc_no: 2,
          sq_no: 1,
          prefix_code: prefix,
          account_code: "5-3-55-00",
          account_name: `เจ้าหนี้การค้าทั่วไป ${vendorShort}`,
          description: narrative,
          debit: 0,
          credit: net,
          status: "ปกติ",
        })
      }
      setGlLines(lines)
    }
  }, [
    viewMode,
    hasLoadedGlFromDb,
    formLines,
    formDocCode,
    formBranch,
    formDeptCode,
    formVendorCode,
    formVendorName,
    formTaxInvoiceNo,
    calculatedBeforeVat,
    calculatedVatAmount,
    calculatedNetAmount,
  ])

  // ── Real-time Duplicate Tax Invoice / Delivery Note Check (BIKYM1 / BIKOM4 / BIKPT1) ──
  const checkDuplicateTaxInvoice = useCallback(async (
    vendorCode: string,
    invoiceNo: string,
    companyCode: string,
    receiptDate: string,
    editMode: boolean,
    receiptNoVal: number | null,
  ): Promise<string | null> => {
    const vno = vendorCode.trim()
    const dno = invoiceNo.trim()
    if (!vno || !dno) {
      setDuplicateInvoiceError(null)
      return null
    }
    try {
      const params = new URLSearchParams({
        company_code: companyCode || "99",
        vendor_code: vno,
        invoice_no: dno,
        receipt_date: receiptDate || "",
      })
      if (editMode && receiptNoVal && receiptNoVal > 0) {
        params.set("exclude_receipt_no", String(receiptNoVal))
      }
      const res = await fetch(`${API_BASE}/api/purchasing/check-duplicate-invoice?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        if (data.is_duplicate) {
          const msg = data.message || `เลขที่ใบส่งของ/ใบกำกับ ของผู้จำหน่ายรหัส ${vno} ซ้ำกับข้อมูลในระบบ ไม่สามารถบันทึกซ้ำได้`
          setDuplicateInvoiceError(msg)
          return msg
        }
      }
      setDuplicateInvoiceError(null)
      return null
    } catch {
      return null
    }
  }, [])

  useEffect(() => {
    if (viewMode !== "detail" || !canEditFields) {
      setDuplicateInvoiceError(null)
      return
    }
    if (!formVendorCode.trim() || !formTaxInvoiceNo.trim()) {
      setDuplicateInvoiceError(null)
      return
    }
    const timer = setTimeout(() => {
      checkDuplicateTaxInvoice(
        formVendorCode,
        formTaxInvoiceNo,
        formCompany,
        formReceiptDate,
        isEditMode,
        formReceiptNo,
      )
    }, 250)
    return () => clearTimeout(timer)
  }, [
    viewMode,
    canEditFields,
    formVendorCode,
    formTaxInvoiceNo,
    formCompany,
    formReceiptDate,
    isEditMode,
    formReceiptNo,
    checkDuplicateTaxInvoice,
  ])

  // Submit Create / Update Receipt
  const handleSaveReceipt = async () => {
    if (!canEditFields) return
    if (!formVendorCode.trim()) {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุรหัสผู้ขาย / เจ้าหนี้" })
      return
    }
    if (!formReceiptDate.trim()) {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุวันที่รับของ (DD/MM/YY)" })
      return
    }
    if (!formTaxInvoiceNo.trim()) {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุเลขที่ใบส่งของ / ใบกำกับภาษีของผู้จำหน่าย" })
      return
    }
    if (duplicateInvoiceError) {
      setFeedbackMsg({ type: "error", text: duplicateInvoiceError })
      return
    }
    const dupMsg = await checkDuplicateTaxInvoice(
      formVendorCode,
      formTaxInvoiceNo,
      formCompany,
      formReceiptDate,
      isEditMode,
      formReceiptNo,
    )
    if (dupMsg) {
      setFeedbackMsg({ type: "error", text: dupMsg })
      return
    }
    const validLines = formLines.filter(
      l => l.item_code.trim() !== "" || l.item_name.trim() !== "" || l.chassis_no.trim() !== ""
    )
    if (validLines.length === 0) {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุข้อมูลสินค้าอย่างน้อย 1 รายการ" })
      return
    }

    setSubmitting(true)
    setFeedbackMsg(null)

    try {
      const payload = {
        company_code: formCompany,
        branch_code: formBranch,
        doc_code: formDocCode,
        receipt_date: formReceiptDate,
        vendor_code: formVendorCode.trim(),
        contact_person: formContactPerson.trim(),
        department_code: formDeptCode,
        tax_invoice_no: formTaxInvoiceNo.trim(),
        tax_invoice_date: formTaxInvoiceDate.trim() || formReceiptDate,
        payment_type: formPaymentType,
        credit_term: Number(formCreditTerm) || 0,
        due_date: formDueDate.trim(),
        warehouse_code: formWarehouse,
        currency_type: formCurrencyType.trim() || "BHT",
        exchange_rate: Number(formExchangeRate) || 1.0000,
        notes: formNotes.trim(),
        vat_flag: formVatIncluded === "N" ? "N" : "Y",
        vat_type: formVatIncluded === "N" ? "" : formVatType,
        vat_included: formVatIncluded,
        vat_rate: formVatIncluded === "N" ? 0.0 : 7.0,
        gl_entries: glLines,
        items: validLines.map(l => ({
          item_code: l.item_code.trim() || "MISC",
          item_name: l.item_name.trim() || l.item_code.trim() || "รายการสินค้า",
          color_code: l.color_code.trim(),
          chassis_no: l.chassis_no.trim(),
          engine_no: (l.engine_no || "").trim(),
          received_qty: Number(l.received_qty) || 1,
          received_qty2: Number(l.received_qty2) || 0,
          unit_cost: Number(l.unit_cost) || 0,
          unit_cost2: Number(l.unit_cost2) || 0,
          warehouse_code: l.warehouse_code || formWarehouse,
          notes: l.notes.trim(),
          status: l.status || "A",
        })),
      }

      const url = isEditMode
        ? `${API_BASE}/api/purchasing/apm140/receipts/${formReceiptNo}`
        : `${API_BASE}/api/purchasing/apm140/receipts`
      const method = isEditMode ? "PUT" : "POST"

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.detail || "เกิดข้อผิดพลาดในการบันทึกใบรับสินค้า")
      }

      setFeedbackMsg({
        type: "success",
        text:
          json.message ||
          (isEditMode
            ? `แก้ไขใบรับสินค้าทั่วไป เลขที่ #${formatDocNo(formReceiptNo)} เรียบร้อยแล้ว`
            : `บันทึกใบรับสินค้าทั่วไป เลขที่ #${formatDocNo(json.receipt_no)} เรียบร้อยแล้ว`),
      })
      await fetchReceipts()
      setViewMode("list")
    } catch (err: any) {
      console.error(err)
      setFeedbackMsg({ type: "error", text: err.message || "เกิดข้อผิดพลาดในการบันทึก" })
    } finally {
      setSubmitting(false)
    }
  }

  // Cancel Receipt (AS/400 F4 Cancel R.V.)
  const handleCancelReceipt = async () => {
    const targetNo = formReceiptNo || selectedReceiptNo
    if (!targetNo) return
    setSubmitting(true)
    try {
      const docCodeVal = formDocCode || selectedReceiptItem?.doc_code || ""
      const brnCodeVal = formBranch || selectedReceiptItem?.branch_code || ""
      const cmpCodeVal = formCompany || selectedReceiptItem?.company_code || "99"
      const docParam = docCodeVal ? `&doc_code=${encodeURIComponent(docCodeVal)}` : ""
      const brnParam = brnCodeVal ? `&branch_code=${encodeURIComponent(brnCodeVal)}` : ""
      const res = await fetch(
        `${API_BASE}/api/purchasing/apm140/receipts/${targetNo}/cancel?company_code=${cmpCodeVal}${docParam}${brnParam}`,
        { method: "POST" }
      )
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.detail || "ไม่สามารถยกเลิกใบรับสินค้าได้")
      }
      setIsCancelModalOpen(false)
      setFeedbackMsg({ type: "success", text: json.message })
      await fetchReceipts()
      setViewMode("list")
    } catch (err: any) {
      console.error(err)
      setFeedbackMsg({ type: "error", text: err.message })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-slate-950 font-sans">
      {/* Feedback Toast Banner */}
      {feedbackMsg && (
        <div
          className={cn(
            "px-4 py-2 text-xs font-medium flex items-center justify-between border-b shrink-0",
            feedbackMsg.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300"
              : "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300"
          )}
        >
          <span>{feedbackMsg.text}</span>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="text-xs underline ml-4 opacity-75 hover:opacity-100"
          >
            ปิด
          </button>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          SCREEN 1: ผังงาน-ใบรับสินค้าทั่วไปไม่อ้างอิงใบสั่งซื้อ (APM140 Gold Standard)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          {/* Top Title / Header */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-rose-600/10 text-rose-600 rounded">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground tracking-tight">
                    ผังงาน-ใบรับสินค้าทั่วไปไม่อ้างอิงใบสั่งซื้อ (APM140 — Non-PO Goods Receipt Workflow)
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] text-rose-600 bg-rose-500/10 border-rose-500/30">
                    APM140
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{filteredReceipts.length}</strong> รายการ · ยอดรวมสะสม{" "}
                  <strong className="font-mono text-foreground">{formatCurrency(totalAmountSum)}</strong> บาท
                </div>
              </div>
            </div>
          </div>

          {/* 2-Row Filter Bar (Matching APM110 / APM120 / APM130 Gold Standard) */}
          <div className="bg-card border-b border-border px-3 py-2 text-xs shrink-0 space-y-2">
            {/* Row 1: บริษัท | สาขา | แผนก | ประเภทใบรับ */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
              {/* 1. บริษัท */}
              <div className="flex items-center gap-2">
                <span className="w-12 font-medium text-muted-foreground text-right shrink-0">บริษัท</span>
                <select
                  value={filterCompany}
                  onChange={(e) => { setFilterCompany(e.target.value); setPage(1) }}
                  className="flex-1 h-7 bg-background border border-border rounded px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  {lookups.companies.map(c => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name_th}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. สาขา */}
              <div className="flex items-center gap-2">
                <span className="w-12 font-medium text-muted-foreground text-right shrink-0">สาขา</span>
                <select
                  value={filterBranch}
                  onChange={(e) => { setFilterBranch(e.target.value); setPage(1) }}
                  className="flex-1 h-7 bg-background border border-border rounded px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">ทุกสาขา (ALL)</option>
                  {filterBranches.map(b => (
                    <option key={b.code} value={b.code}>
                      {b.code} — {b.name_th}
                    </option>
                  ))}
                </select>
              </div>

              {/* 3. แผนก */}
              <div className="flex items-center gap-2">
                <span className="w-12 font-medium text-muted-foreground text-right shrink-0">แผนก</span>
                <select
                  value={filterDepartment}
                  onChange={(e) => { setFilterDepartment(e.target.value); setPage(1) }}
                  className="flex-1 h-7 bg-background border border-border rounded px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">ทุกแผนก (ALL)</option>
                  {lookups.departments.map(d => (
                    <option key={d.code} value={d.code}>
                      {d.code} — {d.name_th}
                    </option>
                  ))}
                </select>
              </div>

              {/* 4. ประเภทใบรับ */}
              <div className="flex items-center gap-2">
                <span className="w-20 font-medium text-muted-foreground text-right shrink-0">ประเภทใบรับ</span>
                <select
                  value={filterDocCode}
                  onChange={(e) => { setFilterDocCode(e.target.value); setPage(1) }}
                  className="flex-1 h-7 bg-background border border-border rounded px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">ทั้งหมด (611 / 614)</option>
                  <option value="614">614 — รับทั่วไป/อะไหล่ (Non-PO)</option>
                  <option value="611">611 — รับรถยนต์/สินทรัพย์ (Car)</option>
                </select>
              </div>
            </div>

            {/* Row 2: ช่วงระหว่างวันที่ | สถานะตั้งเบิก/แก้ไข (R.V. Status) | การจัดการ | เลขที่/ผู้ขาย + ค้นหา... */}
            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-border/60">
              {/* 1. ช่วงระหว่างวันที่ */}
              <div className="flex items-center gap-1.5">
                <span className="font-medium text-muted-foreground shrink-0">ช่วงระหว่างวันที่</span>
                <div className="w-28">
                  <AS400DatePicker
                    value={filterDateFrom}
                    onChange={(v) => { setFilterDateFrom(v); setPage(1) }}
                  />
                </div>
                <span className="text-muted-foreground shrink-0">ถึง</span>
                <div className="w-28">
                  <AS400DatePicker
                    value={filterDateTo}
                    onChange={(v) => { setFilterDateTo(v); setPage(1) }}
                  />
                </div>
              </div>

              {/* 2. สถานะเอกสาร (A/I) + การจัดการ (BIKYM1 CHKVAL) */}
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs shrink-0">
                  สถานะเอกสาร:
                </span>
                <select
                  value={filterDocStatus}
                  onChange={(e) => {
                    setFilterDocStatus(e.target.value as "ALL" | "A" | "I")
                    setPage(1)
                  }}
                  className="h-7 bg-background border border-border rounded px-2 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="A">ปกติ</option>
                  <option value="I">ยกเลิก</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs shrink-0">
                  การจัดการ:
                </span>
                <select
                  value={filterRvStatus}
                  onChange={(e) => {
                    setFilterRvStatus(e.target.value as "ALL" | "EDITABLE" | "LOCKED")
                    setPage(1)
                  }}
                  className="h-7 bg-background border border-border rounded px-2 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="EDITABLE">แก้ไข/ยกเลิก</option>
                  <option value="LOCKED">ดูข้อมูล / พิมพ์ซ้ำ</option>
                </select>
              </div>

              {/* 3. ค้นหา */}
              <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                <span className="font-medium text-muted-foreground shrink-0">เลขที่/ผู้ขาย</span>
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={filterSearch}
                    onChange={(e) => { setFilterSearch(e.target.value); setPage(1) }}
                    onKeyDown={(e) => { if (e.key === "Enter") fetchReceipts() }}
                    className="pl-7 text-xs bg-background border-border h-7"
                  />
                </div>
                <Button
                  size="sm"
                  onClick={() => fetchReceipts()}
                  className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium shrink-0"
                >
                  ค้นหา...
                </Button>
              </div>
            </div>
          </div>

          {/* Main Data Table (12 Columns with สถานะ at Column #2 per Rule 5 & Rule 39) */}
          <div className="flex-1 overflow-auto border-b border-border bg-card shadow-inner">
            <Table className="text-xs w-full border-collapse">
              <TableHeader className="sticky top-0 z-10 bg-muted/95 backdrop-blur shadow-xs border-b border-border">
                <TableRow className="h-7 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-16 text-center font-bold">สถานะ</TableHead>
                  <TableHead className="w-28 text-center font-bold">ประเภทใบรับ</TableHead>
                  <TableHead className="w-24 text-center font-bold font-mono">เลขที่ใบรับของ</TableHead>
                  <TableHead className="w-20 text-center font-bold font-mono">วันที่รับของ</TableHead>
                  <TableHead className="w-28 font-bold font-mono">เลขที่ใบกำกับ</TableHead>
                  <TableHead className="w-20 text-center font-bold">แผนก</TableHead>
                  <TableHead className="min-w-[180px] font-bold">รหัสผู้ขาย / ชื่อผู้แทนจำหน่าย</TableHead>
                  <TableHead className="w-14 text-center font-bold">คลัง</TableHead>
                  <TableHead className="w-28 text-right font-bold font-mono">ก่อนภาษี</TableHead>
                  <TableHead className="w-28 text-right font-bold font-mono">หลังภาษี</TableHead>
                  <TableHead className="w-28 text-center font-bold">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={12} className="text-center py-16 text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin text-blue-600" />
                        <span>กำลังดึงข้อมูลใบรับสินค้าทั่วไป (ไม่อ้าง PO)...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedReceipts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="text-center py-12 text-muted-foreground">
                      ไม่พบข้อมูลใบรับสินค้าตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedReceipts.map((item, idx) => {
                    const isSelected = selectedReceiptNo === item.receipt_no
                    const isEditableRow = item.is_editable !== false && item.status === "A"
                    const isCancellableRow = item.is_cancellable !== false && item.status === "A"

                    return (
                      <TableRow
                        key={`pt1-${item.company_code}-${item.branch_code}-${item.doc_code}-${item.receipt_no}`}
                        onClick={() => {
                          setSelectedReceiptNo(item.receipt_no)
                          setSelectedReceiptItem(item)
                        }}
                        onDoubleClick={() => handleOpenDetail(item)}
                        title={
                          isEditableRow
                            ? "ดับเบิลคลิกเพื่อแก้ไข / ยกเลิก / พิมพ์ซ้ำ"
                            : "ดับเบิลคลิกเพื่อดูข้อมูล / พิมพ์ซ้ำ (ตั้งเบิก/ตัดจ่ายแล้ว ห้ามแก้ไข)"
                        }
                        className={cn(
                          "h-8 cursor-pointer transition-colors border-b border-border/50",
                          isSelected
                            ? "bg-blue-50/80 dark:bg-blue-950/40 border-l-4 border-l-blue-600"
                            : "hover:bg-muted/40"
                        )}
                      >
                        {/* 1. ลำดับ */}
                        <TableCell className="text-center text-muted-foreground font-mono py-1">
                          {(page - 1) * pageSize + idx + 1}
                        </TableCell>

                        {/* 2. สถานะ (Column #2 per Rule 5 & Rule 39) */}
                        <TableCell className="text-center py-1">
                          <span
                            className={cn(
                              "inline-block text-[11px] font-medium px-2 py-0.5 rounded-full border",
                              item.status === "A"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400"
                                : "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400"
                            )}
                          >
                            {item.status === "A" ? "ปกติ" : "ยกเลิก"}
                          </span>
                        </TableCell>

                        {/* 3. ประเภทใบรับ */}
                        <TableCell className="text-center py-1">
                          <span
                            className={cn(
                              "inline-block px-2 py-0.5 rounded text-[11px] font-medium border",
                              item.doc_code === "611"
                                ? "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300"
                                : "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300"
                            )}
                          >
                            {item.doc_code === "611" ? "ใบรับ (รถยนต์)" : "ใบรับ (ทั่วไป)"}
                          </span>
                        </TableCell>

                        {/* 4. เลขที่ใบรับของ (6 digits - Dark Red Bold per Rule 5) */}
                        <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400 py-1">
                          {formatDocNo(item.receipt_no)}
                        </TableCell>

                        {/* 5. วันที่รับของ */}
                        <TableCell className="text-center font-mono py-1">
                          {item.receipt_date_formatted || "-"}
                        </TableCell>

                        {/* 6. เลขที่ใบกำกับ */}
                        <TableCell className="font-mono text-foreground py-1 truncate max-w-[130px]">
                          {item.tax_invoice_no || "-"}
                        </TableCell>

                        {/* 7. แผนก */}
                        <TableCell className="text-center py-1 text-foreground">
                          {item.dept_name || item.department_code || "ทั่วไป"}
                        </TableCell>

                        {/* 8. ผู้จำหน่าย / เจ้าหนี้ + รหัสสินค้า */}
                        <TableCell className="py-1 text-foreground max-w-[240px]">
                          <div className="truncate">
                            <span className="font-mono text-muted-foreground mr-1.5">{item.vendor_code}</span>
                            <span className="font-medium">{item.vendor_name}</span>
                          </div>
                          {item.item_code && (
                            <div className="text-[11px] text-muted-foreground font-mono truncate">
                              รหัสสินค้า: {item.item_code}
                              {item.item_name && item.item_name !== item.item_code ? ` (${item.item_name})` : ""}
                            </div>
                          )}
                        </TableCell>

                        {/* 9. คลัง */}
                        <TableCell className="text-center font-mono text-muted-foreground py-1">
                          {item.warehouse_code || "W00"}
                        </TableCell>

                        {/* 10. ก่อนภาษี */}
                        <TableCell className="text-right font-mono py-1 text-slate-700 dark:text-slate-300">
                          {formatCurrency(item.amount_before_vat ?? item.received_amount ?? 0)}
                        </TableCell>

                        {/* 11. หลังภาษี */}
                        <TableCell className="text-right font-mono font-bold text-foreground py-1">
                          {formatCurrency(item.amount_after_vat ?? item.received_amount ?? 0)}
                        </TableCell>

                        {/* 12. การจัดการ (Contextual Action Button per APM120 / APM130) */}
                        <TableCell
                          className="text-center py-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {isEditableRow ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenDetail(item, "EDIT")}
                              className="h-6 px-2.5 text-[11px] font-medium text-blue-600 border-blue-200 hover:bg-blue-50 dark:text-blue-400 dark:border-blue-800 gap-1"
                            >
                              <Edit3 className="w-3 h-3" /> แก้ไข
                            </Button>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenDetail(item, "VIEW")}
                              title="เอกสารถูกตั้งเบิกหรือตัดจ่ายใน BIKYM1 แล้ว เปิดดูข้อมูลได้อย่างเดียว"
                              className="h-6 px-2.5 text-[11px] font-medium text-slate-600 border-slate-200 hover:bg-slate-100 dark:text-slate-300 dark:border-slate-700 gap-1"
                            >
                              <Eye className="w-3 h-3" /> ดูข้อมูล
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Footer — Pinned Action Bar & Pagination (Matching APM110 / APM120 / APM130) */}
          <div className="border-t bg-card shrink-0">
            {/* Pagination Row */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">
                  ทั้งหมด: <strong className="text-foreground font-mono">{filteredReceipts.length.toLocaleString()}</strong> รายการ (แสดงหน้าละ {pageSize} แถว)
                  <span className="ml-2 text-muted-foreground font-mono">
                    · ยอดรวมสะสม <strong className="text-foreground">{formatCurrency(totalAmountSum)}</strong> บาท
                  </span>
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

            {/* Pinned Bottom Bar: Left Helper Hint + Right [+ เพิ่มใบรับสินค้า (F1)] & [← ออก (F3)] */}
            <div className="flex items-center justify-between gap-2 px-3 py-2">
              <span className="text-[11px] text-muted-foreground">
                (ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล)
              </span>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  onClick={handleOpenCreate}
                  className="h-7 text-xs px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-xs gap-1"
                >
                  <Plus className="h-3.5 w-3.5" /> เพิ่มใบรับสินค้า (F1)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300"
                  onClick={() => router.push("/purchasing")}
                >
                  <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          SCREEN 2: หน้าบันทึก/แก้ไข/ดูข้อมูล/พิมพ์ซ้ำ/ยกเลิก ใบรับสินค้าทั่วไป (Unified 2-Card Layout)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "detail" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          {/* Top Bar */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-7 gap-1.5 text-xs text-slate-700 dark:text-slate-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                กลับหน้าเดิม
              </Button>
              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>
                    {detailMode === "CREATE"
                      ? "บันทึกข้อมูลใบรับสินค้าทั่วไปไม่อ้างอิงใบสั่งซื้อ"
                      : detailMode === "EDIT"
                        ? `แก้ไขข้อมูลใบรับสินค้า #${formatDocNo(formReceiptNo)}`
                        : `รายละเอียดใบรับสินค้า #${formatDocNo(formReceiptNo)}`}
                  </span>
                </h1>

                {isEditMode && (
                  <span
                    className={cn(
                      "inline-block text-[11px] font-medium px-2.5 py-0.5 rounded-full border",
                      selectedReceiptItem?.status === "I"
                        ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400"
                        : "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400"
                    )}
                  >
                    {selectedReceiptItem?.status === "I" ? "ยกเลิก" : "ปกติ"}
                  </span>
                )}

                {isEditMode && !formIsEditable && selectedReceiptItem?.status !== "I" && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full border bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300">
                    <Lock className="w-3 h-3" /> ตั้งเบิก/ตัดจ่ายแล้ว (ห้ามแก้ไข)
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {isEditMode && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="h-7 text-xs gap-1.5 text-blue-600 border-blue-200 hover:bg-blue-50"
                >
                  <Printer className="h-3.5 w-3.5" /> พิมพ์เอกสาร
                </Button>
              )}
              {isEditMode && (detailMode === "EDIT" || detailMode === "CANCEL") && formIsCancellable && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsCancelModalOpen(true)}
                  className="h-7 text-xs gap-1.5 text-rose-600 border-rose-300 hover:bg-rose-50 font-semibold"
                >
                  <XCircle className="h-3.5 w-3.5" /> ขอยกเลิก (F4)
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-7 text-xs text-slate-700 dark:text-slate-200"
              >
                ออก (F3)
              </Button>
            </div>
          </div>

          {/* Lock Reason Alert Banner if settled in BIKYM1 */}
          {isEditMode && !formIsEditable && formLockReason && (
            <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800 px-4 py-1.5 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2 shrink-0">
              <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>
                <strong>โหมดดูข้อมูลอย่างเดียว (Read-Only):</strong> {formLockReason}
              </span>
            </div>
          )}

          {/* Main Body (2-Card Layout matching APM110 / APM120 / APM130) */}
          <div className="flex-1 min-h-0 flex flex-col gap-2 p-3 overflow-hidden">
            {/* CARD 1: 1. ข้อมูลหัวเอกสารและเงื่อนไขการรับสินค้า (Inline Horizontal Standard matching ARM110C) */}
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 shadow-xs space-y-1.5 text-xs shrink-0">
              <div className="font-semibold text-slate-800 dark:text-slate-200 border-b border-slate-200 dark:border-slate-800 pb-1.5 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-blue-600" />
                  <span>1. ข้อมูลหัวเอกสารและเงื่อนไขการรับสินค้า</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                    {formDocCode === "611" ? "611 — ใบรับสินทรัพย์/รถยนต์" : "614 — ใบรับสินค้าทั่วไป/อะไหล่"}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-slate-100 text-slate-700 border border-slate-200">
                    งวดบัญชี {formReceiptDate ? formReceiptDate.slice(3) : "10/26"}
                  </span>
                </div>
              </div>

              {/* Row 1: ประเภท | บริษัท | สาขา | แผนก | เลขที่ | วันที่ */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    ประเภท
                  </label>
                  <select
                    disabled={isEditMode || !canEditFields}
                    value={formDocCode}
                    onChange={(e) => {
                      const val = e.target.value
                      setFormDocCode(val)
                      setFormVatIncluded(val === "611" ? "I" : "E")
                    }}
                    className={cn(
                      "flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500",
                      (isEditMode || !canEditFields) && "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/60 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  >
                    <option value="614">614 — ทั่วไป/อะไหล่</option>
                    <option value="611">611 — รถยนต์/สินทรัพย์</option>
                  </select>
                </div>

                <div className="md:col-span-3 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    บริษัท
                  </label>
                  <select
                    disabled={isEditMode || !canEditFields}
                    value={formCompany}
                    onChange={(e) => setFormCompany(e.target.value)}
                    className={cn(
                      "flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500",
                      (isEditMode || !canEditFields) && "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/60 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  >
                    {lookups.companies.map(c => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name_th}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    สาขา
                  </label>
                  <select
                    disabled={isEditMode || !canEditFields}
                    value={formBranch}
                    onChange={(e) => setFormBranch(e.target.value)}
                    className={cn(
                      "flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500",
                      (isEditMode || !canEditFields) && "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/60 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  >
                    {formBranches.map(b => (
                      <option key={b.code} value={b.code}>
                        {b.code} — {b.name_th}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    แผนก
                  </label>
                  <select
                    disabled={!canEditFields}
                    value={formDeptCode}
                    onChange={(e) => {
                      setHasLoadedGlFromDb(false)
                      setFormDeptCode(e.target.value)
                    }}
                    className="flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-slate-50"
                  >
                    {lookups.departments.map(d => (
                      <option key={d.code} value={d.code}>
                        {d.code} — {d.name_th}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-1 flex items-center gap-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    เลขที่
                  </label>
                  <Input
                    disabled
                    value={
                      isEditMode
                        ? formatDocNo(formReceiptNo)
                        : nextReceiptPreview || "100001"
                    }
                    className="h-7 flex-1 min-w-0 px-1.5 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-800/60 text-red-700 dark:text-red-400 [&:disabled]:!opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    วันที่
                  </label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker
                      disabled={!canEditFields}
                      value={formReceiptDate}
                      onChange={(v) => {
                        setFormReceiptDate(v)
                        if (formCreditTerm && formPaymentType !== "S") {
                          setFormDueDate(calculateDueDate(v, formCreditTerm))
                        }
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Row 2: ผู้จำหน่าย/เจ้าหนี้ | ชำระ | ผู้ติดต่อ | เครดิต | ครบกำหนด | ภาษี */}
              <div className="grid grid-cols-1 md:grid-cols-[7.8fr_2.7fr_1.9fr_3.8fr_7.8fr] gap-x-2 gap-y-1.5 items-center">
                <div className="flex items-center gap-1.5 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    ผู้จำหน่าย <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    disabled={!canEditFields}
                    value={formVendorCode}
                    onChange={(e) => {
                      setFormVendorCode(e.target.value)
                      if (feedbackMsg?.type === "error" && (feedbackMsg.text.includes("ผู้ขาย") || feedbackMsg.text.includes("ผู้จำหน่าย") || feedbackMsg.text.includes("เจ้าหนี้"))) {
                        setFeedbackMsg(null)
                      }
                    }}
                    onBlur={handleVendorCodeBlur}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        handleVendorCodeBlur()
                      } else if (e.key === "F2") {
                        e.preventDefault()
                        handleOpenVendorModal()
                      }
                    }}
                    maxLength={5}
                    className={cn(
                      "w-16 shrink-0 h-7 px-1.5 font-mono text-xs font-bold bg-white dark:bg-slate-800",
                      feedbackMsg?.type === "error" && (feedbackMsg.text.includes("ผู้ขาย") || feedbackMsg.text.includes("ผู้จำหน่าย") || feedbackMsg.text.includes("เจ้าหนี้")) && !feedbackMsg.text.includes("ใบส่งของ") && !feedbackMsg.text.includes("ใบกำกับ") &&
                      "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                    )}
                  />
                  <Input
                    disabled
                    value={formVendorName}
                    className="flex-1 min-w-0 h-7 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 font-medium [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                  {canEditFields && (
                    <button
                      type="button"
                      onClick={handleOpenVendorModal}
                      className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                    >
                      <Search className="w-3 h-3" />
                      <span>ค้นหา</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    ชำระ
                  </label>
                  <select
                    disabled={!canEditFields}
                    value={formPaymentType}
                    onChange={(e) => {
                      const pt = e.target.value
                      setFormPaymentType(pt)
                      if (pt === "S") {
                        setFormCreditTerm(0)
                        setFormDueDate(formReceiptDate)
                      } else if (formCreditTerm === 0) {
                        setFormCreditTerm(30)
                        setFormDueDate(calculateDueDate(formReceiptDate, 30))
                      }
                    }}
                    className="flex-1 min-w-0 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="C">เงินเชื่อ</option>
                    <option value="S">เงินสด</option>
                  </select>
                </div>

                <div className="flex items-center gap-1 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    เครดิต
                  </label>
                  <Input
                    type="number"
                    disabled={!canEditFields || formPaymentType === "S"}
                    value={formCreditTerm}
                    onChange={(e) => {
                      const days = Number(e.target.value) || 0
                      setFormCreditTerm(days)
                      setFormDueDate(calculateDueDate(formReceiptDate, days))
                    }}
                    onFocus={(e) => e.target.select()}
                    className="h-7 flex-1 min-w-0 px-1 text-xs font-mono text-right"
                  />
                </div>

                <div className="flex items-center gap-1 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    ครบกำหนด
                  </label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker
                      disabled={!canEditFields || formPaymentType === "S"}
                      value={formDueDate}
                      onChange={setFormDueDate}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    ภาษี
                  </label>
                  <select
                    disabled={!canEditFields}
                    value={formVatIncluded}
                    onChange={(e) => {
                      setHasLoadedGlFromDb(false)
                      const val = e.target.value
                      setFormVatIncluded(val)
                      if (val === "N") {
                        setFormVatFlag("N")
                        setFormVatRate(0.0)
                      } else {
                        setFormVatFlag("Y")
                        setFormVatRate(7.0)
                      }
                    }}
                    className="flex-[45_1_0%] min-w-0 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="E">แยก VAT 7%</option>
                    <option value="I">รวม VAT 7%</option>
                    <option value="N">ไม่คิด VAT</option>
                  </select>
                  {formVatIncluded !== "N" && (
                    <>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap ml-0.5">
                        ประเภท
                      </label>
                      <select
                        disabled={!canEditFields}
                        value={formVatType}
                        onChange={(e) => setFormVatType(e.target.value)}
                        title="ประเภทภาษี: 1-ปกติ, 2-ไม่ถึงกำหนด, 3-ต้องห้าม"
                        className="flex-[55_1_0%] min-w-0 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        <option value="1">1-ปกติ</option>
                        <option value="2">2-ไม่ถึงกำหนด</option>
                        <option value="3">3-ต้องห้าม</option>
                      </select>
                    </>
                  )}
                </div>
              </div>

              {/* Row 3: คลังสินค้า | เลขที่ใบส่งของ/ใบกำกับ | วันที่ใบกำกับ | ผู้ติดต่อ | หมายเหตุ */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-2.5 gap-y-1.5 items-center">
                <div className="md:col-span-3 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    คลังสินค้า
                  </label>
                  <select
                    disabled={!canEditFields}
                    value={formWarehouse}
                    onChange={(e) => setFormWarehouse(e.target.value)}
                    className="flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    {lookups.warehouses.map(w => (
                      <option key={w.code} value={w.code}>
                        {w.code} — {w.name_th}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-3 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    เลขที่ใบกำกับ <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    disabled={!canEditFields}
                    maxLength={15}
                    value={formTaxInvoiceNo}
                    onChange={(e) => {
                      setHasLoadedGlFromDb(false)
                      setFormTaxInvoiceNo(e.target.value)
                      if (feedbackMsg?.type === "error" && (feedbackMsg.text.includes("ใบส่งของ") || feedbackMsg.text.includes("ใบกำกับ"))) {
                        setFeedbackMsg(null)
                      }
                    }}
                    onBlur={() => {
                      if (canEditFields && formVendorCode.trim() && formTaxInvoiceNo.trim()) {
                        checkDuplicateTaxInvoice(
                          formVendorCode,
                          formTaxInvoiceNo,
                          formCompany,
                          formReceiptDate,
                          isEditMode,
                          formReceiptNo,
                        )
                      }
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 font-mono text-xs font-semibold bg-white dark:bg-slate-800",
                      (duplicateInvoiceError || (feedbackMsg?.type === "error" && (feedbackMsg.text.includes("ใบส่งของ") || feedbackMsg.text.includes("ใบกำกับ")))) &&
                      "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                    )}
                  />
                  {duplicateInvoiceError && (
                    <span className="text-[10px] font-bold text-rose-600 shrink-0">ซ้ำ!</span>
                  )}
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    วันที่ใบกำกับ
                  </label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker
                      disabled={!canEditFields}
                      value={formTaxInvoiceDate}
                      onChange={setFormTaxInvoiceDate}
                    />
                  </div>
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    ผู้ติดต่อ
                  </label>
                  <Input
                    disabled={!canEditFields}
                    maxLength={20}
                    value={formContactPerson}
                    onChange={(e) => setFormContactPerson(e.target.value)}
                    className="h-7 flex-1 min-w-0 text-xs bg-white dark:bg-slate-800"
                  />
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    หมายเหตุ
                  </label>
                  <Input
                    disabled={!canEditFields}
                    maxLength={50}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    className="h-7 flex-1 min-w-0 text-xs bg-white dark:bg-slate-800"
                  />
                </div>
              </div>

              {(duplicateInvoiceError || (feedbackMsg && feedbackMsg.type === "error")) && (
                <div className="mt-1 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{duplicateInvoiceError || feedbackMsg?.text}</span>
                </div>
              )}
            </div>

            {/* CARD 2: 2. รายการสินค้าในใบรับสินค้าทั่วไป + G/L Tab */}
            <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
              {/* Card 2 Header Bar matching APM110 / APM120 / APM130 */}
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFormTab("items")}
                    className={cn(
                      "flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold transition-colors cursor-pointer",
                      formTab === "items"
                        ? "bg-blue-600 text-white shadow-xs"
                        : "text-slate-600 hover:bg-slate-200/70 dark:text-slate-300"
                    )}
                  >
                    <PackageCheck className="w-3.5 h-3.5" />
                    <span>2. รายการสินค้าในใบรับสินค้าทั่วไป</span>
                    <span className="ml-1 px-1.5 py-0.2 rounded-full bg-white/20 text-[10px] font-mono">
                      {formLines.length} รายการ
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormTab("gl")}
                    className={cn(
                      "flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold transition-colors cursor-pointer",
                      formTab === "gl"
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "text-slate-600 hover:bg-slate-200/70 dark:text-slate-300"
                    )}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>การลงบัญชีแยกประเภท</span>
                    <span className="ml-1 px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-mono">
                      {glLines.length}
                    </span>
                  </button>
                </div>

                {/* Right: Search in items + Add Line button */}
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-500">ค้นหา:</span>
                    <Input
                      value={itemSearchText}
                      onChange={(e) => setItemSearchText(e.target.value)}
                      className="h-7 text-xs w-40 bg-white dark:bg-slate-900 border-slate-300"
                    />
                  </div>

                  {formTab === "items" && canEditFields && (
                    <Button
                      size="sm"
                      type="button"
                      onClick={handleAddLine}
                      className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-xs gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> + เพิ่มรายการสินค้า
                    </Button>
                  )}
                </div>
              </div>

              {/* TAB 1: รายการสินค้า */}
              {formTab === "items" && (
                <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                  <div className="flex-1 min-h-0 overflow-auto">
                    <Table className="w-full">
                      <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 sticky top-0 z-10">
                        <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-700">
                          <TableHead rowSpan={2} className="w-10 h-auto text-center align-middle px-1 py-1">ลำดับ</TableHead>
                          <TableHead rowSpan={2} className="w-24 h-auto text-center align-middle px-1 py-1 border-l border-slate-200 dark:border-slate-700">รหัสสินค้า</TableHead>
                          <TableHead rowSpan={2} className="min-w-[140px] h-auto text-left align-middle px-1.5 py-1 border-l border-slate-200 dark:border-slate-700">ชื่อสินค้า</TableHead>
                          <TableHead rowSpan={2} className="w-16 h-auto text-center align-middle px-0.5 py-1 border-l border-slate-200 dark:border-slate-700">รหัสสี</TableHead>
                          <TableHead rowSpan={2} className="w-44 h-auto text-center align-middle px-1 py-1 border-l border-slate-200 dark:border-slate-700">คัสซี / เลขตัวถัง</TableHead>
                          <TableHead rowSpan={2} className="w-24 h-auto text-center align-middle px-1 py-1 border-l border-slate-200 dark:border-slate-700">เลขเครื่อง</TableHead>
                          <TableHead colSpan={2} className="h-auto text-center px-1 py-0.5 border-l border-slate-200 dark:border-slate-700">ปริมาณ</TableHead>
                          <TableHead colSpan={2} className="h-auto text-center px-1 py-0.5 border-l border-slate-200 dark:border-slate-700">ราคา/หน่วย</TableHead>
                          <TableHead rowSpan={2} className="w-28 h-auto text-right align-middle px-1.5 py-1 border-l border-slate-200 dark:border-slate-700">จำนวนเงิน</TableHead>
                          <TableHead rowSpan={2} className="w-32 h-auto text-left align-middle px-1.5 py-1 border-l border-slate-200 dark:border-slate-700">คำอธิบายรายการ</TableHead>
                          <TableHead rowSpan={2} className="w-18 h-auto text-center align-middle px-1 py-1 border-l border-slate-200 dark:border-slate-700">สถานะ</TableHead>
                          {canEditFields && <TableHead rowSpan={2} className="w-8 h-auto text-center align-middle px-0.5 py-1 border-l border-slate-200 dark:border-slate-700">ลบ</TableHead>}
                        </TableRow>
                        <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold">
                          <TableHead className="w-16 h-auto text-center px-1 py-0.5 border-l border-slate-200 dark:border-slate-700">#1</TableHead>
                          <TableHead className="w-14 h-auto text-center px-1 py-0.5 border-l border-slate-200 dark:border-slate-700">#2</TableHead>
                          <TableHead className="w-28 h-auto text-center px-1 py-0.5 border-l border-slate-200 dark:border-slate-700">#1</TableHead>
                          <TableHead className="w-16 h-auto text-center px-1 py-0.5 border-l border-slate-200 dark:border-slate-700">#2</TableHead>
                        </TableRow>
                      </TableHeader>

                      <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                        {displayedLines.map((line, index) => {
                          const originalIndex = line.originalIndex ?? index
                          const lineAmount = (Number(line.received_qty) || 0) * (Number(line.unit_cost) || 0)
                          const isRowLocked = !canEditFields || line.status === "I"

                          return (
                            <TableRow
                              key={`line-${originalIndex}`}
                              className={cn(
                                "divide-x divide-slate-100 dark:divide-slate-800/60 hover:bg-slate-50/50",
                                isRowLocked && "bg-red-50/30 dark:bg-red-950/10"
                              )}
                            >
                              {/* 1. ลำดับ */}
                              <TableCell
                                className={cn(
                                  "text-center font-mono px-1 py-1",
                                  isRowLocked
                                    ? "text-red-700 dark:text-red-400 font-bold"
                                    : "font-medium text-slate-600 dark:text-slate-400"
                                )}
                              >
                                {originalIndex + 1}
                              </TableCell>

                              {/* 2. รหัสสินค้า */}
                              <TableCell className="text-center px-1 py-1">
                                <div className="relative flex items-center">
                                  <Input
                                    disabled={isRowLocked}
                                    value={line.item_code}
                                    onChange={(e) => handleLineChange(originalIndex, "item_code", e.target.value)}
                                    onBlur={() => handleItemCodeBlur(originalIndex)}
                                    onKeyDown={(e) => {
                                      if (isRowLocked) return
                                      if (e.key === "Enter") {
                                        e.preventDefault()
                                        handleItemCodeBlur(originalIndex)
                                      } else if (e.key === "F4") {
                                        e.preventDefault()
                                        e.stopPropagation()
                                        handleOpenItemModal(originalIndex)
                                      }
                                    }}
                                    className={cn(
                                      "h-7 text-xs font-mono font-bold text-center px-1 pr-6 w-full bg-white dark:bg-slate-800",
                                      isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed pr-1 text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                    )}
                                  />
                                  {!isRowLocked && (
                                    <button
                                      type="button"
                                      tabIndex={-1}
                                      onClick={() => handleOpenItemModal(originalIndex)}
                                      title="ค้นหารหัสสินค้า (F4)"
                                      className="absolute right-1 text-slate-400 hover:text-blue-600 p-0.5"
                                    >
                                      <Search className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </TableCell>

                              {/* 3. ชื่อสินค้า (Readonly Dark Red font per Rule 5) */}
                              <TableCell className="text-left px-1 py-1">
                                <Input
                                  readOnly
                                  disabled
                                  tabIndex={-1}
                                  value={line.item_name || ""}
                                  title={line.item_name || ""}
                                  className={cn(
                                    "h-7 text-xs font-bold px-1.5 w-full bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-red-700 dark:text-red-400 truncate [&:disabled]:[-webkit-text-fill-color:currentColor]",
                                    isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed"
                                  )}
                                />
                              </TableCell>

                              {/* 4. รหัสสี */}
                              <TableCell className="text-center px-0.5 py-1">
                                <div className="relative flex items-center">
                                  <Input
                                    disabled={isRowLocked}
                                    value={line.color_code || ""}
                                    maxLength={4}
                                    onChange={(e) => handleLineChange(originalIndex, "color_code", e.target.value.toUpperCase())}
                                    onKeyDown={(e) => {
                                      if (isRowLocked) return
                                      if (e.key === "F4") {
                                        e.preventDefault()
                                        e.stopPropagation()
                                        setActiveLineIndex(originalIndex)
                                        setColorModalSearch(line.color_code || "")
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
                                        setActiveLineIndex(originalIndex)
                                        setColorModalSearch(line.color_code || "")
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

                              {/* 5. คัสซี / เลขตัวถัง */}
                              <TableCell className="text-center px-1 py-1">
                                <div className="relative flex items-center">
                                  <Input
                                    disabled={isRowLocked}
                                    value={line.chassis_no || ""}
                                    maxLength={20}
                                    onChange={(e) => handleLineChange(originalIndex, "chassis_no", e.target.value.toUpperCase())}
                                    onBlur={async (e) => {
                                      if (isRowLocked) return
                                      const match = await lookupExactChassis(e.target.value)
                                      if (match) applyChassisToLine(originalIndex, match)
                                    }}
                                    onKeyDown={async (e) => {
                                      if (isRowLocked) return
                                      if (e.key === "F4") {
                                        e.preventDefault()
                                        e.stopPropagation()
                                        setActiveLineIndex(originalIndex)
                                        setChassisModalSearch(line.chassis_no || "")
                                        setChassisModalOpen(true)
                                      } else if (e.key === "Enter") {
                                        e.preventDefault()
                                        const match = await lookupExactChassis((e.target as HTMLInputElement).value)
                                        if (match) applyChassisToLine(originalIndex, match)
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
                                        setActiveLineIndex(originalIndex)
                                        setChassisModalSearch(line.chassis_no || "")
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

                              {/* 6. เลขเครื่อง */}
                              <TableCell className="text-center px-1 py-1">
                                <Input
                                  disabled={isRowLocked}
                                  value={line.engine_no || ""}
                                  maxLength={20}
                                  onChange={(e) => handleLineChange(originalIndex, "engine_no", e.target.value)}
                                  className={cn(
                                    "h-7 text-xs font-mono text-center px-1 w-full bg-white dark:bg-slate-800",
                                    isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                  )}
                                />
                              </TableCell>

                              {/* 7. จำนวน (#1) */}
                              <TableCell className="text-right px-1 py-1">
                                <AS400AmountInput
                                  decimals={0}
                                  disabled={isRowLocked}
                                  value={line.received_qty}
                                  onChange={(val) => handleLineChange(originalIndex, "received_qty", Math.max(0, Math.round(val)))}
                                  className={cn(
                                    "h-7 text-xs font-mono text-right px-1 w-full bg-white dark:bg-slate-800",
                                    isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                  )}
                                />
                              </TableCell>

                              {/* 8. จำนวน (#2) */}
                              <TableCell className="text-right px-1 py-1">
                                <AS400AmountInput
                                  decimals={0}
                                  disabled={isRowLocked || effectiveCvt(line.conv_qty) <= 1}
                                  value={line.received_qty2 || 0}
                                  onChange={(val) => handleLineChange(originalIndex, "received_qty2", Math.max(0, Math.round(val)))}
                                  onBlur={() => handleNormalizeLineQty(originalIndex)}
                                  className={cn(
                                    "h-7 text-xs font-mono text-right px-1 w-full bg-white dark:bg-slate-800",
                                    (isRowLocked || effectiveCvt(line.conv_qty) <= 1) && "bg-slate-100 dark:bg-slate-800 cursor-not-allowed text-slate-400"
                                  )}
                                />
                              </TableCell>

                              {/* 9. ราคา/หน่วย (#1) */}
                              <TableCell className="text-right px-1 py-1">
                                <AS400AmountInput
                                  decimals={2}
                                  disabled={isRowLocked}
                                  value={line.unit_cost}
                                  onChange={(val) => handleLineChange(originalIndex, "unit_cost", Math.max(0, val))}
                                  className={cn(
                                    "h-7 text-xs font-mono text-right px-1 w-full bg-white dark:bg-slate-800",
                                    isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                  )}
                                />
                              </TableCell>

                              {/* 10. ราคา (#2) - 3 ตำแหน่งตาม AS/400 */}
                              <TableCell className="text-right px-1 py-1">
                                <AS400AmountInput
                                  decimals={3}
                                  disabled={isRowLocked || effectiveCvt(line.conv_qty) <= 1}
                                  value={line.unit_cost2 || 0}
                                  onChange={(val) => handleLineChange(originalIndex, "unit_cost2", Math.max(0, val))}
                                  className={cn(
                                    "h-7 text-xs font-mono text-right px-1 w-full bg-white dark:bg-slate-800",
                                    (isRowLocked || effectiveCvt(line.conv_qty) <= 1) && "bg-slate-100 dark:bg-slate-800 cursor-not-allowed text-slate-400"
                                  )}
                                />
                              </TableCell>

                              {/* 11. จำนวนเงิน (บาท) */}
                              <TableCell
                                className={cn(
                                  "text-right px-1.5 py-1 font-mono font-bold",
                                  isRowLocked
                                    ? "text-red-700 dark:text-red-400 font-bold"
                                    : "text-slate-900 dark:text-slate-100"
                                )}
                              >
                                {formatCurrency(lineAmount)}
                              </TableCell>

                              {/* 12. คำอธิบายรายการ */}
                              <TableCell className="text-left px-1.5 py-1">
                                <Input
                                  disabled={isRowLocked}
                                  value={line.notes || ""}
                                  maxLength={25}
                                  onChange={(e) => handleLineChange(originalIndex, "notes", e.target.value)}
                                  className={cn(
                                    "h-7 text-xs px-1.5 w-full bg-white dark:bg-slate-800",
                                    isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                  )}
                                />
                              </TableCell>

                              {/* 13. สถานะ */}
                              <TableCell className="text-center px-1 py-1">
                                {canEditFields && !isRowLocked ? (
                                  <select
                                    value={line.status === "I" ? "I" : "A"}
                                    onChange={(e) => handleLineChange(originalIndex, "status", e.target.value)}
                                    className={cn(
                                      "h-7 text-xs font-semibold rounded border px-1.5 py-0 w-full focus:outline-none",
                                      line.status === "I"
                                        ? "bg-rose-50 text-rose-700 border-rose-300"
                                        : "bg-emerald-50 text-emerald-700 border-emerald-300"
                                    )}
                                  >
                                    <option value="A">ปกติ</option>
                                    <option value="I">ยกเลิก</option>
                                  </select>
                                ) : (
                                  <span
                                    className={cn(
                                      "inline-block text-[11px] font-bold px-2 py-0.5 rounded-full border",
                                      "bg-red-50 text-red-700 border-red-300 dark:bg-red-950/40 dark:text-red-400"
                                    )}
                                  >
                                    {line.status === "I" ? "ยกเลิก" : "ปกติ"}
                                  </span>
                                )}
                              </TableCell>

                              {/* 14. ลบ */}
                              {canEditFields && (
                                <TableCell className="text-center px-0.5 py-1">
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    type="button"
                                    onClick={() => handleRemoveLine(originalIndex)}
                                    className="h-6 w-6 p-0 mx-auto text-red-600 hover:text-red-700 hover:bg-red-50 flex items-center justify-center"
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
                </div>
              )}

              {/* TAB 2: การลงบัญชีแยกประเภท (G/L - GSKGT1) */}
              {formTab === "gl" && (
                <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                  <div className="shrink-0 p-2 px-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[11px]">
                        ✓ ยอดเดบิต/เครดิตสมดุล (Balanced Dr = Cr)
                      </Badge>
                      <span className="text-xs text-slate-500">
                        บันทึกเข้าผังบัญชีอัตโนมัติ (ตาราง <strong>GSKGT1</strong> สมุดรายวันซื้อ{" "}
                        <strong>{formDocCode === "611" ? "405 (รถยนต์)" : "404 (ทั่วไป/อะไหล่)"}</strong>)
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 overflow-auto">
                    <Table>
                      <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 sticky top-0 z-10">
                        <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700">
                          <TableHead className="w-14 text-center px-1 py-1.5">ลำดับ</TableHead>
                          <TableHead className="w-24 text-center px-1.5 py-1.5">สาขา/แผนก</TableHead>
                          <TableHead className="w-28 text-center px-1.5 py-1.5">รหัสบัญชี</TableHead>
                          <TableHead className="min-w-[220px] text-left px-2 py-1.5">ชื่อบัญชี / คำอธิบายรายการ (G/L Narrative)</TableHead>
                          <TableHead className="w-32 text-right px-2 py-1.5 font-bold">เดบิต (Dr)</TableHead>
                          <TableHead className="w-32 text-right px-2 py-1.5 font-bold">เครดิต (Cr)</TableHead>
                          <TableHead className="w-16 text-center px-1 py-1.5">สถานะ</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                        {glLines.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={7} className="text-center py-10 text-slate-400">
                              ยังไม่มีรายการลงบัญชี (ระบบจะคำนวณอัตโนมัติเมื่อระบุรายการสินค้า)
                            </TableCell>
                          </TableRow>
                        ) : (
                          glLines.map((g, idx) => (
                            <TableRow key={`gl-row-${idx}`} className="divide-x divide-slate-100 dark:divide-slate-800/60">
                              <TableCell className="text-center font-mono py-1.5 px-1 text-slate-500">{g.rc_no}</TableCell>
                              <TableCell className="text-center font-mono font-semibold py-1.5">{g.prefix_code}</TableCell>
                              <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1.5">{g.account_code}</TableCell>
                              <TableCell className="py-1.5 px-2">
                                <div className="font-medium text-slate-800 dark:text-slate-200">{g.account_name}</div>
                                <div className="text-[11px] text-slate-400 font-mono truncate max-w-md">{g.description}</div>
                              </TableCell>
                              <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100 py-1.5 px-2">
                                {g.debit > 0 ? formatCurrency(g.debit) : ""}
                              </TableCell>
                              <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100 py-1.5 px-2">
                                {g.credit > 0 ? formatCurrency(g.credit) : ""}
                              </TableCell>
                              <TableCell className="text-center py-1.5 px-1">
                                <span className="inline-block text-[11px] font-medium px-2 py-0.5 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-300">
                                  ปกติ
                                </span>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}

              {/* 4-Box Summary Footer matching APM110 / APM120 / APM130 Gold Standard */}
              <div className="shrink-0 px-3 py-2 bg-slate-50/70 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  จำนวนเงินตัวอักษร:{" "}
                  <strong className="text-blue-700 dark:text-blue-400 font-bold">
                    ( {calculatedNetAmount > 0 ? thaiBahtText(calculatedNetAmount) : "ศูนย์บาทถ้วน"} )
                  </strong>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Box 1: มูลค่าสินค้าก่อนภาษี */}
                  <div className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-right min-w-[125px]">
                    <div className="text-[10px] text-slate-500">มูลค่าสินค้าก่อนภาษี</div>
                    <div className="font-mono font-bold text-xs text-slate-900 dark:text-white">
                      {formatCurrency(calculatedBeforeVat)}
                    </div>
                  </div>

                  {/* Box 2: ส่วนลด */}
                  <div className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-right min-w-[95px]">
                    <div className="text-[10px] text-slate-500">ส่วนลด</div>
                    <div className="font-mono font-bold text-xs text-slate-900 dark:text-white">0.00</div>
                  </div>

                  {/* Box 3: ภาษีมูลค่าเพิ่ม (7%) */}
                  <div className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-right min-w-[120px]">
                    <div className="text-[10px] text-slate-500">ภาษีมูลค่าเพิ่ม (7%)</div>
                    <div className="font-mono font-bold text-xs text-slate-900 dark:text-white">
                      {formatCurrency(calculatedVatAmount)}
                    </div>
                  </div>

                  {/* Box 4: รวมเงินทั้งสิ้น */}
                  <div className="px-3.5 py-1 rounded border border-blue-200 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/40 text-right min-w-[135px]">
                    <div className="text-[10px] text-blue-700 dark:text-blue-300 font-medium">รวมเงินทั้งสิ้น</div>
                    <div className="font-mono font-bold text-sm text-blue-700 dark:text-blue-300">
                      {formatCurrency(calculatedNetAmount)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Detail Pinned Bottom Action Bar (Matching APM110 / APM120 / APM130) */}
          <div className="shrink-0 bg-card border-t border-border px-4 py-2 flex items-center justify-between shadow-xs">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewMode("list")}
              className="h-7 text-xs gap-1.5 text-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> กลับหน้าเดิม
            </Button>

            <div className="text-[11px] text-muted-foreground font-mono hidden sm:block">
              Entry User : {formCreatedBy || "Admin"} : {formReceiptDate || getTodayAS400Date()} | Status :{" "}
              {selectedReceiptItem?.status === "I" ? "ยกเลิก" : "ปกติ"}
            </div>

            <div className="flex items-center gap-2">
              {isEditMode && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="h-7 text-xs gap-1.5 text-blue-600 border-blue-200 hover:bg-blue-50"
                >
                  <Printer className="h-3.5 w-3.5" /> พิมพ์เอกสาร
                </Button>
              )}

              {canEditFields && (
                <Button
                  size="sm"
                  disabled={submitting || formLines.length === 0 || Boolean(duplicateInvoiceError)}
                  title={duplicateInvoiceError || "บันทึกข้อมูลใบรับสินค้า"}
                  onClick={handleSaveReceipt}
                  className={cn(
                    "h-7 px-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs gap-1.5 shadow-xs",
                    duplicateInvoiceError && "opacity-60 cursor-not-allowed bg-rose-600 hover:bg-rose-600"
                  )}
                >
                  <Check className="h-3.5 w-3.5" />
                  {submitting ? "กำลังบันทึก..." : "บันทึก"}
                </Button>
              )}

              {isEditMode && formIsCancellable && (detailMode === "CANCEL" || detailMode === "EDIT") && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsCancelModalOpen(true)}
                  className="h-7 text-xs gap-1.5 text-rose-600 border-rose-300 hover:bg-rose-50 font-semibold"
                >
                  <XCircle className="h-3.5 w-3.5" /> ขอยกเลิก (F4)
                </Button>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-7 text-xs text-slate-700 dark:text-slate-200"
              >
                ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL: พิมพ์ใบรับสินค้าไม่อ้างอิง PO (Print Voucher APM140P — Rule 23)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent showClose={false} className="max-w-4xl max-h-[90vh] overflow-y-auto bg-white text-slate-900">
          <DialogHeader>
            <div className="flex items-center justify-between gap-2">
              <DialogTitle className="text-base font-bold flex items-center gap-2">
                <Printer className="h-4 w-4 text-blue-600" />
                ตัวอย่างก่อนพิมพ์ — ใบรับสินค้าทั่วไปไม่อ้างอิงใบสั่งซื้อ
              </DialogTitle>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={printTab === "doc" ? "default" : "outline"}
                  onClick={() => setPrintTab("doc")}
                  className="h-7 text-xs gap-1"
                >
                  <FileText className="h-3.5 w-3.5" /> ใบรับสินค้า
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={printTab === "gl" ? "default" : "outline"}
                  onClick={() => setPrintTab("gl")}
                  className="h-7 text-xs gap-1"
                >
                  <FileText className="h-3.5 w-3.5" /> รายการลงบัญชี
                </Button>
              </div>
            </div>
          </DialogHeader>

          {printTab === "gl" ? (
            <StandardGlPrintView
              id="apm140-print-gl"
              voucherTitle="ใบสำคัญรับสินค้าทั่วไป และรายการลงบัญชีแยกประเภท"
              docNo={formatDocNo(formReceiptNo || selectedReceiptItem?.receipt_no)}
              docDate={formReceiptDate || selectedReceiptItem?.receipt_date_formatted || "-"}
              metaLines={[
                { label: "ผู้จำหน่าย", value: `${formVendorCode || selectedReceiptItem?.vendor_code || ""} — ${formVendorName || selectedReceiptItem?.vendor_name || ""}` },
                { label: "เลขที่ใบกำกับภาษี", value: formTaxInvoiceNo || selectedReceiptItem?.tax_invoice_no },
              ]}
              lines={glLines}
            />
          ) : (
            <div
              id="printable-area"
              className="p-6 bg-white text-slate-900 border rounded-lg shadow-sm text-xs font-sans space-y-4"
            >
              <div className="border-b pb-3 flex justify-between items-start">
                <div>
                  <h2 className="text-base font-bold text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                  <p className="text-slate-600 text-[11px]">
                    สำนักงานใหญ่ (00) · ระบบรับสินค้าทั่วไปไม่อ้างอิงใบสั่งซื้อ (APM140)
                  </p>
                </div>
                <div className="text-right">
                  <div className="inline-block bg-slate-900 text-white font-mono text-sm font-bold px-3 py-1 rounded">
                    ใบรับสินค้า (RECEIPT VOUCHER)
                  </div>
                  <div className="mt-1 font-mono text-xs text-slate-700">
                    ประเภท: <strong>{formDocCode || selectedReceiptItem?.doc_code}</strong> (Non-PO)
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded border text-xs">
                <div className="space-y-1">
                  <div>
                    <span className="text-slate-500">เลขที่ใบรับของ:</span>{" "}
                    <strong className="font-mono text-blue-700 text-sm">
                      {formatDocNo(formReceiptNo || selectedReceiptItem?.receipt_no)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">วันที่รับของ:</span>{" "}
                    <strong className="font-mono">{formReceiptDate || selectedReceiptItem?.receipt_date_formatted}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">ผู้จำหน่าย:</span>{" "}
                    <strong>{formVendorCode || selectedReceiptItem?.vendor_code}</strong> —{" "}
                    {formVendorName || selectedReceiptItem?.vendor_name}
                  </div>
                </div>

                <div className="space-y-1">
                  <div>
                    <span className="text-slate-500">เลขที่ใบกำกับภาษี:</span>{" "}
                    <strong className="font-mono">{formTaxInvoiceNo || selectedReceiptItem?.tax_invoice_no || "-"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">วันที่ใบกำกับภาษี:</span>{" "}
                    <strong className="font-mono">
                      {formTaxInvoiceDate || selectedReceiptItem?.tax_invoice_date_formatted || "-"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">คลังรับสินค้า:</span>{" "}
                    <strong className="font-mono">{formWarehouse || selectedReceiptItem?.warehouse_code}</strong>
                  </div>
                </div>
              </div>

              <Table className="text-xs border">
                <TableHeader className="bg-slate-100">
                  <TableRow>
                    <TableHead className="w-10 text-center">ลำดับ</TableHead>
                    <TableHead className="w-32">รหัสสินค้า</TableHead>
                    <TableHead>รายละเอียดสินค้า</TableHead>
                    <TableHead className="w-32">เลขตัวถัง / แชสซี</TableHead>
                    <TableHead className="w-16 text-right">จำนวน</TableHead>
                    <TableHead className="w-24 text-right">ราคา/หน่วย</TableHead>
                    <TableHead className="w-28 text-right">จำนวนเงิน (บาท)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {formLines.map((line, idx) => (
                    <TableRow key={`prn-${idx}`}>
                      <TableCell className="text-center font-mono py-1.5">{idx + 1}</TableCell>
                      <TableCell className="font-mono font-bold py-1.5">{line.item_code}</TableCell>
                      <TableCell className="py-1.5">{line.item_name || line.item_code}</TableCell>
                      <TableCell className="font-mono text-[11px] py-1.5">{line.chassis_no || "-"}</TableCell>
                      <TableCell className="text-right font-mono py-1.5">{line.received_qty}</TableCell>
                      <TableCell className="text-right font-mono py-1.5">{formatCurrency(line.unit_cost)}</TableCell>
                      <TableCell className="text-right font-mono font-bold py-1.5">
                        {formatCurrency(line.received_qty * line.unit_cost)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="flex justify-between items-start pt-2">
                <div className="text-xs text-slate-600">
                  จำนวนเงินตัวอักษร: <strong>( {thaiBahtText(calculatedNetAmount)} )</strong>
                </div>
                <div className="text-right space-y-1 font-mono text-xs">
                  <div>มูลค่าก่อนภาษี: {formatCurrency(calculatedBeforeVat)} บาท</div>
                  <div>ภาษีมูลค่าเพิ่ม (7%): {formatCurrency(calculatedVatAmount)} บาท</div>
                  <div className="text-sm font-bold">ยอดรวมสุทธิ: {formatCurrency(calculatedNetAmount)} บาท</div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="p-3 border-t bg-slate-50 flex justify-between items-center">
            <span className="text-xs text-slate-500">ตรวจสอบความถูกต้องก่อนสั่งพิมพ์</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setIsPrintModalOpen(false)}>
                ปิดหน้าต่าง
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  printTab === "gl"
                    ? printElement(
                      "apm140-print-gl",
                      `รายการลงบัญชี #${formatDocNo(formReceiptNo || selectedReceiptItem?.receipt_no)}`
                    )
                    : printElement(
                      "printable-area",
                      `ใบรับสินค้าทั่วไป #${formatDocNo(formReceiptNo || selectedReceiptItem?.receipt_no)}`
                    )
                }
                className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5 text-xs"
              >
                <Printer className="h-3.5 w-3.5" />
                สั่งพิมพ์เอกสาร
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          MODAL: ยืนยันยกเลิกใบรับสินค้า (Cancel Confirmation F4)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isCancelModalOpen} onOpenChange={setIsCancelModalOpen}>
        <DialogContent showClose={false} className="max-w-md bg-white dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-rose-600 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              ยืนยันการยกเลิกใบรับสินค้า #{formatDocNo(formReceiptNo || selectedReceiptNo)}
            </DialogTitle>
          </DialogHeader>

          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            คุณแน่ใจหรือไม่ว่าต้องการยกเลิกใบรับสินค้าทั่วไปเลขที่{" "}
            <strong>#{formatDocNo(formReceiptNo || selectedReceiptNo)}</strong>?
            <br />• สถานะเอกสารใน <strong>BIKPT1</strong>, <strong>BIKIT1</strong>, <strong>BIKYM1</strong> และ{" "}
            <strong>GSKGT1</strong> จะถูกเปลี่ยนเป็น <strong>ยกเลิก</strong> ทันที
          </p>

          <DialogFooter className="gap-2 pt-3">
            <Button variant="outline" size="sm" onClick={() => setIsCancelModalOpen(false)}>
              ย้อนกลับ
            </Button>
            <Button
              size="sm"
              disabled={submitting}
              onClick={handleCancelReceipt}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs"
            >
              {submitting ? "กำลังยกเลิก..." : "ยืนยันยกเลิกใบรับสินค้า"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          MODAL: ค้นหาผู้แทนจำหน่าย / เจ้าหนี้ (Vendor Search Modal F2)
      ───────────────────────────────────────────────────────────── */}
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
                    <TableHead className="w-24 text-center font-bold">รหัสผู้ขาย</TableHead>
                    <TableHead className="font-bold">ชื่อผู้แทนจำหน่าย / เจ้าหนี้</TableHead>
                    <TableHead className="w-28 text-center font-bold">เครดิตเทอม</TableHead>
                    <TableHead className="w-20 text-center font-bold">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingVendors ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-slate-500">
                        <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-1 text-blue-600" />
                        กำลังค้นหาข้อมูล...
                      </TableCell>
                    </TableRow>
                  ) : vendorList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-slate-400">
                        ไม่พบข้อมูลผู้แทนจำหน่าย
                      </TableCell>
                    </TableRow>
                  ) : (
                    vendorList.map((v: any) => (
                      <TableRow
                        key={v.vendor_code}
                        onDoubleClick={() => handleSelectVendor(v)}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400">
                          {v.vendor_code}
                        </TableCell>
                        <TableCell className="font-medium text-slate-800 dark:text-slate-200">
                          {v.vendor_name_th || v.vendor_name_en || "-"}
                        </TableCell>
                        <TableCell className="text-center font-mono">{v.credit_term || 30} วัน</TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            onClick={() => handleSelectVendor(v)}
                            className="h-6 text-[10px] px-2.5 bg-blue-600 hover:bg-blue-700 text-white"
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
            <Button variant="outline" size="sm" onClick={() => setVendorModalOpen(false)} className="h-7 text-xs">
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          MODAL: ค้นหาสินค้า / อะไหล่ (Item Search Modal F4)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={itemModalOpen} onOpenChange={setItemModalOpen}>
        <DialogContent className="max-w-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <PackageCheck className="w-5 h-5 text-emerald-600" />
              <span>{formDocCode === "611" ? "ค้นหาข้อมูลรถยนต์" : "ค้นหาข้อมูลสินค้า / อะไหล่"}</span>
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-3 text-xs my-2">
            <div className="relative w-full">
              <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                autoFocus
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                className="pl-8 text-xs h-8 bg-white dark:bg-slate-800"
              />
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded max-h-72 overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 text-[11px] sticky top-0">
                  <TableRow>
                    <TableHead className="w-28 text-center font-bold">รหัสสินค้า</TableHead>
                    <TableHead className="font-bold">ชื่อสินค้า</TableHead>
                    <TableHead className="w-24 text-right font-bold">ราคาทุนมาตรฐาน</TableHead>
                    <TableHead className="w-20 text-center font-bold">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingItems ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-slate-500">
                        <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-1 text-emerald-600" />
                        กำลังค้นหาข้อมูลสินค้า...
                      </TableCell>
                    </TableRow>
                  ) : itemList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-slate-400">
                        ไม่พบข้อมูลสินค้า
                      </TableCell>
                    </TableRow>
                  ) : (
                    itemList.map((it: any) => (
                      <TableRow
                        key={it.product_code}
                        onDoubleClick={() => handleSelectItem(it)}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <TableCell className="text-center font-mono font-bold text-slate-900 dark:text-slate-100">
                          {it.product_code}
                        </TableCell>
                        <TableCell className="font-medium text-slate-800 dark:text-slate-200">
                          {it.name_th || it.name_en || "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(it.cost1 || 0)}</TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            onClick={() => handleSelectItem(it)}
                            className="h-6 text-[10px] px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white"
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
            <Button variant="outline" size="sm" onClick={() => setItemModalOpen(false)} className="h-7 text-xs">
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ColorLookupModal
        open={colorModalOpen}
        onOpenChange={setColorModalOpen}
        colors={colors}
        initialSearch={colorModalSearch}
        onSelect={(c) => {
          if (activeLineIndex !== null) {
            handleLineChange(activeLineIndex, "color_code", c.code)
          }
        }}
      />

      <ChassisLookupModal
        open={chassisModalOpen}
        onOpenChange={setChassisModalOpen}
        initialSearch={chassisModalSearch}
        onSelect={(v) => {
          if (activeLineIndex !== null) {
            applyChassisToLine(activeLineIndex, v)
          }
        }}
      />
    </div>
  )
}
