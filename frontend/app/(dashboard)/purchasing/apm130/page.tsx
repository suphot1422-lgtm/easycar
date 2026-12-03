"use client"

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ArrowLeft,
  ChevronLeft, ChevronRight, Check, XCircle,
  Printer, AlertTriangle, AlertCircle, Eye, Plus, FileText,
  Truck, PackageCheck, Building2, Layers, Trash2, Edit3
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
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { StandardGlPrintView } from "@/components/StandardGlPrintView"
import { ChassisLookupModal, ChassisLookupItem, lookupExactChassis } from "@/components/lookups/ChassisLookupModal"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { calcLevel2FromLevel1, effectiveCvt, formatDecimal, normalizeDualQty } from "@/lib/unit-conversion"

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

interface ReceiptItem {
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
  delivery_date?: number
  delivery_date_formatted?: string
  due_date?: number
  due_date_formatted?: string
  credit_term?: number
  dept_code: string
  dept_name?: string
  invoice_no: string
  chassis_no: string
  vendor_code: string
  vendor_name: string
  po_doc_code?: string
  po_no: number
  po_date?: number
  po_date_formatted?: string
  item_code: string
  item_name: string
  color_code?: string
  remark?: string
  order_qty: number
  received_qty: number
  balance_qty: number
  unit_cost: number
  received_amount: number
  amount_before_vat?: number
  amount_after_vat?: number
  vat_amount?: number
  warehouse_code: string
  created_by?: string
  vat_flag?: string
  vat_type?: string
  is_editable?: boolean
  is_cancellable?: boolean
  ap_status?: string
  lock_reason?: string
}

interface PendingPOItem {
  po_no: number
  seq_no: number
  po_date: number
  po_date_formatted: string
  company_code: string
  branch_code: string
  dept_code: string
  doc_code: string
  vendor_code: string
  vendor_name: string
  credit_term?: number
  item_code: string
  item_name: string
  color_code: string
  chassis_no: string
  engine_no: string
  order_qty: number
  order_qty1?: number
  order_qty2?: number
  conv_qty?: number
  unit1?: string
  unit2?: string
  received_qty: number
  received_qty1?: number
  received_qty2?: number
  balance_qty: number
  balance_qty1?: number
  balance_qty2?: number
  unit_cost: number
  unit_cost1?: number
  unit_cost2?: number
  warehouse_code: string
  note: string
  vat_flag?: string
}

interface ReceiveLineInput {
  po_no: number
  po_seq_no: number
  item_code: string
  item_name: string
  chassis_no: string
  engine_no: string
  color_code: string
  order_qty: number
  order_qty1?: number
  order_qty2?: number
  already_received_qty: number
  already_received_qty1?: number
  already_received_qty2?: number
  conv_qty?: number
  unit1?: string
  unit2?: string
  balance_qty: number
  balance_qty1?: number
  balance_qty2?: number
  received_qty: number
  received_qty1?: number
  received_qty2?: number
  unit_cost: number
  unit_cost1?: number
  unit_cost1_str?: string
  unit_cost2?: number
  unit_cost2_str?: string
  discount_pct: number
  adjusted_amount: number
  warehouse_code: string
  branch_code: string
  dept_code: string
  note: string
  status?: string
}

interface LookupOption {
  code: string
  name: string
  [key: string]: any
}

function formatDocNo(no: number | string | null | undefined): string {
  if (no === null || no === undefined || no === "") return ""
  const s = String(no).trim()
  if (!s) return ""
  return s.padStart(6, "0")
}

function formatCost(val: number | string | undefined | null): string {
  const num = Number(val || 0)
  return num.toLocaleString("en-US", {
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

function getCurrentTxnMonth(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${mm}/${yy}`
}

function calculateDueDate(baseDateStr: string, creditDays: number): string {
  if (!baseDateStr) return getTodayAS400Date()
  const parts = baseDateStr.split("/")
  if (parts.length !== 3) return baseDateStr
  const dd = parseInt(parts[0], 10)
  const mm = parseInt(parts[1], 10)
  const yy = parseInt(parts[2], 10)
  if (isNaN(dd) || isNaN(mm) || isNaN(yy)) return baseDateStr
  const fullYear = 2000 + yy
  const dt = new Date(fullYear, mm - 1, dd)
  dt.setDate(dt.getDate() + (Number(creditDays) || 0))
  const outD = String(dt.getDate()).padStart(2, "0")
  const outM = String(dt.getMonth() + 1).padStart(2, "0")
  const outY = String(dt.getFullYear()).slice(-2)
  return `${outD}/${outM}/${outY}`
}

export default function APM130Page() {
  const router = useRouter()

  // ── View Mode: "list" (Screen 1) or "detail" (Screen 2) ──
  const [viewMode, setViewMode] = useState<"list" | "detail">("list")
  const [actionTargetMode, setActionTargetMode] = useState<"edit" | "reprint" | "cancel">("edit")
  const [isReadOnly, setIsReadOnly] = useState(false)
  const [formIsEditable, setFormIsEditable] = useState(true)
  const [formLockReason, setFormLockReason] = useState("")

  // ── Screen 1: Filter & Listing State ──
  const [receipts, setReceipts] = useState<ReceiptItem[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmountSum, setTotalAmountSum] = useState(0)
  const [selectedReceiptNo, setSelectedReceiptNo] = useState<number | null>(null)
  const [selectedReceiptItem, setSelectedReceiptItem] = useState<ReceiptItem | null>(null)
  const [page, setPage] = useState(1)
  const pageSize = 10

  // Filter Bar controls (Screen 1) — Default to current month matching APM110 & APM120
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterDept, setFilterDept] = useState("ALL")
  const [filterDocCode, setFilterDocCode] = useState("ALL") // ALL, 611, 614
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
  const [filterDocStatus, setFilterDocStatus] = useState<"ALL" | "A" | "I">("ALL")
  const [filterRvStatus, setFilterRvStatus] = useState<"ALL" | "EDITABLE" | "LOCKED">("ALL")
  const [filterSearch, setFilterSearch] = useState("")

  // ── Lookups ──
  const [companies, setCompanies] = useState<LookupOption[]>([])
  const [branches, setBranches] = useState<LookupOption[]>([])
  const [departments, setDepartments] = useState<LookupOption[]>([])
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])

  // ── Screen 2: Form & Creation State ──
  const [isEditMode, setIsEditMode] = useState(false)
  const [formStatus, setFormStatus] = useState<string>("A")
  const [pendingPOs, setPendingPOs] = useState<PendingPOItem[]>([])
  const [loadingPOs, setLoadingPOs] = useState(false)
  const [itemSearchText, setItemSearchText] = useState("")

  // Header form values (AS/400 SCRN01 - SCRN04 & SCRN07)
  const [formDocCode, setFormDocCode] = useState("611") // 611 = Car, 614 = General
  const [formPeriod, setFormPeriod] = useState(getCurrentTxnMonth())
  const [formCompany, setFormCompany] = useState("99")
  const [formBranch, setFormBranch] = useState("00")
  const [formDept, setFormDept] = useState("01")
  const [formWarehouse, setFormWarehouse] = useState("GD1")
  const [formReceiptNo, setFormReceiptNo] = useState<string>("")
  const [formReceiptDate, setFormReceiptDate] = useState(getTodayAS400Date())
  const [formCreatedBy, setFormCreatedBy] = useState("Admin")

  // Vendor & Delivery Note (SCRN07)
  const [formVendorCode, setFormVendorCode] = useState("")
  const [formVendorName, setFormVendorName] = useState("")
  const [formDeliveryNoteNo, setFormDeliveryNoteNo] = useState("")
  const [duplicateInvoiceError, setDuplicateInvoiceError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [checkingDuplicateInvoice, setCheckingDuplicateInvoice] = useState(false)
  const [formDeliveryDate, setFormDeliveryDate] = useState(getTodayAS400Date())
  const [formCreditTerm, setFormCreditTerm] = useState<number>(30)
  const [formDueDate, setFormDueDate] = useState(() => calculateDueDate(getTodayAS400Date(), 30))
  const [formRemark, setFormRemark] = useState("")
  const [loadingVendor, setLoadingVendor] = useState(false)
  const [vendorModalOpen, setVendorModalOpen] = useState(false)
  const [loadingVendors, setLoadingVendors] = useState(false)
  const [vendorList, setVendorList] = useState<any[]>([])
  const [vendorSearch, setVendorSearch] = useState("")
  const [formVatType, setFormVatType] = useState("1") // 1 = VAT 7%, 2 = Undue, 3 = Ban VAT
  const [formVatPct, setFormVatPct] = useState(7.0)
  const [formVatIncluded, setFormVatIncluded] = useState<"I" | "E" | "N">("I")

  // Line items for goods receipt
  const [formTab, setFormTab] = useState<"items" | "gl">("items")
  const [receiveLines, setReceiveLines] = useState<ReceiveLineInput[]>([])
  const [glLines, setGlLines] = useState<GLLine[]>([])
  const [submitting, setSubmitting] = useState(false)

  // ── Modal State: Reprint Receipt & Cancel Confirmation ──
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)
  const [printTab, setPrintTab] = useState<"doc" | "gl">("doc")
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false)
  const [isPOSelectModalOpen, setIsPOSelectModalOpen] = useState(false)
  const [poModalSearch, setPoModalSearch] = useState("")
  const [chassisModalOpen, setChassisModalOpen] = useState(false)
  const [chassisModalSearch, setChassisModalSearch] = useState("")
  const [activeChassisLineIndex, setActiveChassisLineIndex] = useState<number | null>(null)

  const applyChassisToReceiveLine = (targetIdx: number, v: ChassisLookupItem) => {
    setReceiveLines(prev => prev.map((l, i) => {
      if (i !== targetIdx) return l
      return {
        ...l,
        chassis_no: v.chassis_no,
        engine_no: v.engine_no || l.engine_no,
        color_code: !(l.color_code || "").trim() && v.color_code ? v.color_code : l.color_code,
      }
    }))
  }

  // Filtered branches by company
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

  const formBranches = useMemo(() => {
    let list = branches
    if (formCompany) {
      const filtered = branches.filter((b) => b.company_code === formCompany)
      if (filtered.length > 0) list = filtered
    }
    const seen = new Set<string>()
    return list.filter((b) => {
      const k = b.code || b.branch_code
      if (!k || seen.has(k)) return false
      seen.add(k)
      return true
    })
  }, [branches, formCompany])

  // ── Fetch Lookups ──
  useEffect(() => {
    async function loadLookups() {
      try {
        const res = await fetch(`${API_BASE}/api/purchasing/apm110/lookups`)
        if (res.ok) {
          const data = await res.json()
          setCompanies(data.companies || [])
          setBranches(data.branches || [])
          setDepartments(data.departments || [])
          setWarehouses(data.warehouses || [])
        }
      } catch (err) {
        console.error("Failed to load lookups", err)
      }
    }
    loadLookups()
  }, [])

  // ── Fetch Receipts for Screen 1 ──
  const fetchReceipts = async (overrideFrom?: string, overrideTo?: string) => {
    setLoading(true)
    try {
      const dFrom = overrideFrom !== undefined ? overrideFrom : filterDateFrom
      const dTo = overrideTo !== undefined ? overrideTo : filterDateTo

      const q = new URLSearchParams()
      if (filterCompany !== "ALL") q.append("company_code", filterCompany)
      if (filterBranch !== "ALL") q.append("branch_code", filterBranch)
      if (filterDept !== "ALL") q.append("dept_code", filterDept)
      if (filterDocCode !== "ALL") q.append("doc_code", filterDocCode)
      if (filterRvStatus !== "ALL") q.append("rv_status", filterRvStatus)
      if (dFrom) q.append("date_from", dFrom)
      if (dTo) q.append("date_to", dTo)
      if (filterSearch.trim()) q.append("search", filterSearch.trim())
      q.append("limit", "200")
      q.append("offset", "0")

      const res = await fetch(`${API_BASE}/api/purchasing/apm130/receipts?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        const items: ReceiptItem[] = data.items || []

        setReceipts(items)
        setTotalCount(data.total ?? items.length)
        setTotalAmountSum(data.total_amount ?? 0)

        if (items.length > 0) {
          if (!selectedReceiptNo || !items.find((x: ReceiptItem) => x.receipt_no === selectedReceiptNo)) {
            setSelectedReceiptNo(items[0].receipt_no)
            setSelectedReceiptItem(items[0])
          } else {
            const found = items.find((x: ReceiptItem) => x.receipt_no === selectedReceiptNo)
            if (found) setSelectedReceiptItem(found)
          }
        } else {
          setSelectedReceiptNo(null)
          setSelectedReceiptItem(null)
        }
      }
    } catch (err) {
      console.error("Failed to fetch receipts", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchReceipts()
  }, [filterCompany, filterBranch, filterDept, filterDocCode, filterRvStatus, filterDateFrom, filterDateTo])

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1)
      fetchReceipts()
    }, 350)
    return () => clearTimeout(timer)
  }, [filterSearch])

  // ── Fetch Pending POs for Screen 2 ──
  const fetchPendingPOs = async (
    vendor?: string,
    editReceiptNo?: string | number,
    cmp?: string,
    brn?: string,
    dcd?: string
  ) => {
    setLoadingPOs(true)
    try {
      const q = new URLSearchParams()
      q.append("company_code", cmp || formCompany || "99")
      q.append("branch_code", brn || formBranch || "00")
      const targetVendor = vendor !== undefined ? vendor : formVendorCode
      if (targetVendor && targetVendor.trim() && targetVendor !== "ALL") {
        q.append("vendor_code", targetVendor.trim())
      }
      const docCode = dcd || formDocCode
      const poDoc = docCode === "611" ? "501" : "502"
      q.append("doc_code", poDoc)

      const targetReceiptNo = editReceiptNo !== undefined ? editReceiptNo : (isEditMode ? formReceiptNo : "")
      if (targetReceiptNo) {
        q.append("receipt_no", String(targetReceiptNo))
      }

      const res = await fetch(`${API_BASE}/api/purchasing/apm130/pending-orders?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setPendingPOs(data.items || [])
      }
    } catch (err) {
      console.error("Failed to fetch pending POs", err)
    } finally {
      setLoadingPOs(false)
    }
  }

  const filteredPendingPOs = useMemo(() => {
    let list = pendingPOs
    const selectedKeySet = new Set(receiveLines.map(line => `${String(line.po_no)}-${String(line.po_seq_no)}`))
    list = list.filter(po => !selectedKeySet.has(`${String(po.po_no)}-${String(po.seq_no)}`))

    if (poModalSearch.trim()) {
      const s = poModalSearch.trim().toLowerCase()
      list = list.filter(po =>
        String(po.po_no).includes(s) ||
        formatDocNo(po.po_no).includes(s) ||
        (po.vendor_code || "").toLowerCase().includes(s) ||
        (po.vendor_name || "").toLowerCase().includes(s) ||
        (po.item_code || "").toLowerCase().includes(s) ||
        (po.item_name || "").toLowerCase().includes(s) ||
        (po.chassis_no || "").toLowerCase().includes(s) ||
        (po.engine_no || "").toLowerCase().includes(s)
      )
    }
    return list
  }, [pendingPOs, poModalSearch, receiveLines])

  // Filtered line items in Card 2
  const displayedReceiveLines = useMemo(() => {
    if (!itemSearchText.trim()) return receiveLines
    const s = itemSearchText.trim().toLowerCase()
    return receiveLines.filter(l =>
      formatDocNo(l.po_no).includes(s) ||
      (l.item_code || "").toLowerCase().includes(s) ||
      (l.item_name || "").toLowerCase().includes(s) ||
      (l.chassis_no || "").toLowerCase().includes(s) ||
      (l.engine_no || "").toLowerCase().includes(s) ||
      (l.color_code || "").toLowerCase().includes(s) ||
      (l.note || "").toLowerCase().includes(s)
    )
  }, [receiveLines, itemSearchText])

  // ── Pagination Calculation ──
  const filteredReceipts = useMemo(() => {
    if (filterDocStatus === "ALL") return receipts
    return receipts.filter((r) => (r.status || "A") === filterDocStatus)
  }, [receipts, filterDocStatus])
  const totalPages = Math.ceil(filteredReceipts.length / pageSize) || 1
  const displayedReceipts = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredReceipts.slice(start, start + pageSize)
  }, [filteredReceipts, page, pageSize])

  const fetchNextReceiptNumber = async (docCode = formDocCode, cmp = formCompany, brn = formBranch, rDate = formReceiptDate) => {
    if (isEditMode) return
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm130/next-receipt-number?company_code=${encodeURIComponent(cmp)}&branch_code=${encodeURIComponent(brn)}&doc_code=${encodeURIComponent(docCode)}&receipt_date=${encodeURIComponent(rDate)}`)
      if (res.ok) {
        const data = await res.json()
        if (data.next_receipt_number) {
          setFormReceiptNo(String(data.next_receipt_number))
        }
      }
    } catch (e) {
      console.error("Failed to load next receipt number", e)
    }
  }

  const handleReceiptDateChange = (val: string) => {
    setFormReceiptDate(val)
    const parts = val.split("/")
    if (parts.length === 3 && parts[1] && parts[2]) {
      setFormPeriod(`${parts[1]}/${parts[2]}`)
    }
    if (!isEditMode) {
      fetchNextReceiptNumber(formDocCode, formCompany, formBranch, val)
    }
  }

  // ── Vendor Lookup Handlers ──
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

  // Live Search (1st character, 150ms debounce) for Vendor Modal
  useEffect(() => {
    if (!vendorModalOpen) return
    const timer = setTimeout(() => { handleSearchVendors() }, 150)
    return () => clearTimeout(timer)
  }, [vendorModalOpen, vendorSearch])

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

  const handleSelectVendor = async (vno: string) => {
    const cleanVno = (vno || "").trim()
    if (!cleanVno) {
      setFormVendorName("")
      fetchPendingPOs("")
      return
    }
    setLoadingVendor(true)
    try {
      const res = await fetch(
        `${API_BASE}/api/purchasing/apm110/vendor-info?vendor_code=${encodeURIComponent(cleanVno)}&company_code=${formCompany || "99"}&dept_code=${formDept || "01"}`
      )
      if (res.ok) {
        const vInfo = await res.json()
        setFormError(null)
        setFormVendorCode(vInfo.vendor_code || cleanVno)
        setFormVendorName(vInfo.vendor_name_th || "")
        if (vInfo.credit_term) {
          setFormCreditTerm(Number(vInfo.credit_term) || 30)
          setFormDueDate(calculateDueDate(formDeliveryDate, Number(vInfo.credit_term) || 30))
        }
        fetchPendingPOs(vInfo.vendor_code || cleanVno)
      } else {
        const err = await res.json().catch(() => ({}))
        setFormError(err.detail || `ไม่พบข้อมูลผู้จำหน่ายรหัส ${cleanVno} ในระบบ`)
        setFormVendorName("")
      }
    } catch (e) {
      console.error("Error loading vendor info", e)
      setFormError(`ไม่สามารถดึงข้อมูลผู้จำหน่ายรหัส ${cleanVno} ได้`)
    } finally {
      setLoadingVendor(false)
    }
  }

  // ── Open Screen 2 for New Receipt (F1) ──
  const handleOpenCreate = () => {
    setIsEditMode(false)
    setIsReadOnly(false)
    setFormIsEditable(true)
    setFormLockReason("")
    setFormError(null)
    setDuplicateInvoiceError(null)
    setActionTargetMode("edit")
    setFormStatus("A")
    const todayStr = getTodayAS400Date()
    const periodStr = getCurrentTxnMonth()
    const initDocCode = filterDocCode === "614" ? "614" : "611"
    setFormDocCode(initDocCode)
    setFormCompany(filterCompany !== "ALL" ? filterCompany : "99")
    setFormBranch(filterBranch !== "ALL" ? filterBranch : "00")
    setFormDept(filterDept !== "ALL" ? filterDept : "01")
    setFormWarehouse("GD1")
    setFormReceiptDate(todayStr)
    setFormDeliveryDate(todayStr)
    setFormCreditTerm(30)
    setFormDueDate(calculateDueDate(todayStr, 30))
    setFormPeriod(periodStr)
    setFormReceiptNo("")
    setFormVendorCode("")
    setFormVendorName("")
    setFormDeliveryNoteNo("")
    setFormRemark("")
    setFormVatIncluded(initDocCode === "611" ? "I" : "E")
    setFormVatType("1")
    setReceiveLines([])
    setGlLines([])
    setItemSearchText("")
    setFormTab("items")
    setViewMode("detail")

    const cmp = filterCompany !== "ALL" ? filterCompany : "99"
    const brn = filterBranch !== "ALL" ? filterBranch : "00"
    fetchNextReceiptNumber(initDocCode, cmp, brn, todayStr)
    fetchPendingPOs("", "", cmp, brn, initDocCode)
  }

  // ── Open Screen 2 for View / Edit / Reprint / Cancel Detail ──
  const handleOpenDetail = async (item?: ReceiptItem, targetMode?: "edit" | "reprint" | "cancel") => {
    const target = item || selectedReceiptItem
    if (!target) return

    const canEditTarget = Boolean(target.is_editable ?? true) && target.status !== "I"
    const mode = targetMode || (canEditTarget ? "edit" : "reprint")

    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm130/receipts/${target.receipt_no}?doc_code=${target.doc_code}&company_code=${target.company_code}`)
      if (res.ok) {
        const data = await res.json()
        const docEditable = Boolean(data.is_editable ?? target.is_editable ?? true) && (data.status || target.status) !== "I"

        setIsEditMode(true)
        setActionTargetMode(docEditable ? mode : "reprint")
        setFormIsEditable(docEditable)
        setFormLockReason(data.lock_reason || "")
        setFormError(null)
        setDuplicateInvoiceError(null)
        setIsReadOnly(mode === "reprint" || mode === "cancel" || !docEditable)

        setFormStatus(data.status || target.status || "A")
        setFormDocCode(data.doc_code || target.doc_code || "611")
        setFormCompany(data.company_code || target.company_code || "99")
        setFormBranch(data.branch_code || target.branch_code || "00")
        setFormDept(data.dept_code || target.dept_code || "01")
        setFormReceiptNo(String(data.receipt_no || target.receipt_no))
        const rDate = data.receipt_date_formatted || target.receipt_date_formatted || getTodayAS400Date()
        setFormReceiptDate(rDate)
        const rParts = rDate.split("/")
        if (rParts.length === 3) {
          setFormPeriod(`${rParts[1]}/${rParts[2]}`)
        }
        setFormVendorCode(data.vendor_code || target.vendor_code || "")
        setFormVendorName(data.vendor_name || target.vendor_name || "")
        setFormDeliveryNoteNo(data.invoice_no || target.invoice_no || "")
        const delDate = data.delivery_date_formatted || rDate
        setFormDeliveryDate(delDate)
        const cTerm = Number(data.credit_term ?? target.credit_term ?? 30)
        setFormCreditTerm(cTerm)
        setFormDueDate(data.due_date_formatted || calculateDueDate(delDate, cTerm))
        setFormRemark(data.remark || target.remark || "")
        setFormCreatedBy(data.created_by || target.created_by || "Admin")
        setFormWarehouse(data.warehouse_code || target.warehouse_code || "GD1")

        // Set VAT type: I = Include, E = Exclude, N = No VAT
        const rawVat = (data.vat_flag || data.items?.[0]?.vat_flag || target.vat_flag || "I").toUpperCase()
        if (rawVat === "I") {
          setFormVatIncluded("I")
        } else if (rawVat === "N") {
          setFormVatIncluded("N")
        } else {
          setFormVatIncluded("E")
        }
        setFormVatType(data.vat_type || data.items?.[0]?.vat_type || target.vat_type || "1")

        const lines: ReceiveLineInput[] = (data.items || []).map((it: any) => {
          const cvt = effectiveCvt(it.conv_qty)
          const u1 = Number(it.unit_cost1 ?? it.unit_cost ?? 0)
          const rawU2 = Number(it.unit_cost2 ?? 0)
          const u2 = cvt > 1 ? (rawU2 > 0 ? rawU2 : calcLevel2FromLevel1(u1, cvt)) : 0
          return {
            po_no: it.po_no,
            po_seq_no: it.po_seq_no || it.seq_no || 1,
            item_code: it.item_code || "",
            item_name: it.item_name || "",
            chassis_no: it.chassis_no || "",
            engine_no: it.engine_no || "",
            color_code: it.color_code || "",
            conv_qty: cvt,
            unit1: (it.unit1 || "").trim(),
            unit2: (it.unit2 || "").trim(),
            order_qty: Number(it.order_qty || 1),
            order_qty1: Number(it.order_qty1 ?? it.order_qty ?? 1),
            order_qty2: Number(it.order_qty2 ?? 0),
            already_received_qty: Number(it.received_qty || 1),
            already_received_qty1: Number(it.received_qty1 ?? it.received_qty ?? 1),
            already_received_qty2: Number(it.received_qty2 ?? 0),
            balance_qty: Number(it.balance_qty1 ?? it.balance_qty ?? it.received_qty ?? 1),
            balance_qty1: Number(it.balance_qty1 ?? it.balance_qty ?? it.received_qty ?? 1),
            balance_qty2: Number(it.balance_qty2 ?? 0),
            received_qty: Number(it.received_qty || 1),
            received_qty1: Number(it.received_qty1 ?? it.received_qty ?? 1),
            received_qty2: Number(it.received_qty2 ?? 0),
            unit_cost: u1,
            unit_cost1: u1,
            unit_cost1_str: formatCost(u1),
            unit_cost2: u2,
            unit_cost2_str: formatDecimal(u2, 3),
            discount_pct: 0,
            adjusted_amount: Number(it.received_amount || 0),
            warehouse_code: it.warehouse_code || "GD1",
            branch_code: it.branch_code || "00",
            dept_code: it.dept_code || "01",
            note: it.note || "",
            status: it.status || data.status || "A",
          }
        })
        setReceiveLines(lines)
        if (data.gl_entries && Array.isArray(data.gl_entries) && data.gl_entries.length > 0) {
          setGlLines(data.gl_entries)
        }
        setItemSearchText("")
        setFormTab("items")
        setViewMode("detail")

        fetchPendingPOs(
          data.vendor_code || target.vendor_code,
          data.receipt_no || target.receipt_no,
          data.company_code || target.company_code,
          data.branch_code || target.branch_code,
          data.doc_code || target.doc_code
        )
      }
    } catch (err) {
      console.error("Failed to load receipt details", err)
    }
  }

  // ── Add Line Item from Selected Pending PO ──
  const handleSelectPOItem = (po: PendingPOItem) => {
    const exists = receiveLines.find(x => x.po_no === po.po_no && x.po_seq_no === po.seq_no)
    if (exists) {
      setFormError(`รายการ PO #${formatDocNo(po.po_no)} ลำดับ ${po.seq_no} ถูกเลือกอยู่ในตารางแล้ว`)
      setIsPOSelectModalOpen(false)
      return
    }
    setFormError(null)

    if (!formVendorCode) {
      setFormVendorCode(po.vendor_code)
      setFormVendorName(po.vendor_name)
    }

    if (po.credit_term) {
      setFormCreditTerm(Number(po.credit_term) || 30)
      setFormDueDate(calculateDueDate(formDeliveryDate, Number(po.credit_term) || 30))
    }

    if (po.warehouse_code) {
      setFormWarehouse(po.warehouse_code)
    }

    if (po.dept_code) {
      setFormDept(po.dept_code)
    }

    if (po.vat_flag) {
      const rawVat = po.vat_flag.toUpperCase()
      if (rawVat === "I") {
        setFormVatIncluded("I")
      } else if (rawVat === "N") {
        setFormVatIncluded("N")
      } else {
        setFormVatIncluded("E")
      }
    }

    const cvt = effectiveCvt(po.conv_qty)
    const q1 = po.balance_qty1 !== undefined ? po.balance_qty1 : po.balance_qty
    const q2 = cvt > 1 && po.balance_qty2 !== undefined ? po.balance_qty2 : 0
    const rec1 = q1 > 0 ? q1 : (q2 > 0 ? 0 : 1)
    const rec2 = q2 > 0 ? q2 : 0
    const u1 = po.unit_cost1 !== undefined ? po.unit_cost1 : po.unit_cost
    const rawU2 = po.unit_cost2 !== undefined ? po.unit_cost2 : 0
    const u2 = cvt > 1 ? (rawU2 > 0 ? rawU2 : calcLevel2FromLevel1(u1, cvt)) : 0

    const newLine: ReceiveLineInput = {
      po_no: po.po_no,
      po_seq_no: po.seq_no,
      item_code: po.item_code,
      item_name: po.item_name,
      chassis_no: po.chassis_no || "",
      engine_no: po.engine_no || "",
      color_code: po.color_code || "",
      conv_qty: cvt,
      unit1: po.unit1 || "",
      unit2: po.unit2 || "",
      order_qty: po.order_qty,
      order_qty1: po.order_qty1 !== undefined ? po.order_qty1 : po.order_qty,
      order_qty2: po.order_qty2 !== undefined ? po.order_qty2 : 0,
      already_received_qty: po.received_qty,
      already_received_qty1: po.received_qty1 !== undefined ? po.received_qty1 : po.received_qty,
      already_received_qty2: po.received_qty2 !== undefined ? po.received_qty2 : 0,
      balance_qty: po.balance_qty,
      balance_qty1: q1,
      balance_qty2: q2,
      received_qty: rec1,
      received_qty1: rec1,
      received_qty2: rec2,
      unit_cost: u1,
      unit_cost1: u1,
      unit_cost1_str: formatCost(u1),
      unit_cost2: u2,
      unit_cost2_str: formatDecimal(u2, 3),
      discount_pct: 0,
      adjusted_amount: Math.round((rec1 * u1 + rec2 * u2) * 100) / 100,
      warehouse_code: po.warehouse_code || formWarehouse,
      branch_code: po.branch_code || formBranch,
      dept_code: po.dept_code || formDept,
      note: po.note || "",
      status: "A",
    }

    if (!formRemark && po.note) {
      setFormRemark(po.note)
    }

    setReceiveLines(prev => [...prev, newLine])
    setIsPOSelectModalOpen(false)
  }

  // ── Calculate Totals for Screen 2 ──
  const lineItemsSum = useMemo(() => {
    return receiveLines.reduce((sum, item) => sum + (item.adjusted_amount || (item.received_qty * item.unit_cost)), 0)
  }, [receiveLines])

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

  // ── Auto-generate GL Lines (GSKGT1 distribution matching AS/400 APM130) ──
  useEffect(() => {
    if (viewMode !== "detail") return
    if (receiveLines.length === 0) {
      setGlLines([])
      return
    }

    const firstItem = receiveLines[0]
    const chassisOrItem = (firstItem.chassis_no || firstItem.item_code || "").trim()
    const vendorShort = (formVendorName || `ผู้จำหน่าย ${formVendorCode}`).slice(0, 20)
    const invNo = (formDeliveryNoteNo || "").slice(0, 15)
    const narrative = `INV.${invNo.padEnd(15, " ")},${chassisOrItem.padEnd(10, " ")},${vendorShort}`.trim()
    const prefix = `${formBranch}-${formDept || "01"}`

    const beforeVat = calculatedBeforeVat
    const vat = calculatedVatAmount
    const net = calculatedNetAmount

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
      const lines: GLLine[] = [
        {
          rc_no: 1,
          sq_no: 1,
          prefix_code: prefix,
          account_code: "1-1-20-00",
          account_name: "สินค้าคงคลังอะไหล่และอุปกรณ์",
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
    receiveLines,
    formDocCode,
    formBranch,
    formDept,
    formVendorCode,
    formVendorName,
    formDeliveryNoteNo,
    calculatedBeforeVat,
    calculatedVatAmount,
    calculatedNetAmount,
  ])

  // ── Real-time Duplicate Delivery Note / Tax Invoice Check (BIKYM1 / BIKOM4 / BIKPT1) ──
  const checkDuplicateDeliveryNote = useCallback(async (
    vendorCode: string,
    invoiceNo: string,
    companyCode: string,
    receiptDate: string,
    editMode: boolean,
    receiptNoStr: string,
  ): Promise<string | null> => {
    const vno = vendorCode.trim()
    const dno = invoiceNo.trim()
    if (!vno || !dno) {
      setDuplicateInvoiceError(null)
      return null
    }
    setCheckingDuplicateInvoice(true)
    try {
      const params = new URLSearchParams({
        company_code: companyCode || "99",
        vendor_code: vno,
        invoice_no: dno,
        receipt_date: receiptDate || "",
      })
      if (editMode && receiptNoStr && Number(receiptNoStr) > 0) {
        params.set("exclude_receipt_no", String(Number(receiptNoStr)))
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
    } finally {
      setCheckingDuplicateInvoice(false)
    }
  }, [])

  useEffect(() => {
    if (viewMode !== "detail" || isReadOnly) {
      setDuplicateInvoiceError(null)
      return
    }
    if (!formVendorCode.trim() || !formDeliveryNoteNo.trim()) {
      setDuplicateInvoiceError(null)
      return
    }
    const timer = setTimeout(() => {
      checkDuplicateDeliveryNote(
        formVendorCode,
        formDeliveryNoteNo,
        formCompany,
        formReceiptDate,
        isEditMode,
        formReceiptNo,
      )
    }, 250)
    return () => clearTimeout(timer)
  }, [
    viewMode,
    isReadOnly,
    formVendorCode,
    formDeliveryNoteNo,
    formCompany,
    formReceiptDate,
    isEditMode,
    formReceiptNo,
    checkDuplicateDeliveryNote,
  ])

  // ── Save Goods Receipt (POST / PUT to Backend) ──
  const handleSaveReceipt = async () => {
    if (isReadOnly) return
    setFormError(null)
    if (!formVendorCode.trim()) {
      setFormError("กรุณาระบุรหัสผู้จำหน่าย / เจ้าหนี้")
      return
    }
    if (!formDeliveryNoteNo.trim()) {
      setFormError("กรุณาระบุเลขที่ใบส่งของ / ใบกำกับภาษีของผู้จำหน่าย")
      return
    }

    if (duplicateInvoiceError) {
      setFormError(duplicateInvoiceError)
      return
    }

    const dupMsg = await checkDuplicateDeliveryNote(
      formVendorCode,
      formDeliveryNoteNo,
      formCompany,
      formReceiptDate,
      isEditMode,
      formReceiptNo,
    )
    if (dupMsg) {
      setFormError(dupMsg)
      return
    }

    if (receiveLines.length === 0) {
      setFormError("กรุณาเลือกรายการสินค้าจากใบสั่งซื้อที่จะรับเข้าอย่างน้อย 1 รายการ")
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        doc_code: formDocCode,
        fiscal_period: formPeriod,
        company_code: formCompany,
        branch_code: formBranch,
        dept_code: formDept,
        receipt_no: formReceiptNo ? parseInt(formReceiptNo, 10) : null,
        receipt_date: formReceiptDate,
        vendor_code: formVendorCode,
        delivery_note_no: formDeliveryNoteNo,
        delivery_date: formDeliveryDate,
        credit_term: formCreditTerm,
        due_date: formDueDate,
        remark: formRemark,
        invoice_amount: calculatedNetAmount,
        receipt_amount: calculatedNetAmount,
        amount_before_vat: calculatedBeforeVat,
        amount_after_vat: calculatedNetAmount,
        vat_flag: formVatIncluded === "N" ? "N" : formVatIncluded === "I" ? "I" : "Y",
        vat_type: formVatIncluded === "N" ? "" : formVatType,
        vat_pct: formVatIncluded === "N" ? 0 : formVatPct,
        vat_amount: calculatedVatAmount,
        vat_included: formVatIncluded,
        warehouse_code: formWarehouse,
        items: receiveLines.map((line, i) => ({
          seq_no: i + 1,
          ...line,
        })),
        gl_entries: glLines,
      }

      const url = isEditMode
        ? `${API_BASE}/api/purchasing/apm130/receipts/${formReceiptNo}`
        : `${API_BASE}/api/purchasing/apm130/receipts`

      const res = await fetch(url, {
        method: isEditMode ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (res.ok) {
        const data = await res.json()
        const savedNo = data.receipt_no || formReceiptNo
        setFormReceiptNo(String(savedNo))
        setIsEditMode(true)
        setFormError(null)
        await fetchReceipts()
        setIsPrintModalOpen(true)
      } else {
        const err = await res.json().catch(() => ({}))
        setFormError(err.detail || "ไม่สามารถบันทึกข้อมูลได้")
      }
    } catch (err) {
      console.error("Error saving receipt", err)
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSubmitting(false)
    }
  }

  // ── Cancel Goods Receipt (F21) ──
  const handleCancelReceipt = async () => {
    const targetNo = viewMode === "detail" ? Number(formReceiptNo) : selectedReceiptNo
    if (!targetNo) return

    const targetDoc = viewMode === "detail" ? formDocCode : (selectedReceiptItem?.doc_code || "ALL")
    const targetCmp = viewMode === "detail" ? formCompany : (selectedReceiptItem?.company_code || "99")

    try {
      const res = await fetch(
        `${API_BASE}/api/purchasing/apm130/receipts/${targetNo}/cancel?company_code=${encodeURIComponent(targetCmp)}&doc_code=${encodeURIComponent(targetDoc)}`,
        { method: "POST" }
      )
      if (res.ok) {
        setIsCancelModalOpen(false)
        setFormStatus("I")
        setFormIsEditable(false)
        setIsReadOnly(true)
        setFormError(null)
        await fetchReceipts()
        if (viewMode === "detail") {
          setViewMode("list")
        }
      } else {
        const err = await res.json().catch(() => ({}))
        setIsCancelModalOpen(false)
        setFormError(`ไม่สามารถยกเลิกได้: ${err.detail || "เกิดข้อผิดพลาด"}`)
      }
    } catch (err) {
      console.error("Failed to cancel receipt", err)
      setIsCancelModalOpen(false)
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    }
  }

  // ── Keyboard Shortcuts (F1, F2, F3, F4, F5, F12, F21) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "detail") {
          setViewMode("list")
        } else {
          router.push("/purchasing")
        }
      } else if (e.key === "F1" && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        if (viewMode === "list") {
          handleOpenCreate()
        }
      } else if (e.key === "F2" && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        if (viewMode === "detail" && !isReadOnly) {
          handleOpenVendorModal()
        }
      } else if (e.key === "F4" && !e.ctrlKey && !e.altKey) {
        if (chassisModalOpen) return
        e.preventDefault()
        if (viewMode === "detail" && !isReadOnly) {
          setIsPOSelectModalOpen(true)
        } else if (viewMode === "detail" && actionTargetMode === "cancel" && formIsEditable && formStatus !== "I") {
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
        } else {
          fetchReceipts()
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [viewMode, isReadOnly, actionTargetMode, formIsEditable, formStatus, router, chassisModalOpen])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-slate-800 dark:text-slate-200">

      {/* ========================================================================= */}
      {/* SCREEN 1: ผังงาน-ใบรับสินค้าผ่านใบสั่งซื้อ (APM130 List View - Gold Standard) */}
      {/* ========================================================================= */}
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">

          {/* Top Title / Breadcrumb (shrink-0) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-red-600/10 text-red-600 rounded">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground tracking-tight">
                    ผังงาน-ใบรับสินค้าผ่านใบสั่งซื้อ (APM130 — Process Delivery Note Workflow)
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] text-red-600 bg-red-500/10 border-red-500/30">
                    APM130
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
            {/* Row 1: บริษัท, สาขา, แผนก, ประเภทใบรับ */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 mb-2">
              {/* บริษัท */}
              <div className="flex items-center gap-2">
                <span className="w-16 font-medium text-muted-foreground text-right shrink-0">บริษัท:</span>
                <select
                  value={filterCompany}
                  onChange={(e) => { setFilterCompany(e.target.value); setPage(1); }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">ทุกบริษัท (ALL)</option>
                  {companies.length > 0 ? (
                    companies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name}
                      </option>
                    ))
                  ) : (
                    <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
                  )}
                </select>
              </div>

              {/* สาขา */}
              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">สาขา:</span>
                <select
                  value={filterBranch}
                  onChange={(e) => { setFilterBranch(e.target.value); setPage(1); }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">ทุกสาขา (ALL)</option>
                  {filterBranches.length > 0 ? (
                    filterBranches.map((b) => {
                      const code = b.code || b.branch_code
                      return (
                        <option key={code} value={code}>
                          {code} — {b.name}
                        </option>
                      )
                    })
                  ) : (
                    <option value="00">00 — สำนักงานใหญ่</option>
                  )}
                </select>
              </div>

              {/* แผนก */}
              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">แผนก:</span>
                <select
                  value={filterDept}
                  onChange={(e) => { setFilterDept(e.target.value); setPage(1); }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">ทุกแผนก (ALL)</option>
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* ประเภทใบรับ */}
              <div className="flex items-center gap-2">
                <span className="w-20 font-medium text-muted-foreground text-right shrink-0">ประเภทใบรับ:</span>
                <select
                  value={filterDocCode}
                  onChange={(e) => { setFilterDocCode(e.target.value); setPage(1); }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">ทั้งหมด (611 - 614)</option>
                  <option value="611">611 — ใบรับสินค้า (รถยนต์)</option>
                  <option value="614">614 — ใบรับสินค้า (ทั่วไป)</option>
                </select>
              </div>
            </div>

            {/* Row 2: ช่วงระหว่างวันที่, สถานะตั้งเบิก/แก้ไข, และ ค้นหา */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-2 border-t border-border">
              {/* ช่วงระหว่างวันที่ */}
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-medium text-muted-foreground text-right shrink-0">ช่วงระหว่างวันที่:</span>
                <div className="w-28">
                  <AS400DatePicker
                    value={filterDateFrom}
                    onChange={(val) => { setFilterDateFrom(val); setPage(1); }}
                    className="w-full text-xs h-7"
                  />
                </div>
                <span className="text-muted-foreground shrink-0">ถึง:</span>
                <div className="w-28">
                  <AS400DatePicker
                    value={filterDateTo}
                    onChange={(val) => { setFilterDateTo(val); setPage(1); }}
                    className="w-full text-xs h-7"
                  />
                </div>
              </div>

              {/* สถานะเอกสาร (A/I) */}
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

              {/* การจัดการ (AS/400 CHKVAL) */}
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs shrink-0">
                  การจัดการ:
                </span>
                <select
                  value={filterRvStatus}
                  onChange={(e) => {
                    setFilterRvStatus(e.target.value as "ALL" | "EDITABLE" | "LOCKED")
                    setPage(1)
                  }}
                  className="h-7 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold cursor-pointer shadow-xs"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="EDITABLE">แก้ไข/ยกเลิก</option>
                  <option value="LOCKED">ดูข้อมูล / พิมพ์ซ้ำ</option>
                </select>
              </div>

              {/* ค้นหา */}
              <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                <span className="font-medium text-muted-foreground text-right shrink-0">เลขที่/ผู้ขาย:</span>
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={filterSearch}
                    onChange={(e) => setFilterSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        setPage(1)
                        fetchReceipts()
                      }
                    }}
                    className="pl-8 text-xs bg-background border-border h-7"
                  />
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    setPage(1)
                    fetchReceipts()
                  }}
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
                  <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">ลำดับ</TableHead>
                  {/* คอลัมน์ที่ 2 ถัดจากลำดับ = สถานะ (Rule 39) */}
                  <TableHead className="w-20 text-center font-semibold text-[11px]">สถานะ</TableHead>
                  <TableHead className="w-24 text-center font-semibold text-[11px]">ประเภทใบรับ</TableHead>
                  <TableHead className="w-24 text-center font-semibold text-[11px] font-mono">เลขที่ใบรับของ</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px] font-mono">วันที่รับของ</TableHead>
                  <TableHead className="w-24 text-center font-semibold text-[11px] font-mono">เลขที่ใบสั่งซื้อ</TableHead>
                  <TableHead className="w-28 text-left font-semibold text-[11px] font-mono">เลขที่ใบส่งของ</TableHead>
                  <TableHead className="w-24 font-semibold text-[11px]">แผนก</TableHead>
                  <TableHead className="min-w-[200px] font-semibold text-[11px]">รหัสผู้ขาย / ชื่อผู้แทนจำหน่าย</TableHead>
                  <TableHead className="w-16 text-center font-semibold text-[11px]">คลัง</TableHead>
                  <TableHead className="w-24 text-right font-semibold text-[11px] font-mono">ก่อนภาษี</TableHead>
                  <TableHead className="w-24 text-right font-semibold text-[11px] font-mono">หลังภาษี</TableHead>
                  <TableHead className="w-28 text-center font-semibold text-[11px]">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-64 text-center text-xs text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin text-blue-600" />
                        <span>กำลังดึงข้อมูลใบรับสินค้า...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : displayedReceipts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-64 text-center text-xs text-muted-foreground">
                      ไม่พบข้อมูลใบรับสินค้าตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  displayedReceipts.map((row, idx) => {
                    const isSelected = selectedReceiptNo === row.receipt_no
                    const isCancelled = row.status === "I"
                    const isCar = row.doc_code === "611"
                    const canEdit = Boolean(row.is_editable ?? true) && !isCancelled

                    return (
                      <TableRow
                        key={`${row.doc_code}-${row.receipt_no}-${idx}`}
                        onClick={() => {
                          setSelectedReceiptNo(row.receipt_no)
                          setSelectedReceiptItem(row)
                        }}
                        onDoubleClick={() => handleOpenDetail(row)}
                        className={cn(
                          "h-8 py-1 px-2.5 cursor-pointer text-xs transition-colors border-b border-border/50",
                          isSelected
                            ? "bg-blue-500/10 hover:bg-blue-500/15 font-medium"
                            : "hover:bg-muted/40",
                          idx % 2 === 1 && !isSelected && "bg-muted/15",
                          isCancelled && "opacity-75"
                        )}
                        title={
                          canEdit
                            ? "ดับเบิลคลิกเพื่อแก้ไข / ยกเลิก / พิมพ์ซ้ำ (Enter)"
                            : "ดับเบิลคลิกเพื่อดูข้อมูล / พิมพ์ซ้ำ (Enter)"
                        }
                      >
                        {/* 1. ลำดับ */}
                        <TableCell className="font-mono text-center text-muted-foreground text-[10px] py-1 px-2">
                          {(page - 1) * pageSize + idx + 1}
                        </TableCell>

                        {/* 2. สถานะ (Rule 5 & Rule 39: ปกติ / ยกเลิก เท่านั้น) */}
                        <TableCell className="text-center">
                          {isCancelled ? (
                            <Badge variant="destructive" className="text-[10px] px-2 py-0.5 bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium rounded-full border">
                              ยกเลิก
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] px-2 py-0.5 bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium rounded-full border">
                              ปกติ
                            </Badge>
                          )}
                        </TableCell>

                        {/* 3. ประเภทใบรับ */}
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] px-1.5 py-0 font-normal",
                              isCar
                                ? "border-purple-400 bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300"
                                : "border-blue-400 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                            )}
                          >
                            {isCar ? "รับรถยนต์" : "รับทั่วไป"}
                          </Badge>
                        </TableCell>

                        {/* 4. เลขที่ใบรับของ (6 หลัก) */}
                        <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400">
                          {formatDocNo(row.receipt_no)}
                        </TableCell>

                        {/* 5. วันที่รับของ */}
                        <TableCell className="text-center font-mono">
                          {row.receipt_date_formatted || "-"}
                        </TableCell>

                        {/* 6. เลขที่ใบสั่งซื้อ (6 หลัก) */}
                        <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                          {formatDocNo(row.po_no)}
                        </TableCell>

                        {/* 7. เลขที่ใบส่งของ */}
                        <TableCell className="font-mono text-muted-foreground truncate max-w-[120px]" title={row.invoice_no}>
                          {row.invoice_no || "-"}
                        </TableCell>

                        {/* 8. แผนก */}
                        <TableCell className="truncate max-w-[110px]" title={row.dept_name || row.dept_code}>
                          {row.dept_name || row.dept_code || "-"}
                        </TableCell>

                        {/* 9. รหัสผู้ขาย / ชื่อผู้แทนจำหน่าย */}
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium text-foreground truncate max-w-[220px]" title={`${row.vendor_code} ${row.vendor_name}`}>
                              <span className="font-mono text-muted-foreground mr-1.5">{row.vendor_code}</span>
                              {row.vendor_name}
                            </span>
                            {row.item_code && (
                              <span className="text-[10px] text-muted-foreground font-mono">
                                รหัสสินค้า: {row.item_code}
                              </span>
                            )}
                          </div>
                        </TableCell>

                        {/* 10. คลัง */}
                        <TableCell className="text-center font-mono text-muted-foreground">
                          {row.warehouse_code || "-"}
                        </TableCell>

                        {/* 11. ก่อนภาษี */}
                        <TableCell className="text-right font-mono tabular-nums font-medium text-foreground">
                          {formatCurrency(row.amount_before_vat ?? row.received_amount)}
                        </TableCell>

                        {/* 12. หลังภาษี */}
                        <TableCell className="text-right font-mono tabular-nums font-bold text-foreground">
                          {formatCurrency(row.amount_after_vat ?? row.received_amount)}
                        </TableCell>

                        {/* 13. การจัดการ */}
                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center">
                            {canEdit ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                title="แก้ไข / ยกเลิก / พิมพ์ซ้ำ"
                                onClick={() => handleOpenDetail(row, "edit")}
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
                                title="ดูข้อมูล / พิมพ์ซ้ำ (ตั้งเบิก/ตัดจ่ายแล้ว หรือยกเลิก)"
                                onClick={() => handleOpenDetail(row, "reprint")}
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

          {/* Footer — Pinned Action Bar & Pagination (shrink-0 matching APM110 & APM120) */}
          <div className="border-t bg-muted/5 shrink-0">
            {/* Pagination Row */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">
                  ทั้งหมด: <strong className="text-foreground font-mono">{totalCount.toLocaleString()}</strong> รายการ (แสดงหน้าละ {pageSize} แถว)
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
                <span className="text-[11px] text-muted-foreground">
                  (ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล)
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  onClick={handleOpenCreate}
                  className="h-7 text-[11px] px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-xs shrink-0"
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> เพิ่มใบรับสินค้า (F1)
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
      {/* SCREEN 2: ฟอร์มบันทึก/แก้ไข/พิมพ์ซ้ำ/ยกเลิกใบรับสินค้า (Unified 2-Card Layout) */}
      {/* ========================================================================= */}
      {viewMode === "detail" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">

          {/* Top Navigation Bar (matching Images 1, 3, 5) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="flex items-center gap-1.5 text-xs h-7 text-slate-700 dark:text-slate-200 border-slate-300"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>กลับหน้าเดิม</span>
              </Button>
              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {!isEditMode
                    ? "บันทึกข้อมูลใบรับสินค้าผ่านใบสั่งซื้อใหม่"
                    : actionTargetMode === "edit" && !isReadOnly
                    ? `แก้ไขข้อมูลใบรับสินค้า #${formatDocNo(formReceiptNo)}`
                    : `รายละเอียดใบรับสินค้า #${formatDocNo(formReceiptNo)}`}
                </span>
                {formStatus === "I" ? (
                  <Badge variant="destructive" className="text-[10px] px-2 py-0.5 bg-rose-50 text-rose-700 border-rose-300 font-medium rounded-full border">
                    ยกเลิก
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] px-2 py-0.5 bg-emerald-50 text-emerald-700 border-emerald-300 font-medium rounded-full border">
                    ปกติ
                  </Badge>
                )}
                {isEditMode && !formIsEditable && formStatus !== "I" && (
                  <Badge variant="outline" className="text-[11px] font-bold text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border-red-300" title={formLockReason}>
                    ตั้งเบิก/ตัดจ่ายแล้ว — แก้ไขไม่ได้
                  </Badge>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {isEditMode && formReceiptNo && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="text-xs h-7 px-3 flex items-center gap-1.5 border-blue-400 text-blue-700 hover:bg-blue-50 font-medium"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์เอกสาร</span>
                </Button>
              )}

              {isEditMode && formReceiptNo && formIsEditable && formStatus !== "I" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsCancelModalOpen(true)}
                  className="text-xs h-7 px-3 flex items-center gap-1.5 font-medium text-rose-600 border-rose-300 hover:bg-rose-50"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>ขอยกเลิก (F21)</span>
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="text-xs h-7 px-3 border-slate-300 text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                ออก (F3)
              </Button>
            </div>
          </div>

          {/* CARD 1: 1. ข้อมูลหัวเอกสารและเงื่อนไขการรับสินค้า (Inline Horizontal Standard matching ARM110C) */}
          <div className="px-3 sm:px-4 pt-2 pb-1 shrink-0">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs px-3 py-2 space-y-1.5 text-xs">
              <div className="flex items-center justify-between pb-1.5 border-b border-slate-200 dark:border-slate-800">
                <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-blue-600" />
                  <span>1. ข้อมูลหัวเอกสารและเงื่อนไขการรับสินค้า</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-[11px] font-mono text-blue-600 border-blue-300 bg-blue-50/50">
                    {formDocCode === "611" ? "611 — ใบรับสินค้ารถยนต์" : "614 — ใบรับสินค้าทั่วไป"}
                  </Badge>
                  <Badge variant="outline" className="text-[11px] font-mono text-slate-600 border-slate-300">
                    งวดบัญชี {formPeriod || "-"}
                  </Badge>
                </div>
              </div>

              {/* Row 1: ประเภท | บริษัท | สาขา | แผนก | เลขที่ | วันที่ */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ประเภท</label>
                  <select
                    value={formDocCode}
                    disabled={isReadOnly || isEditMode}
                    onChange={(e) => {
                      const val = e.target.value
                      setFormDocCode(val)
                      setFormVatIncluded(val === "611" ? "I" : "E")
                      setReceiveLines([])
                      fetchNextReceiptNumber(val, formCompany, formBranch, formReceiptDate)
                      fetchPendingPOs(formVendorCode, "", formCompany, formBranch, val)
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs font-semibold text-slate-900 dark:text-slate-100",
                      (isReadOnly || isEditMode) && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  >
                    <option value="611">611 — รถยนต์</option>
                    <option value="614">614 — ทั่วไป</option>
                  </select>
                </div>

                <div className="md:col-span-3 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">บริษัท</label>
                  <select
                    value={formCompany}
                    disabled={isReadOnly || isEditMode}
                    onChange={(e) => {
                      const val = e.target.value
                      setFormCompany(val)
                      fetchNextReceiptNumber(formDocCode, val, formBranch, formReceiptDate)
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100",
                      (isReadOnly || isEditMode) && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  >
                    {companies.length > 0 ? (
                      companies.map(c => (
                        <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
                      ))
                    ) : (
                      <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
                    )}
                  </select>
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สาขา</label>
                  <select
                    value={formBranch}
                    disabled={isReadOnly || isEditMode}
                    onChange={(e) => {
                      const val = e.target.value
                      setFormBranch(val)
                      fetchNextReceiptNumber(formDocCode, formCompany, val, formReceiptDate)
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100",
                      (isReadOnly || isEditMode) && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  >
                    {formBranches.length > 0 ? (
                      formBranches.map((b) => {
                        const code = b.code || b.branch_code
                        return (
                          <option key={code} value={code}>
                            {code} — {b.name}
                          </option>
                        )
                      })
                    ) : (
                      <option value="00">00 — สำนักงานใหญ่</option>
                    )}
                  </select>
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">แผนก</label>
                  <select
                    value={formDept}
                    disabled={isReadOnly}
                    onChange={(e) => setFormDept(e.target.value)}
                    className={cn(
                      "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100",
                      isReadOnly && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  >
                    {departments.length > 0 ? (
                      departments.map(d => (
                        <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
                      ))
                    ) : (
                      <option value="01">01 — รถยนต์</option>
                    )}
                  </select>
                </div>

                <div className="md:col-span-1 flex items-center gap-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">เลขที่</label>
                  <Input
                    value={formReceiptNo ? formatDocNo(formReceiptNo) : "(อัตโนมัติ)"}
                    disabled
                    className="text-xs h-7 flex-1 min-w-0 px-1.5 font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 border-slate-300 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">วันที่รับ</label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker
                      value={formReceiptDate}
                      disabled={isReadOnly}
                      onChange={handleReceiptDateChange}
                      className="text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Row 2: ใบสั่งซื้อ | ผู้จำหน่าย | เลขที่ใบกำกับ | วันที่ใบส่งของ | ภาษี */}
              <div className="grid grid-cols-1 md:grid-cols-[3.6fr_6.6fr_3.8fr_3.6fr_6.4fr] gap-x-2 gap-y-1.5 items-center">
                <div className="flex items-center gap-1 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    ใบสั่งซื้อ <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    value={receiveLines[0]?.po_no ? formatDocNo(receiveLines[0].po_no) : ""}
                    disabled
                    className={cn(
                      "text-xs h-7 flex-1 min-w-0 px-1.5 font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 border-slate-300 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                      formError && formError.includes("เลือกรายการสินค้า") && "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800"
                    )}
                  />
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => setIsPOSelectModalOpen(true)}
                      className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0 transition-colors"
                    >
                      ค้นหา
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    ผู้จำหน่าย <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    value={formVendorCode}
                    disabled={isReadOnly}
                    maxLength={5}
                    onChange={(e) => {
                      setFormVendorCode(e.target.value)
                      if (formError && (formError.includes("ผู้จำหน่าย") || formError.includes("เจ้าหนี้"))) {
                        setFormError(null)
                      }
                    }}
                    onBlur={() => {
                      if (formVendorCode && formVendorCode.trim()) {
                        handleSelectVendor(formVendorCode)
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        if (formVendorCode && formVendorCode.trim()) {
                          handleSelectVendor(formVendorCode)
                        }
                      }
                    }}
                    className={cn(
                      "text-xs h-7 w-14 shrink-0 px-1.5 font-mono font-bold bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100",
                      formError && (formError.includes("ผู้จำหน่าย") || formError.includes("เจ้าหนี้")) && !formError.includes("ใบส่งของ") && !formError.includes("ใบกำกับ") &&
                        "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300",
                      isReadOnly && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  />
                  <Input
                    value={loadingVendor ? "กำลังดึงข้อมูล..." : formVendorName}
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

                <div className="flex items-center gap-1 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    เลขที่ใบกำกับ <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    value={formDeliveryNoteNo}
                    disabled={isReadOnly}
                    maxLength={15}
                    onChange={(e) => {
                      setFormDeliveryNoteNo(e.target.value)
                      if (formError && (formError.includes("ใบส่งของ") || formError.includes("ใบกำกับ"))) {
                        setFormError(null)
                      }
                    }}
                    onBlur={() => {
                      if (!isReadOnly && formVendorCode.trim() && formDeliveryNoteNo.trim()) {
                        checkDuplicateDeliveryNote(
                          formVendorCode,
                          formDeliveryNoteNo,
                          formCompany,
                          formReceiptDate,
                          isEditMode,
                          formReceiptNo,
                        )
                      }
                    }}
                    className={cn(
                      "text-xs h-7 flex-1 min-w-0 font-mono font-bold bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100",
                      (duplicateInvoiceError || (formError && (formError.includes("ใบส่งของ") || formError.includes("ใบกำกับ")))) &&
                        "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300",
                      isReadOnly && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  />
                  {duplicateInvoiceError && (
                    <span className="text-[10px] font-bold text-rose-600 shrink-0">ซ้ำ!</span>
                  )}
                </div>

                <div className="flex items-center gap-1 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">วันที่ใบส่ง</label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker
                      value={formDeliveryDate}
                      disabled={isReadOnly}
                      onChange={(val) => {
                        setFormDeliveryDate(val)
                        setFormDueDate(calculateDueDate(val, formCreditTerm))
                      }}
                      className="text-xs"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ภาษี</label>
                  <select
                    value={formVatIncluded}
                    disabled={isReadOnly}
                    onChange={(e) => setFormVatIncluded(e.target.value as "I" | "E" | "N")}
                    className={cn(
                      "h-7 flex-[45_1_0%] min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500",
                      isReadOnly && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  >
                    <option value="I">รวม VAT 7%</option>
                    <option value="E">แยก VAT 7%</option>
                    <option value="N">ไม่คิด VAT</option>
                  </select>
                  {formVatIncluded !== "N" && (
                    <select
                      value={formVatType}
                      disabled={isReadOnly}
                      onChange={(e) => setFormVatType(e.target.value)}
                      title="ประเภทภาษี: 1-ปกติ, 2-ไม่ถึงกำหนด, 3-ต้องห้าม"
                      className={cn(
                        "h-7 flex-[55_1_0%] min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500",
                        isReadOnly && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      )}
                    >
                      <option value="1">1-ปกติ</option>
                      <option value="2">2-ไม่ถึงกำหนด</option>
                      <option value="3">3-ต้องห้าม</option>
                    </select>
                  )}
                </div>
              </div>

              {/* Row 3: คลังสินค้า | เครดิต | ครบกำหนด | งวด | หมายเหตุ */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
                <div className="md:col-span-3 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">คลังสินค้า</label>
                  <select
                    value={formWarehouse}
                    disabled={isReadOnly}
                    onChange={(e) => setFormWarehouse(e.target.value)}
                    className={cn(
                      "h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100",
                      isReadOnly && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  >
                    {warehouses.length > 0 ? (
                      warehouses.map(w => (
                        <option key={w.code} value={w.code}>{w.code} — {w.name}</option>
                      ))
                    ) : (
                      <>
                        <option value="GD1">GD1 — คลังสินค้าทั่วไป GD1</option>
                        <option value="W00">W00 — คลังกลางสำนักงานใหญ่</option>
                      </>
                    )}
                  </select>
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">เครดิต (วัน)</label>
                  <Input
                    type="number"
                    value={formCreditTerm}
                    disabled={isReadOnly}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 0
                      setFormCreditTerm(val)
                      setFormDueDate(calculateDueDate(formDeliveryDate, val))
                    }}
                    className={cn(
                      "text-xs h-7 flex-1 min-w-0 font-mono text-right bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100",
                      isReadOnly && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  />
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ครบกำหนด</label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker
                      value={formDueDate}
                      disabled={isReadOnly}
                      onChange={setFormDueDate}
                      className="text-xs"
                    />
                  </div>
                </div>

                <div className="md:col-span-1 flex items-center gap-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">งวด</label>
                  <Input
                    value={formPeriod}
                    disabled={isReadOnly}
                    maxLength={5}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setFormPeriod(e.target.value)}
                    className={cn(
                      "text-xs h-7 flex-1 min-w-0 px-1.5 font-mono text-center bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100",
                      isReadOnly && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  />
                </div>

                <div className="md:col-span-4 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">หมายเหตุ</label>
                  <Input
                    value={formRemark}
                    disabled={isReadOnly}
                    maxLength={25}
                    onChange={(e) => setFormRemark(e.target.value)}
                    className={cn(
                      "text-xs h-7 flex-1 min-w-0 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100",
                      isReadOnly && "bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  />
                </div>
              </div>

              {(duplicateInvoiceError || formError) && (
                <div className="mt-1 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{duplicateInvoiceError || formError}</span>
                </div>
              )}
            </div>
          </div>

          {/* CARD 2: 2. รายการสินค้าในใบรับสินค้า + การลงบัญชีแยกประเภท (G/L Tab) */}
          <div className="flex-1 min-h-0 flex flex-col px-3 sm:px-4 pb-2">
            <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs overflow-hidden">

              {/* Card 2 Header Bar with 2 Tabs matching APM140 */}
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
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
                    <span>2. รายการสินค้าในใบรับสินค้า</span>
                    <span className="ml-1 px-1.5 py-0.2 rounded-full bg-white/20 text-[10px] font-mono">
                      {receiveLines.length} รายการ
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

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-600 dark:text-slate-400">ค้นหา:</span>
                    <Input
                      value={itemSearchText}
                      onChange={(e) => setItemSearchText(e.target.value)}
                      className="h-7 text-xs w-48 bg-white dark:bg-slate-900 border-slate-300"
                    />
                  </div>
                  {formTab === "items" && !isReadOnly && (
                    <Button
                      size="sm"
                      type="button"
                      onClick={() => setIsPOSelectModalOpen(true)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 px-3 flex items-center gap-1 font-medium"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ เลือกรายการค้างรับจาก PO (F4)</span>
                    </Button>
                  )}
                </div>
              </div>

              {formTab === "items" ? (
                <>
                  {/* Line Items Table (flex-1 min-h-0 overflow-auto) */}
                  <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner">
                    <Table className="w-full">
                      <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-xs">
                        <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                          <TableHead rowSpan={2} className="w-8 h-auto text-center align-middle px-0.5 py-1 text-[11px]">ลำดับ</TableHead>
                          <TableHead rowSpan={2} className="w-20 h-auto text-center align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">เลขที่ PO</TableHead>
                          <TableHead rowSpan={2} className="w-20 h-auto text-center align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">รหัสสินค้า</TableHead>
                          <TableHead rowSpan={2} className="w-28 h-auto text-left align-middle px-1.5 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">ชื่อสินค้า</TableHead>
                          <TableHead rowSpan={2} className="w-12 h-auto text-center align-middle px-0.5 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">รหัสสี</TableHead>
                          <TableHead rowSpan={2} className="w-44 h-auto text-center align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">คัสซี / เลขตัวถัง</TableHead>
                          <TableHead rowSpan={2} className="w-24 h-auto text-center align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">เลขเครื่อง</TableHead>
                          <TableHead colSpan={2} className="h-auto text-center px-1 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">ปริมาณค้างรับ</TableHead>
                          <TableHead colSpan={2} className="h-auto text-center px-0.5 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">ปริมาณรับ</TableHead>
                          <TableHead rowSpan={2} className="w-24 h-auto text-right align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">ราคา/หน่วย (#1)</TableHead>
                          <TableHead rowSpan={2} className="w-24 h-auto text-right align-middle px-1.5 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">จำนวนเงิน</TableHead>
                          <TableHead rowSpan={2} className="w-28 h-auto text-left align-middle px-1.5 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">คำอธิบายรายการ</TableHead>
                          <TableHead rowSpan={2} className="w-16 h-auto text-center align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">สถานะ</TableHead>
                          {!isReadOnly && (
                            <TableHead rowSpan={2} className="w-8 h-auto text-center align-middle px-0.5 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">ลบ</TableHead>
                          )}
                        </TableRow>
                        <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold bg-slate-100 dark:bg-slate-800">
                          <TableHead className="w-16 h-auto text-center px-1 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">#1</TableHead>
                          <TableHead className="w-16 h-auto text-center px-1 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">#2</TableHead>
                          <TableHead className="w-14 h-auto text-center px-0.5 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">#1</TableHead>
                          <TableHead className="w-14 h-auto text-center px-0.5 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">#2</TableHead>
                        </TableRow>
                      </TableHeader>

                      <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                        {displayedReceiveLines.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={isReadOnly ? 15 : 16} className="text-center py-10 text-slate-500">
                              <div className="flex flex-col items-center justify-center gap-2">
                                <span>ยังไม่มีรายการสินค้าในใบรับสินค้านี้</span>
                                {!isReadOnly && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => setIsPOSelectModalOpen(true)}
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 px-3"
                                  >
                                    + กดเพื่อเลือกรายการค้างรับจาก PO (F4)
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ) : (
                          displayedReceiveLines.map((line, idx) => {
                            const origIdx = receiveLines.findIndex(
                              x => x.po_no === line.po_no && x.po_seq_no === line.po_seq_no
                            )
                            const targetIdx = origIdx >= 0 ? origIdx : idx
                            const isRowLocked = isReadOnly || formStatus === "I" || line.status === "I"

                            return (
                              <TableRow
                                key={`rec-${line.po_no}-${line.po_seq_no}-${idx}`}
                                className={cn(
                                  "divide-x divide-slate-100 dark:divide-slate-800/60 hover:bg-slate-50/50",
                                  isRowLocked && "bg-red-50/30 dark:bg-red-950/10"
                                )}
                              >
                                {/* 1. ลำดับ */}
                                <TableCell
                                  className={cn(
                                    "text-center font-mono px-0.5 py-1 text-[11px]",
                                    isRowLocked
                                      ? "text-red-700 dark:text-red-400 font-bold"
                                      : "font-medium text-slate-600 dark:text-slate-400"
                                  )}
                                >
                                  {idx + 1}
                                </TableCell>

                                {/* 2. เลขที่ PO (6 หลัก สีแดงเข้มล็อก) */}
                                <TableCell className="text-center px-1 py-1">
                                  <Input
                                    value={formatDocNo(line.po_no)}
                                    disabled
                                    className={cn(
                                      "h-7 text-xs font-mono font-bold text-center px-1 w-full bg-slate-50 dark:bg-slate-800 text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                                      isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed"
                                    )}
                                  />
                                </TableCell>

                                {/* 3. รหัสสินค้า (สีแดงเข้มล็อกตาม Rule 5) */}
                                <TableCell className="text-center px-1 py-1">
                                  <Input
                                    value={line.item_code}
                                    disabled
                                    className={cn(
                                      "h-7 text-xs font-mono font-bold text-center px-1 w-full bg-slate-50 dark:bg-slate-800 text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                                      isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed"
                                    )}
                                  />
                                </TableCell>

                                {/* 4. ชื่อสินค้า (สีแดงเข้มล็อกตาม Rule 5) */}
                                <TableCell className="text-left px-1 py-1">
                                  <Input
                                    value={line.item_name || ""}
                                    disabled
                                    title={line.item_name || ""}
                                    className={cn(
                                      "h-7 text-xs font-bold px-1.5 w-full bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-red-700 dark:text-red-400 truncate [&:disabled]:[-webkit-text-fill-color:currentColor]",
                                      isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed"
                                    )}
                                  />
                                </TableCell>

                                {/* 5. รหัสสี */}
                                <TableCell className="text-center px-0.5 py-1">
                                  <Input
                                    value={line.color_code || ""}
                                    disabled
                                    className={cn(
                                      "h-7 text-xs font-mono text-center px-0.5 w-full bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                                      isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 font-bold"
                                    )}
                                  />
                                </TableCell>

                                {/* 6. คัสซี / เลขตัวถัง */}
                                <TableCell className="text-center px-1 py-1">
                                  <div className="relative flex items-center">
                                    <Input
                                      value={line.chassis_no || ""}
                                      disabled={isRowLocked}
                                      maxLength={20}
                                      onChange={(e) => {
                                        const val = e.target.value.toUpperCase()
                                        setReceiveLines(prev => prev.map((l, i) => i === targetIdx ? { ...l, chassis_no: val } : l))
                                      }}
                                      onBlur={async (e) => {
                                        if (isRowLocked) return
                                        const match = await lookupExactChassis(e.target.value)
                                        if (match) applyChassisToReceiveLine(targetIdx, match)
                                      }}
                                      onKeyDown={async (e) => {
                                        if (isRowLocked) return
                                        if (e.key === "F4") {
                                          e.preventDefault()
                                          e.stopPropagation()
                                          setActiveChassisLineIndex(targetIdx)
                                          setChassisModalSearch(line.chassis_no || "")
                                          setChassisModalOpen(true)
                                        } else if (e.key === "Enter") {
                                          e.preventDefault()
                                          const match = await lookupExactChassis((e.target as HTMLInputElement).value)
                                          if (match) applyChassisToReceiveLine(targetIdx, match)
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
                                          setActiveChassisLineIndex(targetIdx)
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

                                {/* 7. เลขเครื่อง */}
                                <TableCell className="text-center px-1 py-1">
                                  <Input
                                    value={line.engine_no || ""}
                                    disabled
                                    className={cn(
                                      "h-7 text-xs font-mono text-center px-1 w-full bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                                      isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 font-bold"
                                    )}
                                  />
                                </TableCell>

                                {/* 8. ค้างรับ (#1) */}
                                <TableCell
                                  className={cn(
                                    "text-right px-1 py-1 font-mono font-bold",
                                    isRowLocked ? "text-red-700 dark:text-red-400" : "text-amber-600"
                                  )}
                                >
                                  {line.balance_qty1 ?? line.balance_qty}
                                </TableCell>

                                {/* 8.5 ค้างรับ (#2) */}
                                <TableCell
                                  className={cn(
                                    "text-right px-1 py-1 font-mono font-bold",
                                    isRowLocked ? "text-red-700 dark:text-red-400" : "text-amber-600"
                                  )}
                                >
                                  {line.balance_qty2 ?? 0}
                                </TableCell>

                                {/* 9. จำนวนรับ (#1) */}
                                <TableCell className="text-right px-0.5 py-1">
                                  <AS400AmountInput
                                    decimals={0}
                                    value={line.received_qty1 ?? line.received_qty}
                                    disabled={isRowLocked}
                                    onChange={(rawVal) => {
                                      setReceiveLines(prev => prev.map((l, i) => {
                                        if (i !== targetIdx) return l
                                        const cvt = effectiveCvt(l.conv_qty)
                                        const maxMinor = (l.balance_qty1 ?? l.balance_qty ?? 0) * cvt + (l.balance_qty2 ?? 0)
                                        const r2 = l.received_qty2 ?? 0
                                        let r1 = Math.max(0, Math.round(rawVal))
                                        if (maxMinor > 0 && r1 * cvt + r2 > maxMinor) {
                                          r1 = Math.max(0, Math.floor((maxMinor - r2) / cvt))
                                        }
                                        const u1 = l.unit_cost1 ?? l.unit_cost
                                        const u2 = cvt > 1 ? ((l.unit_cost2 ?? 0) > 0 ? (l.unit_cost2 ?? 0) : calcLevel2FromLevel1(u1, cvt)) : 0
                                        return {
                                          ...l,
                                          received_qty: r1,
                                          received_qty1: r1,
                                          unit_cost2: u2,
                                          adjusted_amount: Math.round((r1 * u1 + r2 * u2) * 100) / 100,
                                        }
                                      }))
                                    }}
                                    className={cn(
                                      "h-7 text-xs text-right font-mono font-bold px-1 w-full bg-white dark:bg-slate-800",
                                      isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                    )}
                                  />
                                </TableCell>

                                {/* 10. จำนวนรับ (#2) */}
                                <TableCell className="text-right px-0.5 py-1">
                                  <AS400AmountInput
                                    decimals={0}
                                    value={line.received_qty2 ?? 0}
                                    disabled={isRowLocked || effectiveCvt(line.conv_qty) <= 1}
                                    onChange={(rawVal) => {
                                      setReceiveLines(prev => prev.map((l, i) => {
                                        if (i !== targetIdx) return l
                                        const cvt = effectiveCvt(l.conv_qty)
                                        const r1 = l.received_qty1 ?? l.received_qty
                                        const r2 = cvt > 1 ? Math.max(0, Math.round(rawVal)) : 0
                                        const u1 = l.unit_cost1 ?? l.unit_cost
                                        const u2 = cvt > 1 ? ((l.unit_cost2 ?? 0) > 0 ? (l.unit_cost2 ?? 0) : calcLevel2FromLevel1(u1, cvt)) : 0
                                        return {
                                          ...l,
                                          received_qty2: r2,
                                          unit_cost2: u2,
                                          adjusted_amount: Math.round((r1 * u1 + r2 * u2) * 100) / 100,
                                        }
                                      }))
                                    }}
                                    onBlur={() => {
                                      setReceiveLines(prev => prev.map((l, i) => {
                                        if (i !== targetIdx) return l
                                        const cvt = effectiveCvt(l.conv_qty)
                                        const maxMinor = (l.balance_qty1 ?? l.balance_qty ?? 0) * cvt + (l.balance_qty2 ?? 0)
                                        const norm = normalizeDualQty(l.received_qty1 ?? l.received_qty, l.received_qty2 ?? 0, cvt)
                                        let r1 = norm.qty1
                                        let r2 = norm.qty2
                                        if (maxMinor > 0 && r1 * cvt + r2 > maxMinor) {
                                          r1 = Math.floor(maxMinor / cvt)
                                          r2 = maxMinor % cvt
                                        }
                                        if (r1 === (l.received_qty1 ?? l.received_qty) && r2 === (l.received_qty2 ?? 0)) return l
                                        const u1 = l.unit_cost1 ?? l.unit_cost
                                        const u2 = cvt > 1 ? ((l.unit_cost2 ?? 0) > 0 ? (l.unit_cost2 ?? 0) : calcLevel2FromLevel1(u1, cvt)) : 0
                                        return {
                                          ...l,
                                          received_qty: r1,
                                          received_qty1: r1,
                                          received_qty2: r2,
                                          unit_cost2: u2,
                                          adjusted_amount: Math.round((r1 * u1 + r2 * u2) * 100) / 100,
                                        }
                                      }))
                                    }}
                                    className={cn(
                                      "h-7 text-xs text-right font-mono px-1 w-full bg-white dark:bg-slate-800",
                                      (isRowLocked || effectiveCvt(line.conv_qty) <= 1) && "bg-slate-100 dark:bg-slate-800 cursor-not-allowed text-slate-400"
                                    )}
                                  />
                                </TableCell>

                                {/* 11. ราคาต่อหน่วย (#1) */}
                                <TableCell className="text-right px-1 py-1">
                                  <AS400AmountInput
                                    decimals={2}
                                    value={line.unit_cost1 ?? line.unit_cost}
                                    disabled={isRowLocked}
                                    onChange={(rawNum) => {
                                      setReceiveLines(prev => prev.map((l, i) => {
                                        if (i !== targetIdx) return l
                                        const cvt = effectiveCvt(l.conv_qty)
                                        const u1 = Math.max(0, Math.round(rawNum * 100) / 100)
                                        const u2 = calcLevel2FromLevel1(u1, cvt)
                                        const r1 = l.received_qty1 ?? l.received_qty
                                        const r2 = l.received_qty2 ?? 0
                                        return {
                                          ...l,
                                          unit_cost: u1,
                                          unit_cost1: u1,
                                          unit_cost1_str: formatCost(u1),
                                          unit_cost2: u2,
                                          unit_cost2_str: formatDecimal(u2, 3),
                                          adjusted_amount: Math.round((r1 * u1 + r2 * u2) * 100) / 100,
                                        }
                                      }))
                                    }}
                                    className={cn(
                                      "h-7 text-xs text-right font-mono font-bold px-1.5 w-full bg-white dark:bg-slate-800",
                                      isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                    )}
                                  />
                                </TableCell>

                                {/* 12. จำนวนเงิน (บาท) */}
                                <TableCell
                                  className={cn(
                                    "text-right font-mono tabular-nums font-bold px-1.5 py-1 whitespace-nowrap text-xs",
                                    isRowLocked
                                      ? "text-red-700 dark:text-red-400 font-bold"
                                      : "text-slate-900 dark:text-slate-100"
                                  )}
                                >
                                  {formatCurrency(line.adjusted_amount || ((line.received_qty1 ?? line.received_qty) * (line.unit_cost1 ?? line.unit_cost)))}
                                </TableCell>

                                {/* 13. คำอธิบายรายการ */}
                                <TableCell className="text-left px-1 py-1">
                                  <Input
                                    value={line.note || ""}
                                    disabled={isRowLocked}
                                    maxLength={25}
                                    onChange={(e) => {
                                      const val = e.target.value
                                      setReceiveLines(prev => prev.map((l, i) => i === targetIdx ? { ...l, note: val } : l))
                                    }}
                                    className={cn(
                                      "h-7 text-xs px-1.5 w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100",
                                      isRowLocked && "bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 cursor-not-allowed text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                    )}
                                  />
                                </TableCell>

                                {/* 14. สถานะ */}
                                <TableCell className="text-center px-1 py-1">
                                  {formStatus === "I" || line.status === "I" ? (
                                    <Badge variant="destructive" className="text-[10px] px-2 py-0.5 bg-rose-50 text-rose-700 border-rose-300 font-bold rounded-full border">
                                      ยกเลิก
                                    </Badge>
                                  ) : (
                                    <Badge
                                      variant="outline"
                                      className={cn(
                                        "text-[10px] px-2 py-0.5 rounded-full border",
                                        isRowLocked
                                          ? "bg-red-50 text-red-700 border-red-300 dark:bg-red-950/40 dark:text-red-400 font-bold"
                                          : "bg-emerald-50 text-emerald-700 border-emerald-300 font-medium"
                                      )}
                                    >
                                      ปกติ
                                    </Badge>
                                  )}
                                </TableCell>

                                {/* 15. ลบ */}
                                {!isReadOnly && (
                                  <TableCell className="text-center px-0.5 py-1">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setReceiveLines(prev => prev.filter((_, i) => i !== targetIdx))}
                                      className="h-6 w-6 p-0 mx-auto text-red-600 hover:text-red-700 hover:bg-red-50 flex items-center justify-center"
                                      title="ลบรายการนี้"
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
                </>
              ) : (
                /* G/L Distribution View (GSKGT1) */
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
                            <TableRow key={`gl-${idx}`} className="divide-x divide-slate-100 dark:divide-slate-800/60 hover:bg-slate-50/70">
                              <TableCell className="text-center font-mono py-1.5 px-1 text-slate-500">{g.rc_no}</TableCell>
                              <TableCell className="text-center font-mono font-semibold py-1.5">{g.prefix_code}</TableCell>
                              <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1.5">{g.account_code}</TableCell>
                              <TableCell className="py-1.5 px-2">
                                <div className="font-medium text-slate-800 dark:text-slate-200">{g.account_name}</div>
                                <div className="text-[11px] text-slate-400 font-mono truncate max-w-md">{g.description}</div>
                              </TableCell>
                              <TableCell className="text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 py-1.5 px-2">
                                {g.debit > 0 ? formatCurrency(g.debit) : ""}
                              </TableCell>
                              <TableCell className="text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 py-1.5 px-2">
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

              {/* Totals Summary Card (shrink-0 - Fixed below Table matching Images 1, 3, 5) */}
              <div className="shrink-0 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 px-4 py-2">
                <div className="flex flex-col md:flex-row items-center justify-between gap-3">
                  {/* Thai Baht text on Left */}
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-600 dark:text-slate-400 text-xs">จำนวนเงินตัวอักษร:</span>
                    <span className="font-bold text-blue-700 dark:text-blue-300 text-xs sm:text-sm">
                      ( {thaiBahtText(calculatedNetAmount)} )
                    </span>
                  </div>

                  {/* 4 Summary Boxes on Right */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full md:w-auto text-xs">
                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                      <span className="text-[10px] text-slate-500">มูลค่าสินค้าก่อนภาษี</span>
                      <span className="font-mono tabular-nums font-bold text-xs text-slate-900 dark:text-slate-100">
                        {formatCurrency(calculatedBeforeVat)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                      <span className="text-[10px] text-slate-500">ส่วนลด</span>
                      <span className="font-mono tabular-nums font-bold text-xs text-slate-900 dark:text-slate-100">
                        0.00
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                      <span className="text-[10px] text-slate-500">ภาษีมูลค่าเพิ่ม (7%)</span>
                      <span className="font-mono tabular-nums font-bold text-xs text-slate-900 dark:text-slate-100">
                        {formatCurrency(calculatedVatAmount)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-right">
                      <span className="text-[10px] font-bold text-blue-800 dark:text-blue-300">รวมเงินทั้งสิ้น</span>
                      <span className="font-mono tabular-nums font-black text-sm text-blue-700 dark:text-blue-300">
                        {formatCurrency(calculatedNetAmount)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

            </div>
          </div>

          {/* Sticky Bottom Action Bar (matching Images 1, 3, 5) */}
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
              ผู้บันทึก : {formCreatedBy || "Admin"} : {formReceiptDate} | สถานะ : {formStatus === "I" ? "ยกเลิก" : "ปกติ"}
            </div>

            <div className="flex items-center gap-2">
              {isEditMode && formReceiptNo && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="text-xs h-8 px-3 flex items-center gap-1.5 border-blue-400 text-blue-700 hover:bg-blue-50 font-medium"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์เอกสาร</span>
                </Button>
              )}

              {isEditMode && formReceiptNo && formIsEditable && formStatus !== "I" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsCancelModalOpen(true)}
                  className="text-xs h-8 px-4 flex items-center gap-1.5 font-bold text-rose-600 border-rose-300 hover:bg-rose-50"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>ขอยกเลิก (F21)</span>
                </Button>
              )}

              {!isReadOnly && (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveReceipt}
                  disabled={submitting || Boolean(duplicateInvoiceError)}
                  title={duplicateInvoiceError || "บันทึกข้อมูลใบรับสินค้า"}
                  className={cn(
                    "bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-5 h-8 flex items-center gap-1.5 shadow-sm",
                    duplicateInvoiceError && "opacity-60 cursor-not-allowed bg-rose-600 hover:bg-rose-600"
                  )}
                >
                  <Check className="w-4 h-4" />
                  <span>{submitting ? "กำลังบันทึก..." : "บันทึก"}</span>
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="text-xs h-8 px-3 border-slate-300 text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                ออก (F3)
              </Button>
            </div>
          </div>

        </div>
      )}


      {/* ─────────────────────────────────────────────────────────────
          MODAL: เลือกใบสั่งซื้อที่ค้างรับ (Select Pending PO Modal F4)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isPOSelectModalOpen} onOpenChange={setIsPOSelectModalOpen}>
        <DialogContent className="max-w-6xl max-h-[85vh] flex flex-col p-0" showClose={false}>
          <DialogHeader className="p-4 border-b">
            <div className="flex items-center justify-between">
              <DialogTitle className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <PackageCheck className="h-5 w-5 text-blue-600" />
                <span>เลือกใบสั่งซื้อที่ค้างรับสินค้า (Open Purchase Orders)</span>
              </DialogTitle>
              {formVendorCode && (
                <div className="flex items-center gap-1.5">
                  <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                    ผู้ขาย: {formVendorCode} {formVendorName ? `— ${formVendorName}` : ""}
                  </Badge>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => fetchPendingPOs("ALL")}
                    className="h-6 text-[11px] text-slate-500 hover:text-slate-800"
                  >
                    ดูทุกผู้ขาย
                  </Button>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 mt-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  value={poModalSearch}
                  onChange={(e) => setPoModalSearch(e.target.value)}
                  className="pl-8 text-xs h-8 bg-white dark:bg-slate-800"
                />
              </div>
              {formVendorCode && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => fetchPendingPOs(formVendorCode)}
                  className="h-8 text-xs gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  กรองผู้ขายนี้
                </Button>
              )}
            </div>
          </DialogHeader>

          <div className="p-4 overflow-y-auto flex-1 space-y-3 text-xs">
            {loadingPOs ? (
              <div className="py-12 text-center text-slate-500 flex flex-col items-center gap-2">
                <RefreshCw className="h-6 w-6 animate-spin text-blue-600" />
                <span>กำลังดึงรายการใบสั่งซื้อที่ค้างรับ...</span>
              </div>
            ) : filteredPendingPOs.length === 0 ? (
              <div className="py-12 text-center text-slate-400">
                ไม่พบใบสั่งซื้อที่ค้างรับสินค้าในงวดนี้
              </div>
            ) : (
              <Table className="text-xs">
                <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0">
                  <TableRow>
                    <TableHead className="w-24 font-bold">เลขที่ PO</TableHead>
                    <TableHead className="w-24 font-bold">วันที่ PO</TableHead>
                    <TableHead className="w-20 font-bold">รหัสผู้ขาย</TableHead>
                    <TableHead className="min-w-[150px] font-bold">ชื่อผู้จำหน่าย</TableHead>
                    <TableHead className="w-28 font-bold">เลขเครื่อง / คัสซี</TableHead>
                    <TableHead className="w-24 font-bold">รหัสสินค้า</TableHead>
                    <TableHead className="w-14 text-right font-bold">สั่ง (#1)</TableHead>
                    <TableHead className="w-14 text-right font-bold text-slate-500">สั่ง (#2)</TableHead>
                    <TableHead className="w-16 text-right font-bold text-amber-600">ค้างรับ (#1)</TableHead>
                    <TableHead className="w-16 text-right font-bold text-amber-600">ค้างรับ (#2)</TableHead>
                    <TableHead className="w-24 text-right font-bold">ราคา/หน่วย</TableHead>
                    <TableHead className="w-16 text-center font-bold">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPendingPOs.map((po, idx) => (
                    <TableRow
                      key={`po-${po.po_no}-${po.seq_no}-${idx}`}
                      onDoubleClick={() => handleSelectPOItem(po)}
                      className="hover:bg-blue-50/50 cursor-pointer"
                    >
                      <TableCell className="font-mono font-bold text-blue-700 py-2">
                        {formatDocNo(po.po_no)} ({po.seq_no})
                      </TableCell>
                      <TableCell className="font-mono py-2 font-medium">{po.po_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono py-2 font-bold text-red-700 dark:text-red-400">{po.vendor_code}</TableCell>
                      <TableCell className="py-2 truncate max-w-[180px]">{po.vendor_name}</TableCell>
                      <TableCell className="font-mono py-2 text-[11px]">
                        <span className="font-bold text-slate-800 dark:text-slate-200">{po.engine_no || "-"}</span>
                        {po.chassis_no && po.chassis_no !== po.engine_no && (
                          <span className="block text-[10px] text-slate-400 font-normal truncate max-w-[130px]" title={`คัสซี: ${po.chassis_no}`}>
                            คัสซี: {po.chassis_no}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="font-mono font-medium py-2">{po.item_code}</TableCell>
                      <TableCell className="text-right font-mono py-2">{formatDecimal(po.order_qty1 !== undefined ? po.order_qty1 : po.order_qty, 0)}</TableCell>
                      <TableCell className="text-right font-mono text-slate-500 py-2">{formatDecimal(po.order_qty2 ?? 0, 0)}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-amber-600 py-2">{formatDecimal(po.balance_qty1 !== undefined ? po.balance_qty1 : po.balance_qty, 0)}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-amber-600 py-2">{formatDecimal(po.balance_qty2 ?? 0, 0)}</TableCell>
                      <TableCell className="text-right font-mono py-2">{formatCurrency(po.unit_cost1 !== undefined ? po.unit_cost1 : po.unit_cost)}</TableCell>
                      <TableCell className="text-center py-2">
                        <Button
                          size="sm"
                          onClick={() => handleSelectPOItem(po)}
                          className="h-6 px-2 text-[11px] bg-blue-600 hover:bg-blue-700 text-white"
                        >
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>

          <DialogFooter className="p-3 border-t bg-slate-50 dark:bg-slate-800/50 flex justify-between items-center">
            <span className="text-xs text-slate-500">ดับเบิลคลิกที่แถวเพื่อเลือกรายการ หรือคลิกปุ่มเลือก</span>
            <Button variant="outline" size="sm" onClick={() => setIsPOSelectModalOpen(false)}>
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* ─────────────────────────────────────────────────────────────
          MODAL: พิมพ์ใบรับสินค้า (Reprint Delivery Note PDF — APM130P)
          Rule 23: Uses printElement('printable-area', ...)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-0" showClose={false}>
          <DialogHeader className="p-4 border-b">
            <div className="flex items-center justify-between gap-2">
              <DialogTitle className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Printer className="h-5 w-5 text-blue-600" />
                <span>ตัวอย่างก่อนพิมพ์ — ใบรับสินค้าผ่านใบสั่งซื้อ</span>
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

          <div className="p-6 overflow-y-auto flex-1 bg-slate-100 dark:bg-slate-950">
            {printTab === "gl" ? (
              <StandardGlPrintView
                id="apm130-print-gl"
                companyName={companies.find(c => c.code === formCompany)?.name || "บ.ระยองอีซูซุเซลส์ จก."}
                voucherTitle="ใบสำคัญรับสินค้าผ่านใบสั่งซื้อ และรายการลงบัญชีแยกประเภท"
                docNo={formatDocNo(formReceiptNo || selectedReceiptItem?.receipt_no)}
                docDate={formReceiptDate || selectedReceiptItem?.receipt_date_formatted || "-"}
                metaLines={[
                  { label: "ผู้จำหน่าย", value: `${formVendorCode || selectedReceiptItem?.vendor_code || ""} — ${formVendorName || selectedReceiptItem?.vendor_name || ""}` },
                  { label: "เลขที่ใบส่งของ/ใบกำกับภาษี", value: formDeliveryNoteNo || selectedReceiptItem?.invoice_no },
                ]}
                lines={glLines}
              />
            ) : (
            <div id="printable-area" className="bg-white text-slate-900 p-6 border border-slate-300 rounded shadow-sm space-y-4 text-xs">
              {/* Company Header */}
              <div className="text-center border-b border-slate-300 pb-3 space-y-1">
                <h2 className="text-base font-bold">
                  {companies.find(c => c.code === formCompany)?.name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}
                </h2>
                <p className="text-slate-600 font-semibold">
                  ใบรับสินค้าผ่านใบสั่งซื้อ (GOODS RECEIPT VOUCHER — APM130P)
                </p>
                <div className="flex justify-between items-center text-[11px] text-slate-600 pt-2 font-mono">
                  <span>เลขที่ใบรับสินค้า: <strong>{formatDocNo(formReceiptNo || selectedReceiptItem?.receipt_no)}</strong></span>
                  <span>วันที่รับของ: <strong>{formReceiptDate || selectedReceiptItem?.receipt_date_formatted}</strong></span>
                </div>
              </div>

              {/* Vendor & PO Details */}
              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded border border-slate-200">
                <div>
                  <span className="text-slate-500">ผู้จำหน่าย:</span>{" "}
                  <strong>{formVendorCode || selectedReceiptItem?.vendor_code} — {formVendorName || selectedReceiptItem?.vendor_name}</strong>
                </div>
                <div>
                  <span className="text-slate-500">อ้างอิงใบสั่งซื้อ (P.O. No.):</span>{" "}
                  <strong className="font-mono">{formatDocNo(receiveLines[0]?.po_no || selectedReceiptItem?.po_no)}</strong>
                </div>
                <div>
                  <span className="text-slate-500">เลขที่ใบส่งของ / ใบกำกับภาษี:</span>{" "}
                  <strong className="font-mono">{formDeliveryNoteNo || selectedReceiptItem?.invoice_no || "-"}</strong>
                </div>
                <div>
                  <span className="text-slate-500">คลังรับสินค้า:</span>{" "}
                  <strong className="font-mono">{formWarehouse || selectedReceiptItem?.warehouse_code}</strong>
                </div>
              </div>

              {/* Line Items Table */}
              <Table className="text-xs border border-slate-300">
                <TableHeader className="bg-slate-100">
                  <TableRow>
                    <TableHead className="w-10 text-center text-slate-900 font-bold">ลำดับ</TableHead>
                    <TableHead className="w-24 text-center text-slate-900 font-bold">เลขที่ PO</TableHead>
                    <TableHead className="w-28 text-slate-900 font-bold">รหัสสินค้า</TableHead>
                    <TableHead className="text-slate-900 font-bold">ชื่อสินค้า</TableHead>
                    <TableHead className="w-36 text-slate-900 font-bold">คัสซี / เลขตัวถัง</TableHead>
                    <TableHead className="w-16 text-right text-slate-900 font-bold">จำนวน</TableHead>
                    <TableHead className="w-24 text-right text-slate-900 font-bold">ราคา/หน่วย</TableHead>
                    <TableHead className="w-28 text-right text-slate-900 font-bold">จำนวนเงิน (บาท)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {receiveLines.map((line, idx) => (
                    <TableRow key={`prn-${idx}`}>
                      <TableCell className="text-center font-mono py-1.5">{idx + 1}</TableCell>
                      <TableCell className="text-center font-mono py-1.5">{formatDocNo(line.po_no)}</TableCell>
                      <TableCell className="font-mono font-bold py-1.5">{line.item_code}</TableCell>
                      <TableCell className="py-1.5">{line.item_name || line.item_code}</TableCell>
                      <TableCell className="font-mono text-[11px] py-1.5">{line.chassis_no || "-"}</TableCell>
                      <TableCell className="text-right font-mono py-1.5">{line.received_qty1 ?? line.received_qty}</TableCell>
                      <TableCell className="text-right font-mono py-1.5">{formatCurrency(line.unit_cost1 ?? line.unit_cost)}</TableCell>
                      <TableCell className="text-right font-mono font-bold py-1.5">
                        {formatCurrency(line.adjusted_amount || ((line.received_qty1 ?? line.received_qty) * (line.unit_cost1 ?? line.unit_cost)))}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {/* Totals */}
              <div className="flex justify-between items-start pt-2 border-t border-slate-200">
                <div className="space-y-1 text-xs">
                  <div>จำนวนเงินตัวอักษร: <strong>( {thaiBahtText(calculatedNetAmount)} )</strong></div>
                  <div className="text-slate-500">ผู้บันทึก: {formCreatedBy || "Admin"}</div>
                </div>
                <div className="text-right space-y-1 font-mono text-xs min-w-[220px]">
                  <div className="flex justify-between">
                    <span className="text-slate-600">มูลค่าสินค้าก่อนภาษี:</span>
                    <span>{formatCurrency(calculatedBeforeVat)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">ภาษีมูลค่าเพิ่ม (7%):</span>
                    <span>{formatCurrency(calculatedVatAmount)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-sm border-t border-slate-300 pt-1">
                    <span>รวมเงินทั้งสิ้น:</span>
                    <span>{formatCurrency(calculatedNetAmount)} บาท</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-8 pt-8 text-center text-xs">
                <div className="border-t border-slate-300 pt-2">
                  <p>ลงชื่อ ..............................................................</p>
                  <p className="text-slate-500 mt-1">ผู้ตรวจรับสินค้า</p>
                </div>
                <div className="border-t border-slate-300 pt-2">
                  <p>ลงชื่อ ..............................................................</p>
                  <p className="text-slate-500 mt-1">ผู้ส่งสินค้า / ผู้จำหน่าย</p>
                </div>
              </div>
            </div>
            )}
          </div>

          <DialogFooter className="p-3 border-t bg-slate-50 dark:bg-slate-800/50 flex justify-between items-center">
            <span className="text-xs text-slate-500">
              {printTab === "gl" ? "รายการลงบัญชีแยกประเภท" : "ใบรับสินค้าผ่านใบสั่งซื้อ"}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setIsPrintModalOpen(false)}>
                ปิดหน้าต่าง
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  printTab === "gl"
                    ? printElement("apm130-print-gl", `รายการลงบัญชี #${formatDocNo(formReceiptNo || selectedReceiptItem?.receipt_no)}`)
                    : printElement("printable-area", `ใบรับสินค้า #${formatDocNo(formReceiptNo || selectedReceiptItem?.receipt_no)}`)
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
          MODAL: ยืนยันยกเลิกใบรับสินค้า (Cancel Confirmation)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isCancelModalOpen} onOpenChange={setIsCancelModalOpen}>
        <DialogContent className="max-w-md" showClose={false}>
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-rose-600 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              <span>ยืนยันการยกเลิกใบรับสินค้า #{formatDocNo(formReceiptNo || selectedReceiptNo)}</span>
            </DialogTitle>
          </DialogHeader>

          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            คุณแน่ใจหรือไม่ว่าต้องการยกเลิกใบรับสินค้านี้? เมื่อยกเลิกแล้ว:
            <br />• สถานะเอกสารจะเปลี่ยนเป็น <strong>ยกเลิก</strong>
            <br />• จำนวนที่ตัดรับจะถูก <strong>คืนยอดค้างรับกลับไปยังใบสั่งซื้อ (PO)</strong> โดยอัตโนมัติ
            <br />• รายการตั้งหนี้ (BIKYM1) และการลงบัญชี (GSKGT1) จะถูกยกเลิก
          </p>

          <DialogFooter className="gap-2 pt-3">
            <Button variant="outline" size="sm" onClick={() => setIsCancelModalOpen(false)}>
              ย้อนกลับ
            </Button>
            <Button
              size="sm"
              onClick={handleCancelReceipt}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs"
            >
              ยืนยันยกเลิกใบรับสินค้า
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
                    vendorList.map((v: any) => (
                      <TableRow
                        key={v.vendor_code}
                        onDoubleClick={() => {
                          setFormVendorCode(v.vendor_code)
                          setFormVendorName(v.vendor_name_th || "")
                          if (v.credit_term) {
                            setFormCreditTerm(Number(v.credit_term) || 30)
                            setFormDueDate(calculateDueDate(formDeliveryDate, Number(v.credit_term) || 30))
                          }
                          setVendorModalOpen(false)
                          fetchPendingPOs(v.vendor_code)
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
                              setFormVendorCode(v.vendor_code)
                              setFormVendorName(v.vendor_name_th || "")
                              if (v.credit_term) {
                                setFormCreditTerm(Number(v.credit_term) || 30)
                                setFormDueDate(calculateDueDate(formDeliveryDate, Number(v.credit_term) || 30))
                              }
                              setVendorModalOpen(false)
                              fetchPendingPOs(v.vendor_code)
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
        </DialogContent>
      </Dialog>

      <ChassisLookupModal
        open={chassisModalOpen}
        onOpenChange={setChassisModalOpen}
        initialSearch={chassisModalSearch}
        onSelect={(v) => {
          if (activeChassisLineIndex !== null) {
            applyChassisToReceiveLine(activeChassisLineIndex, v)
          }
        }}
      />

    </div>
  )
}
