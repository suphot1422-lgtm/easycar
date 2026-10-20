"use client"

import React, { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ArrowLeft,
  ChevronLeft, ChevronRight, Check, XCircle,
  Printer, AlertTriangle, Eye, Plus, Download,
  Truck, PackageCheck, Building2, Layers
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
import { exportReportToExcel } from "@/lib/report-exporter"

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
  receipt_date: number
  receipt_date_formatted: string
  dept_code: string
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
  item_code: string
  item_name: string
  color_code: string
  chassis_no: string
  engine_no: string
  order_qty: number
  order_qty1?: number
  order_qty2?: number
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
  balance_qty: number
  balance_qty1?: number
  balance_qty2?: number
  received_qty: number
  received_qty1?: number
  received_qty2?: number
  unit_cost: number
  unit_cost1?: number
  unit_cost2?: number
  discount_pct: number
  adjusted_amount: number
  warehouse_code: string
  branch_code: string
  dept_code: string
  note: string
}

interface LookupOption {
  code: string
  name: string
  [key: string]: any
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

export default function APM130Page() {
  const router = useRouter()

  // ── View Mode: "list" (Screen 1) or "detail" (Screen 2) ──
  const [viewMode, setViewMode] = useState<"list" | "detail">("list")

  // ── Screen 1: Filter & Listing State ──
  const [receipts, setReceipts] = useState<ReceiptItem[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmountSum, setTotalAmountSum] = useState(0)
  const [selectedReceiptNo, setSelectedReceiptNo] = useState<number | null>(null)
  const [selectedReceiptItem, setSelectedReceiptItem] = useState<ReceiptItem | null>(null)
  const [page, setPage] = useState(1)
  const pageSize = 10

  // Filter Bar controls (Screen 1)
  const [filterDocCode, setFilterDocCode] = useState("ALL") // ALL, 611, 614
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterDept, setFilterDept] = useState("ALL")
  const [filterStatus, setFilterStatus] = useState("ALL") // ALL, A, I
  const [filterDateFrom, setFilterDateFrom] = useState("")
  const [filterDateTo, setFilterDateTo] = useState("")
  const [filterSearch, setFilterSearch] = useState("")

  // ── Lookups ──
  const [companies, setCompanies] = useState<LookupOption[]>([])
  const [branches, setBranches] = useState<LookupOption[]>([])
  const [departments, setDepartments] = useState<LookupOption[]>([])

  // ── Screen 2: Form & Creation State ──
  const [isEditMode, setIsEditMode] = useState(false)
  const [formStatus, setFormStatus] = useState<string>("A")
  const [pendingPOs, setPendingPOs] = useState<PendingPOItem[]>([])
  const [loadingPOs, setLoadingPOs] = useState(false)
  const [selectedPOFilter, setSelectedPOFilter] = useState<string>("ALL")
  
  // Header form values (AS/400 SCRN01 - SCRN04 & SCRN07)
  const [formDocCode, setFormDocCode] = useState("611") // 611 = Car, 614 = Special/Other
  const [formPeriod, setFormPeriod] = useState(getCurrentTxnMonth())
  const [formCompany, setFormCompany] = useState("99")
  const [formBranch, setFormBranch] = useState("00")
  const [formDept, setFormDept] = useState("01")
  const [formWarehouse, setFormWarehouse] = useState("GD1")
  const [formReceiptNo, setFormReceiptNo] = useState<string>("")
  const [formReceiptDate, setFormReceiptDate] = useState(getTodayAS400Date())
  
  // Vendor & Delivery Note (SCRN07)
  const [formVendorCode, setFormVendorCode] = useState("")
  const [formVendorName, setFormVendorName] = useState("")
  const [formDeliveryNoteNo, setFormDeliveryNoteNo] = useState("")
  const [formDeliveryDate, setFormDeliveryDate] = useState(getTodayAS400Date())
  const [loadingVendor, setLoadingVendor] = useState(false)
  const [vendorModalOpen, setVendorModalOpen] = useState(false)
  const [loadingVendors, setLoadingVendors] = useState(false)
  const [vendorList, setVendorList] = useState<any[]>([])
  const [vendorSearch, setVendorSearch] = useState("")
  const [formInvoiceAmount, setFormInvoiceAmount] = useState<number>(0)
  const [formVatFlag, setFormVatFlag] = useState("Y")
  const [formVatType, setFormVatType] = useState("1") // 1 = VAT 7%, 2 = Undue, 3 = Ban VAT
  const [formVatPct, setFormVatPct] = useState(7.0)
  const [formVatIncluded, setFormVatIncluded] = useState("E") // I = Include, E = Exclude, N = No VAT

  // Line items for goods receipt
  const [formTab, setFormTab] = useState<"items" | "gl">("items")
  const [receiveLines, setReceiveLines] = useState<ReceiveLineInput[]>([])
  const [glLines, setGlLines] = useState<GLLine[]>([])
  const [submitting, setSubmitting] = useState(false)

  // ── Modal State: Reprint Receipt & Cancel Confirmation ──
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false)
  const [isPOSelectModalOpen, setIsPOSelectModalOpen] = useState(false)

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
        }
      } catch (err) {
        console.error("Failed to load lookups", err)
      }
    }
    loadLookups()
  }, [])

  // ── Fetch Receipts for Screen 1 ──
  const fetchReceipts = async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (filterCompany !== "ALL") q.append("company_code", filterCompany)
      if (filterBranch !== "ALL") q.append("branch_code", filterBranch)
      if (filterDept !== "ALL") q.append("dept_code", filterDept)
      if (filterDocCode !== "ALL") q.append("doc_code", filterDocCode)
      if (filterStatus !== "ALL") q.append("status", filterStatus)
      if (filterDateFrom) q.append("date_from", filterDateFrom)
      if (filterDateTo) q.append("date_to", filterDateTo)
      if (filterSearch) q.append("search", filterSearch)
      q.append("limit", "100")
      q.append("offset", "0")

      const res = await fetch(`${API_BASE}/api/purchasing/apm130/receipts?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        const items = data.items || []
        setReceipts(items)
        setTotalCount(data.total || items.length)
        setTotalAmountSum(data.total_amount || 0)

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
  }, [filterCompany, filterBranch, filterDept, filterDocCode, filterStatus, filterDateFrom, filterDateTo, filterSearch])

  const [poModalSearch, setPoModalSearch] = useState("")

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

    // กรองรายการ PO ที่ถูกเลือกไปอยู่ในตารางตัดรับเข้าคลัง (receiveLines) แล้วออกไป
    const selectedKeySet = new Set(receiveLines.map(line => `${String(line.po_no)}-${String(line.po_seq_no)}`))
    list = list.filter(po => !selectedKeySet.has(`${String(po.po_no)}-${String(po.seq_no)}`))

    if (poModalSearch.trim()) {
      const s = poModalSearch.trim().toLowerCase()
      list = list.filter(po => 
        String(po.po_no).includes(s) ||
        (po.vendor_code || "").toLowerCase().includes(s) ||
        (po.vendor_name || "").toLowerCase().includes(s) ||
        (po.item_code || "").toLowerCase().includes(s) ||
        (po.chassis_no || "").toLowerCase().includes(s)
      )
    }
    return list
  }, [pendingPOs, poModalSearch, receiveLines])

  // ── Pagination Calculation ──
  const totalPages = Math.ceil(receipts.length / pageSize) || 1
  const displayedReceipts = useMemo(() => {
    const start = (page - 1) * pageSize
    return receipts.slice(start, start + pageSize)
  }, [receipts, page, pageSize])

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
        setFormVendorCode(vInfo.vendor_code || cleanVno)
        setFormVendorName(vInfo.vendor_name_th || "")
        fetchPendingPOs(vInfo.vendor_code || cleanVno)
      } else {
        const err = await res.json().catch(() => ({}))
        alert(err.detail || `ไม่พบข้อมูลผู้จำหน่ายรหัส ${cleanVno} ในระบบ BIKVM1`)
        setFormVendorName("")
      }
    } catch (e) {
      console.error("Error loading vendor info", e)
      alert(`ไม่สามารถดึงข้อมูลผู้จำหน่ายรหัส ${cleanVno} ได้`)
    } finally {
      setLoadingVendor(false)
    }
  }

  // ── Open Screen 2 for New Receipt ──
  const handleOpenCreate = () => {
    setIsEditMode(false)
    setFormStatus("A")
    const todayStr = getTodayAS400Date()
    const periodStr = getCurrentTxnMonth()
    setFormReceiptDate(todayStr)
    setFormDeliveryDate(todayStr)
    setFormPeriod(periodStr)
    setFormReceiptNo("")
    setFormVendorCode("")
    setFormVendorName("")
    setFormDeliveryNoteNo("")
    setFormInvoiceAmount(0)
    setReceiveLines([])
    setGlLines([])
    setFormTab("items")
    setViewMode("detail")

    fetchNextReceiptNumber(formDocCode, formCompany, formBranch, todayStr)
    fetchPendingPOs("")
  }

  useEffect(() => {
    if (viewMode === "detail" && !isEditMode && !formReceiptNo) {
      fetchNextReceiptNumber()
    }
  }, [viewMode, isEditMode])

  // ── Keyboard Shortcuts (F-Keys) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "detail") {
          setViewMode("list")
        } else {
          router.push("/")
        }
      } else if (e.key === "F1" && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        handleOpenCreate()
      } else if (e.key === "F2" && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        if (viewMode === "detail") {
          if (isEditMode) {
            setIsPrintModalOpen(true)
          } else {
            handleOpenVendorModal()
          }
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchReceipts()
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "detail") setViewMode("list")
      } else if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.altKey) {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase()
        if (viewMode === "detail" && tag !== "textarea" && tag !== "button" && !isPOSelectModalOpen && !vendorModalOpen && formStatus !== "I") {
          e.preventDefault()
          handleSaveReceipt()
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [viewMode, receipts, selectedReceiptNo, isEditMode, vendorSearch, isPOSelectModalOpen, vendorModalOpen, formStatus, receiveLines])

  // ── Open Screen 2 for View / Edit Detail ──
  const handleOpenDetail = async (item?: ReceiptItem) => {
    const target = item || selectedReceiptItem
    if (!target) return

    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm130/receipts/${target.receipt_no}?doc_code=${target.doc_code}&company_code=${target.company_code}`)
      if (res.ok) {
        const data = await res.json()
        setIsEditMode(true)
        setFormStatus(data.status || target.status || "A")
        setFormDocCode(data.doc_code || target.doc_code)
        setFormCompany(data.company_code || target.company_code)
        setFormBranch(data.branch_code || target.branch_code)
        setFormDept(data.dept_code || target.dept_code)
        setFormReceiptNo(String(data.receipt_no || target.receipt_no))
        setFormReceiptDate(data.receipt_date_formatted || target.receipt_date_formatted)
        setFormVendorCode(data.vendor_code || target.vendor_code)
        setFormVendorName(data.vendor_name || target.vendor_name)
        setFormDeliveryNoteNo(data.invoice_no || target.invoice_no || "")
        setFormDeliveryDate(data.receipt_date_formatted || target.receipt_date_formatted)
        setFormWarehouse(data.warehouse_code || target.warehouse_code)

        // Set VAT type: I = Include, E = Exclude, N = No VAT
        const rawVat = (data.vat_flag || data.items?.[0]?.vat_flag || target.vat_flag || "E").toUpperCase()
        if (rawVat === "I") {
          setFormVatIncluded("I")
        } else if (rawVat === "N") {
          setFormVatIncluded("N")
        } else {
          setFormVatIncluded("E")
        }
        setFormVatType(data.vat_type || data.items?.[0]?.vat_type || target.vat_type || "1")

        const lines: ReceiveLineInput[] = (data.items || []).map((it: any) => ({
          po_no: it.po_no,
          po_seq_no: it.seq_no,
          item_code: it.item_code,
          item_name: it.item_name,
          chassis_no: it.chassis_no || "",
          engine_no: it.engine_no || "",
          color_code: it.color_code || "",
          order_qty: it.order_qty,
          order_qty1: it.order_qty,
          order_qty2: 0,
          already_received_qty: it.received_qty,
          already_received_qty1: it.received_qty,
          already_received_qty2: 0,
          balance_qty: it.balance_qty,
          balance_qty1: it.balance_qty,
          balance_qty2: 0,
          received_qty: it.received_qty,
          received_qty1: it.received_qty,
          received_qty2: 0,
          unit_cost: it.unit_cost,
          unit_cost1: it.unit_cost,
          unit_cost2: 0,
          discount_pct: 0,
          adjusted_amount: it.received_amount,
          warehouse_code: it.warehouse_code,
          branch_code: it.branch_code,
          dept_code: it.dept_code,
          note: "",
        }))
        setReceiveLines(lines)
        if (data.gl_entries && Array.isArray(data.gl_entries) && data.gl_entries.length > 0) {
          setGlLines(data.gl_entries)
        }
        setFormTab("items")
        setViewMode("detail")

        // โหลดรายการ PO ที่ค้างรับของผู้ขายรายนี้ไว้ล่วงหน้า (ส่ง receipt_no ไปด้วยเพื่อให้ PO ที่ถูกรับในใบนี้ปรากฏกลับมาเมื่อผู้ใช้ลบรายการออกจากตาราง)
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
    // Check if already in receiveLines
    const exists = receiveLines.find(x => x.po_no === po.po_no && x.po_seq_no === po.seq_no)
    if (exists) {
      alert(`รายการ PO #${po.po_no} ลำดับ ${po.seq_no} ถูกเลือกอยู่ในตารางแล้ว`)
      return
    }

    if (!formVendorCode) {
      setFormVendorCode(po.vendor_code)
      setFormVendorName(po.vendor_name)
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

    const q1 = po.balance_qty1 !== undefined ? po.balance_qty1 : po.balance_qty
    const q2 = po.balance_qty2 !== undefined ? po.balance_qty2 : 0
    const rec1 = q1 > 0 ? q1 : 1
    const rec2 = q2 > 0 ? q2 : 0
    const u1 = po.unit_cost1 !== undefined ? po.unit_cost1 : po.unit_cost
    const u2 = po.unit_cost2 !== undefined ? po.unit_cost2 : 0

    const newLine: ReceiveLineInput = {
      po_no: po.po_no,
      po_seq_no: po.seq_no,
      item_code: po.item_code,
      item_name: po.item_name,
      chassis_no: po.chassis_no || "",
      engine_no: po.engine_no || "",
      color_code: po.color_code || "",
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
      unit_cost2: u2,
      discount_pct: 0,
      adjusted_amount: Math.round((rec1 * u1 + rec2 * u2) * 100) / 100,
      warehouse_code: po.warehouse_code || formWarehouse,
      branch_code: po.branch_code || formBranch,
      dept_code: po.dept_code || formDept,
      note: po.note || "",
    }

    setReceiveLines(prev => [...prev, newLine])
    setIsPOSelectModalOpen(false)
  }

  // ── Calculate Totals for Screen 2 ──
  const lineItemsSum = useMemo(() => {
    return receiveLines.reduce((sum, item) => sum + (item.adjusted_amount || (item.received_qty * item.unit_cost)), 0)
  }, [receiveLines])

  const calculatedTotalAmount = lineItemsSum

  const { calculatedBeforeVat, calculatedVatAmount, calculatedNetAmount } = useMemo(() => {
    const gross = lineItemsSum
    if (gross <= 0) {
      return { calculatedBeforeVat: 0.00, calculatedVatAmount: 0.00, calculatedNetAmount: 0.00 }
    }

    if (formVatIncluded === "I") {
      // รวมใน (Include): gross คือยอดรวมสุทธิ -> ถอดภาษี 7/107
      const vat = Math.round((gross * 7 / 107) * 100) / 100
      const net = Math.round((gross - vat) * 100) / 100
      return { calculatedBeforeVat: net, calculatedVatAmount: vat, calculatedNetAmount: gross }
    } else if (formVatIncluded === "E") {
      // แยกนอก (Exclude): gross คือยอดก่อนภาษี -> คิด VAT 7% เพิ่ม
      const vat = Math.round((gross * 0.07) * 100) / 100
      const total = Math.round((gross + vat) * 100) / 100
      return { calculatedBeforeVat: gross, calculatedVatAmount: vat, calculatedNetAmount: total }
    } else {
      // ไม่มีภาษี (No VAT)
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
      // 🚗 AS/400 DCD 405 (รถยนต์)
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
      // 📦 AS/400 DCD 404 (ทั่วไป / อะไหล่)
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

  // ── Save Goods Receipt (POST to Backend) ──
  const handleSaveReceipt = async () => {
    if (receiveLines.length === 0) {
      alert("กรุณาเลือกรายการสินค้าจากใบสั่งซื้อที่จะรับเข้าอย่างน้อย 1 รายการ")
      return
    }
    if (!formDeliveryNoteNo) {
      alert("กรุณาระบุเลขที่ใบส่งของ / ใบกำกับภาษีของผู้จำหน่าย")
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
        receipt_no: formReceiptNo ? parseInt(formReceiptNo) : null,
        receipt_date: formReceiptDate,
        vendor_code: formVendorCode,
        delivery_note_no: formDeliveryNoteNo,
        delivery_date: formDeliveryDate,
        invoice_amount: calculatedNetAmount,
        receipt_amount: calculatedNetAmount,
        amount_before_vat: calculatedBeforeVat,
        amount_after_vat: calculatedNetAmount,
        vat_flag: formVatIncluded === "N" ? "N" : "Y",
        vat_type: formVatIncluded === "N" ? "" : formVatType,
        vat_pct: formVatIncluded === "N" ? 0 : formVatPct,
        vat_amount: calculatedVatAmount,
        vat_included: formVatIncluded,
        warehouse_code: formWarehouse,
        items: receiveLines.map((line, idx) => ({
          seq_no: idx + 1,
          po_no: line.po_no,
          po_seq_no: line.po_seq_no,
          item_code: line.item_code,
          item_name: line.item_name,
          chassis_no: line.chassis_no,
          engine_no: line.engine_no,
          color_code: line.color_code,
          order_qty: line.order_qty,
          order_qty1: line.order_qty1 ?? line.order_qty,
          order_qty2: line.order_qty2 ?? 0,
          already_received_qty: line.already_received_qty,
          already_received_qty1: line.already_received_qty1 ?? line.already_received_qty,
          already_received_qty2: line.already_received_qty2 ?? 0,
          balance_qty: line.balance_qty,
          balance_qty1: line.balance_qty1 ?? line.balance_qty,
          balance_qty2: line.balance_qty2 ?? 0,
          received_qty: line.received_qty1 ?? line.received_qty,
          received_qty1: line.received_qty1 ?? line.received_qty,
          received_qty2: line.received_qty2 ?? 0,
          unit_cost: line.unit_cost1 ?? line.unit_cost,
          unit_cost1: line.unit_cost1 ?? line.unit_cost,
          unit_cost2: line.unit_cost2 ?? 0,
          discount_pct: line.discount_pct,
          adjusted_amount: line.adjusted_amount || (line.received_qty * line.unit_cost),
          warehouse_code: line.warehouse_code,
          branch_code: line.branch_code,
          dept_code: line.dept_code,
          note: line.note,
        })),
        gl_entries: glLines,
      }

      const url = isEditMode
        ? `${API_BASE}/api/purchasing/apm130/receipts/${formReceiptNo}`
        : `${API_BASE}/api/purchasing/apm130/receipts`
      const method = isEditMode ? "PUT" : "POST"

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      if (res.ok) {
        const result = await res.json()
        alert(result.message || (isEditMode ? "บันทึกการแก้ไขใบรับสินค้าเรียบร้อยแล้ว" : "บันทึกรับสินค้าเรียบร้อยแล้ว"))
        setViewMode("list")
        fetchReceipts()
      } else {
        const err = await res.json()
        alert(`เกิดข้อผิดพลาด: ${err.detail || "ไม่สามารถบันทึกได้"}`)
      }
    } catch (err) {
      console.error("Failed to save receipt", err)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSubmitting(false)
    }
  }

  // ── Cancel Goods Receipt (F21) ──
  const handleCancelReceipt = async () => {
    const targetRv = selectedReceiptNo || (formReceiptNo ? parseInt(formReceiptNo) : null)
    if (!targetRv) return
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm130/receipts/${targetRv}/cancel?company_code=${formCompany}&doc_code=${formDocCode}`, {
        method: "POST"
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "ยกเลิกใบรับสินค้าเรียบร้อยแล้ว")
        setIsCancelModalOpen(false)
        setViewMode("list")
        fetchReceipts()
      } else {
        const err = await res.json()
        alert(`ไม่สามารถยกเลิกได้: ${err.detail || "Error"}`)
      }
    } catch (err) {
      console.error("Cancel failed", err)
      alert("เกิดข้อผิดพลาดในการยกเลิกใบรับสินค้า")
    }
  }

  // ── Export to Excel (.csv) ──
  const handleExportCSV = () => {
    if (receipts.length === 0) {
      alert("ไม่มีข้อมูลสำหรับส่งออก")
      return
    }

    const headers = [
      "ลำดับ", "ประเภทใบรับ", "เลขที่ใบรับของ", "วันที่รับของ", "เลขที่ PO",
      "รหัสผู้ขาย", "ชื่อผู้จำหน่าย/เจ้าหนี้", "คลังสินค้า",
      "ก่อนภาษี", "หลังภาษี", "สถานะ", "เลขตัวถัง/แชสซี"
    ]

    const rows = receipts.map((r, idx) => [
      idx + 1,
      r.doc_code === "611" ? "รับรถยนต์" : (r.doc_code === "614" || r.doc_code === "601") ? "รับทั่วไป" : r.doc_code,
      r.receipt_no,
      r.receipt_date_formatted,
      r.po_no,
      r.vendor_code,
      r.vendor_name,
      r.warehouse_code || "GD1",
      r.amount_before_vat !== undefined ? r.amount_before_vat : r.received_amount,
      r.amount_after_vat !== undefined ? r.amount_after_vat : Math.round(r.received_amount * 1.07 * 100) / 100,
      r.status === "A" ? "ปกติ" : "ยกเลิก",
      r.chassis_no || "-"
    ])

    exportReportToExcel({
      reportCode: "APM130",
      reportTitle: "รายงานการรับสินค้า อ้างถึงใบสั่งซื้อ (Process Delivery Note)",
      params: {
        "บริษัท": filterCompany === "99" ? "99 - โตโยต้า บิ๊ก จำกัด" : filterCompany,
        "สาขา": filterBranch === "00" ? "00 - สำนักงานใหญ่" : filterBranch,
        "รหัสเอกสาร": filterDocCode,
        "สถานะ": filterStatus,
      },
      headers,
      rows,
      summary: {
        "จำนวนรายการทั้งหมด": `${receipts.length} รายการ`,
        "ยอดเงินรับรวมทั้งสิ้น": `${formatCurrency(totalAmountSum)} บาท`,
      }
    })
  }

  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-slate-950 font-sans">
      
      {/* ─────────────────────────────────────────────────────────────
          SCREEN 1: ผังรายการใบรับสินค้า (Bounded Viewport & Locked Footer per Rule 12)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          
          {/* Top Title / Breadcrumb (shrink-0) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-rose-600/10 text-rose-600 rounded">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground tracking-tight">
                    บันทึกและพิมพ์ใบรับสินค้า อ้างถึงใบสั่งซื้อ (APM130 — Process Delivery Note)
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] text-rose-600 bg-rose-500/10 border-rose-500/30">
                    APM130
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{totalCount}</strong> รายการ · ยอดเงินรับรวมทั้งสิ้น <strong className="font-mono text-foreground">{formatCurrency(totalAmountSum)}</strong> บาท
                </div>
              </div>
            </div>
          </div>

          {/* Filter Panel (shrink-0) */}
          <div className="bg-card border-b border-border p-2.5 text-xs shrink-0">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 mb-2">
              {/* บริษัท */}
              <div className="flex items-center gap-2">
                <span className="w-16 font-medium text-muted-foreground text-right shrink-0">บริษัท</span>
                <select
                  value={filterCompany}
                  onChange={(e) => { setFilterCompany(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
                  <option value="88">88 — อีซูซุอันดามันเซลส์</option>
                  <option value="ALL">ทุกบริษัท (ALL)</option>
                </select>
              </div>

              {/* สาขา */}
              <div className="flex items-center gap-2">
                <span className="w-12 font-medium text-muted-foreground text-right shrink-0">สาขา</span>
                <select
                  value={filterBranch}
                  onChange={(e) => { setFilterBranch(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="00">00 — สำนักงานใหญ่</option>
                  <option value="01">01 — สาขา 1</option>
                  <option value="02">02 — สาขา 2</option>
                  <option value="ALL">ทุกสาขา (ALL)</option>
                </select>
              </div>

              {/* แผนก */}
              <div className="flex items-center gap-2">
                <span className="w-12 font-medium text-muted-foreground text-right shrink-0">แผนก</span>
                <select
                  value={filterDept}
                  onChange={(e) => { setFilterDept(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="ALL">ทุกแผนก (ALL)</option>
                  <option value="01">01 — แผนกจัดซื้อ/คลัง</option>
                  <option value="11">11 — แผนกรถยนต์</option>
                  <option value="19">19 — แผนกบริการ</option>
                </select>
              </div>

              {/* ประเภทรับ */}
              <div className="flex items-center gap-2">
                <span className="w-16 font-medium text-muted-foreground text-right shrink-0">ประเภทรับ</span>
                <select
                  value={filterDocCode}
                  onChange={(e) => { setFilterDocCode(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="611">รับรถยนต์</option>
                  <option value="614">รับทั่วไป</option>
                </select>
              </div>
            </div>

            {/* Row 2: ช่วงวันที่, สถานะ, และ ค้นหา */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-border">
              <div className="md:col-span-6 flex items-center gap-2">
                <span className="w-20 font-medium text-muted-foreground text-right shrink-0">ช่วงวันที่รับ</span>
                <div className="w-32">
                  <AS400DatePicker
                    value={filterDateFrom}
                    onChange={(v) => { setFilterDateFrom(v); setPage(1) }}
                    placeholder="จาก วันที่"
                  />
                </div>
                <span className="text-muted-foreground shrink-0">ถึง</span>
                <div className="w-32">
                  <AS400DatePicker
                    value={filterDateTo}
                    onChange={(v) => { setFilterDateTo(v); setPage(1) }}
                    placeholder="ถึง วันที่"
                  />
                </div>
                <div className="flex items-center gap-1.5 ml-2">
                  <span className="font-medium text-muted-foreground shrink-0">สถานะ</span>
                  <select
                    value={filterStatus}
                    onChange={(e) => { setFilterStatus(e.target.value); setPage(1) }}
                    className="bg-background border border-border rounded px-2 py-1 text-xs text-foreground"
                  >
                    <option value="ALL">ทั้งหมด</option>
                    <option value="A">ปกติ (Active)</option>
                    <option value="I">ยกเลิก (Inactive)</option>
                  </select>
                </div>
              </div>

              <div className="md:col-span-6 flex items-center gap-2">
                <span className="w-28 font-medium text-muted-foreground text-right shrink-0">ค้นหาในตาราง</span>
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={filterSearch}
                    onChange={(e) => { setFilterSearch(e.target.value); setPage(1) }}
                    placeholder="เลขที่ PO, ใบรับของ, ผู้ขาย, รหัสสินค้า..."
                    className="pl-8 text-xs bg-background border-border h-7"
                  />
                </div>
                {(filterDocCode !== "ALL" || filterStatus !== "ALL" || filterDateFrom || filterDateTo || filterSearch) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setFilterDocCode("ALL")
                      setFilterStatus("ALL")
                      setFilterDateFrom("")
                      setFilterDateTo("")
                      setFilterSearch("")
                      setPage(1)
                    }}
                    className="h-7 text-xs text-rose-600 hover:text-rose-700 px-2"
                  >
                    ล้างตัวกรอง
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Main Data Table (flex-1 overflow-auto) */}
          <div className="flex-1 overflow-auto border-b border-border bg-card shadow-inner">
            <Table className="text-xs w-full border-collapse">
              <TableHeader className="sticky top-0 z-10 bg-muted/95 backdrop-blur shadow-xs border-b border-border">
                <TableRow className="h-7 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-bold">#</TableHead>
                  <TableHead className="w-28 text-center font-bold">ประเภทใบรับ</TableHead>
                  <TableHead className="w-28 text-center font-bold font-mono">เลขที่ใบรับของ</TableHead>
                  <TableHead className="w-20 text-center font-bold font-mono">วันที่รับของ</TableHead>
                  <TableHead className="w-24 text-center font-bold font-mono">เลขที่ PO</TableHead>
                  <TableHead className="w-20 text-center font-bold font-mono">รหัสผู้ขาย</TableHead>
                  <TableHead className="min-w-[180px] font-bold">ชื่อผู้จำหน่าย / เจ้าหนี้</TableHead>
                  <TableHead className="w-16 text-center font-bold font-mono">คลังสินค้า</TableHead>
                  <TableHead className="w-24 text-right font-bold font-mono">ก่อนภาษี</TableHead>
                  <TableHead className="w-24 text-right font-bold font-mono">หลังภาษี</TableHead>
                  <TableHead className="w-20 text-center font-bold">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={11} className="text-center py-16 text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin text-rose-500" />
                        <span>กำลังดึงข้อมูลใบรับสินค้า...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : displayedReceipts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="text-center py-16 text-muted-foreground">
                      ไม่พบข้อมูลใบรับสินค้าตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  displayedReceipts.map((item, idx) => {
                    const isSelected = selectedReceiptNo === item.receipt_no && selectedReceiptItem?.seq_no === item.seq_no
                    const globalIdx = (page - 1) * pageSize + idx + 1
                    return (
                      <TableRow
                        key={`${item.receipt_no}-${item.seq_no}-${idx}`}
                        onClick={() => {
                          setSelectedReceiptNo(item.receipt_no)
                          setSelectedReceiptItem(item)
                        }}
                        onDoubleClick={() => handleOpenDetail(item)}
                        className={cn(
                          "h-8 py-1 cursor-pointer transition-colors border-b border-border/50 text-xs",
                          isSelected
                            ? "bg-blue-500/10 hover:bg-blue-500/15 font-medium border-l-4 border-blue-600"
                            : "hover:bg-muted/40",
                          idx % 2 === 1 && !isSelected && "bg-muted/15"
                        )}
                      >
                        {/* Indicator / Row Index */}
                        <TableCell className="text-center py-1 text-slate-400 font-mono text-[11px]">
                          {isSelected ? (
                            <span className="text-blue-600 font-bold">▶</span>
                          ) : (
                            globalIdx
                          )}
                        </TableCell>

                        {/* ประเภทใบรับ */}
                        <TableCell className="text-center py-1">
                          {item.doc_code === "611" ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                              รับรถยนต์
                            </span>
                          ) : item.doc_code === "614" || item.doc_code === "601" ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                              รับทั่วไป
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-300">
                              {item.doc_code || "-"}
                            </span>
                          )}
                        </TableCell>

                        {/* Receipt Voucher No */}
                        <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1">
                          {item.receipt_no}
                        </TableCell>

                        {/* Receipt Date */}
                        <TableCell className="text-center font-mono py-1">
                          {item.receipt_date_formatted || "-"}
                        </TableCell>

                        {/* PO No (เลขที่ PO ไว้หลังวันที่รับของ) */}
                        <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300 py-1 font-semibold">
                          {item.po_no ? item.po_no : "-"}
                        </TableCell>

                        {/* Vendor Code */}
                        <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400 py-1">
                          {item.vendor_code}
                        </TableCell>

                        {/* Vendor Name */}
                        <TableCell className="py-1 text-slate-900 dark:text-slate-100 truncate max-w-[220px]" title={item.vendor_name}>
                          {item.vendor_name}
                        </TableCell>

                        {/* Warehouse */}
                        <TableCell className="text-center font-mono py-1">
                          <span className="px-1.5 py-0.5 rounded bg-muted text-[11px]">
                            {item.warehouse_code || "GD1"}
                          </span>
                        </TableCell>

                        {/* ก่อนภาษี */}
                        <TableCell className="text-right font-mono font-medium text-slate-800 dark:text-slate-200 py-1">
                          {formatCurrency(
                            item.amount_before_vat !== undefined
                              ? item.amount_before_vat
                              : item.received_amount
                          )}
                        </TableCell>

                        {/* หลังภาษี */}
                        <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-white py-1">
                          {formatCurrency(
                            item.amount_after_vat !== undefined
                              ? item.amount_after_vat
                              : Math.round(item.received_amount * 1.07 * 100) / 100
                          )}
                        </TableCell>

                        {/* สถานะ (ไว้หลังสุด ปกติ / ยกเลิก) */}
                        <TableCell className="text-center py-1">
                          {item.status === "A" ? (
                            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-50 text-[10px] px-2 py-0.5">
                              ปกติ
                            </Badge>
                          ) : (
                            <Badge variant="destructive" className="bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-100 text-[10px] px-2 py-0.5">
                              ยกเลิก
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Footer — Pinned Action Bar & Pagination (shrink-0) */}
          <div className="border-t bg-muted/5 shrink-0">
            {/* Pagination Row */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">
                  ทั้งหมด: <strong className="text-foreground font-mono">{receipts.length.toLocaleString()}</strong> รายการ (แสดงหน้าละ {pageSize} แถว)
                  {totalAmountSum > 0 && (
                    <span className="ml-2 text-slate-500 font-mono">
                      · ยอดเงินรับรวมทั้งสิ้น <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(totalAmountSum)}</strong> บาท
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
                <Button
                  size="sm"
                  onClick={handleOpenCreate}
                  className="h-7 text-[11px] px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs shrink-0"
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> เพิ่มรายการ (F1)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={!selectedReceiptNo}
                  onClick={() => handleOpenDetail()}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <Eye className="mr-1 h-3 w-3 text-slate-500" /> แก้ไข/ดูรายละเอียด (F5)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={!selectedReceiptNo}
                  onClick={() => setIsPrintModalOpen(true)}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <Printer className="mr-1 h-3 w-3 text-indigo-500" /> พิมพ์เอกสาร (PDF)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportCSV}
                  className="h-7 text-[11px] px-2.5 text-emerald-700 dark:text-emerald-400 border-emerald-200 hover:bg-emerald-50 shrink-0"
                >
                  <Download className="mr-1 h-3 w-3" /> ส่งออก Excel (.csv)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchReceipts}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <RefreshCw className={`mr-1 h-3 w-3 ${loading ? "animate-spin" : ""}`} /> รีเฟรช (F5)
                </Button>

                <span className="text-[11px] text-muted-foreground ml-2 hidden lg:inline shrink-0">
                  (ดับเบิลคลิกแถวในตารางเพื่อดูรายละเอียด)
                </span>
              </div>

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
      )}


      {/* ─────────────────────────────────────────────────────────────
          SCREEN 2: หน้าบันทึกรับสินค้า อ้างถึงใบสั่งซื้อ (Process Delivery Note)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "detail" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          
          {/* Top Bar with Return Action (shrink-0) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-8 gap-1.5 text-xs text-slate-700 dark:text-slate-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                กลับหน้ารายการ (F12)
              </Button>
              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
              <div>
                <h1 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <PackageCheck className="h-4 w-4 text-rose-600" />
                  {isEditMode ? `แก้ไขใบรับสินค้า #${formReceiptNo}` : "ใบรับสินค้าอ้างใบสั่งซื้อ (APM130)"}
                  {isEditMode && (
                    <Badge
                      variant={formStatus === "I" ? "destructive" : "outline"}
                      className={cn(
                        "ml-2 text-xs font-normal",
                        formStatus !== "I" && "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400"
                      )}
                    >
                      {formStatus === "I" ? "สถานะ: ยกเลิก" : "สถานะ: ปกติ"}
                    </Badge>
                  )}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Badge className="bg-blue-600 text-white text-xs">
                {formDocCode === "611" ? "รับรถยนต์" : "รับทั่วไป"}
              </Badge>
              <Badge variant="outline" className="text-xs font-mono">
                งวดบัญชี {formPeriod}
              </Badge>
            </div>
          </div>

          {/* Main Body (flex-1 min-h-0 flex flex-col p-3 gap-2 overflow-hidden) */}
          <div className="flex-1 min-h-0 flex flex-col gap-2 p-3 overflow-hidden">
            {/* Section 1: ข้อมูลหลักและข้อมูลใบส่งของ/ใบกำกับภาษี (SCRN04 & SCRN07) (shrink-0) */}
            <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs space-y-2.5 text-xs shrink-0">
              <div className="font-bold text-slate-800 dark:text-slate-200 border-b pb-2 flex items-center justify-between">
                <span>1. ข้อมูลหัวเอกสารและใบส่งของ / ใบกำกับภาษี (AS/400 SCRN04 & SCRN07)</span>
                {formStatus !== "I" && (
                  <Button
                    size="sm"
                    onClick={() => {
                      fetchPendingPOs(formVendorCode)
                      setIsPOSelectModalOpen(true)
                    }}
                    className="h-7 bg-blue-600 hover:bg-blue-700 text-white gap-1 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    เลือกใบสั่งซื้อที่ค้างรับ (Select PO)
                  </Button>
                )}
              </div>

            <div className="grid grid-cols-1 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {/* Document Code */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium">รหัสเอกสารรับ</label>
                <select
                  disabled={isEditMode}
                  value={formDocCode}
                  onChange={(e) => {
                    const newDoc = e.target.value
                    setFormDocCode(newDoc)
                    if (!isEditMode) {
                      fetchNextReceiptNumber(newDoc, formCompany, formBranch, formReceiptDate)
                    }
                  }}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs"
                >
                  <option value="611">รับรถยนต์</option>
                  <option value="614">รับทั่วไป</option>
                </select>
              </div>

              {/* Company Code */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium">รหัสบริษัท</label>
                <select
                  disabled={isEditMode}
                  value={formCompany}
                  onChange={(e) => {
                    const newCmp = e.target.value
                    setFormCompany(newCmp)
                    if (!isEditMode) {
                      fetchNextReceiptNumber(formDocCode, newCmp, formBranch, formReceiptDate)
                    }
                  }}
                  className={cn(
                    "w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs",
                    isEditMode && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  )}
                >
                  <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
                  <option value="88">88 — บ.อีซูซุอันดามันเซลส์ จก.</option>
                </select>
              </div>

              {/* Branch Code */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium">รหัสสาขา</label>
                <select
                  disabled={isEditMode}
                  value={formBranch}
                  onChange={(e) => {
                    const newBrn = e.target.value
                    setFormBranch(newBrn)
                    if (!isEditMode) {
                      fetchNextReceiptNumber(formDocCode, formCompany, newBrn, formReceiptDate)
                    }
                  }}
                  className={cn(
                    "w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs",
                    isEditMode && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  )}
                >
                  <option value="00">00 — สำนักงานใหญ่</option>
                  <option value="01">01 — สาขา 1</option>
                  <option value="02">02 — สาขา 2</option>
                </select>
              </div>

              {/* Department */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium">แผนก</label>
                <select
                  disabled={isEditMode}
                  value={formDept}
                  onChange={(e) => setFormDept(e.target.value)}
                  className={cn(
                    "w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs",
                    isEditMode && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  )}
                >
                  <option value="01">01 — แผนกจัดซื้อ/คลัง</option>
                  <option value="11">11 — แผนกรถยนต์ใหม่</option>
                  <option value="19">19 — แผนกบริการและอะไหล่</option>
                </select>
              </div>

              {/* Receipt Voucher No (RVNO) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-600 dark:text-slate-400 font-medium">เลขที่ใบรับของ</label>
                  {!isEditMode && (
                    <span className="text-[10px] text-blue-600 dark:text-blue-400 font-medium">
                      (ระบบรันอัตโนมัติ)
                    </span>
                  )}
                </div>
                <Input
                  disabled={isEditMode}
                  value={formReceiptNo}
                  onChange={(e) => setFormReceiptNo(e.target.value)}
                  className={cn(
                    "h-8 font-mono font-bold text-xs bg-slate-50 dark:bg-slate-800",
                    isEditMode
                      ? "text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      : "text-blue-600 dark:text-blue-400"
                  )}
                />
              </div>

              {/* Receipt Date */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium">วันที่รับของ (DD/MM/YY)</label>
                <AS400DatePicker
                  disabled={formStatus === "I"}
                  value={formReceiptDate}
                  onChange={handleReceiptDateChange}
                  placeholder="DD/MM/YY"
                />
              </div>
            </div>

            {/* Vendor and Invoice Details */}
            <div className={cn(
              "grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800",
              formVatIncluded !== "N" ? "lg:grid-cols-7" : "lg:grid-cols-6"
            )}>
              {/* Vendor Code & Name */}
              <div className="lg:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-600 dark:text-slate-400 font-medium">
                    ผู้จำหน่าย / เจ้าหนี้ <span className="text-rose-500">*</span>
                  </label>
                  {formStatus !== "I" && (
                    <button
                      type="button"
                      onClick={handleOpenVendorModal}
                      className="text-[11px] text-blue-600 dark:text-blue-400 hover:text-blue-800 font-semibold hover:underline flex items-center gap-0.5"
                    >
                      ค้นหาผู้ขาย (F2)
                    </button>
                  )}
                </div>
                <div className="flex gap-2">
                  <Input
                    disabled={formStatus === "I"}
                    value={formVendorCode}
                    onChange={(e) => setFormVendorCode(e.target.value)}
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
                    maxLength={10}
                    className={cn(
                      "w-24 h-8 font-mono text-xs font-bold bg-white dark:bg-slate-800",
                      formStatus === "I" && "text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  />
                  <Input
                    disabled
                    value={loadingVendor ? "กำลังดึงข้อมูล..." : formVendorName}
                    className="flex-1 h-8 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 font-medium [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
              </div>

              {/* Delivery Note / Invoice No */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium">
                  เลขที่ใบส่งของ / ใบกำกับ <span className="text-rose-500">*</span>
                </label>
                <Input
                  disabled={formStatus === "I"}
                  value={formDeliveryNoteNo}
                  onChange={(e) => setFormDeliveryNoteNo(e.target.value)}
                  className="h-8 font-mono text-xs"
                />
              </div>

              {/* Delivery Date */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium">วันที่ใบส่งของ</label>
                <AS400DatePicker
                  disabled={formStatus === "I"}
                  value={formDeliveryDate}
                  onChange={setFormDeliveryDate}
                  placeholder="DD/MM/YY"
                />
              </div>

              {/* VAT Calculation */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium">การคิดภาษี (VAT)</label>
                <select
                  disabled={formStatus === "I"}
                  value={formVatIncluded}
                  onChange={(e) => setFormVatIncluded(e.target.value)}
                  className={cn(
                    "w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs",
                    formStatus === "I" && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  )}
                >
                  <option value="I">รวมภาษีมูลค่าเพิ่ม (Include)</option>
                  <option value="E">แยกภาษีมูลค่าเพิ่ม (Exclude)</option>
                  <option value="N">ไม่มีภาษี (No VAT)</option>
                </select>
              </div>

              {/* VAT Type (AS/400 VTP# / BIKOM4 VTPOM4: 1-VAT, 2-Undue, 3-Ban VAT) */}
              {(formVatIncluded === "I" || formVatIncluded === "E") && (
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium">ประเภทภาษี</label>
                  <select
                    disabled={formStatus === "I"}
                    value={formVatType}
                    onChange={(e) => setFormVatType(e.target.value)}
                    className={cn(
                      "w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs",
                      formStatus === "I" && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  >
                    <option value="1">1 — ภาษีปกติ</option>
                    <option value="2">2 — ภาษีไม่ถึงกำหนด</option>
                    <option value="3">3 — ภาษีต้องห้าม</option>
                  </select>
                </div>
              )}

              {/* Warehouse */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium">คลังรับสินค้า</label>
                <select
                  disabled={formStatus === "I"}
                  value={formWarehouse}
                  onChange={(e) => setFormWarehouse(e.target.value)}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs"
                >
                  <option value="GD1">GD1 — คลังสินค้าทั่วไป GD1</option>
                  <option value="W00">W00 — คลังกลางสำนักงานใหญ่ W00</option>
                  <option value="W01">W01 — คลังอะไหล่ศูนย์บริการ W01</option>
                  <option value="W02">W02 — คลังสีและตัวถัง W02</option>
                </select>
              </div>
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              CARD 2: 2-TAB WORKFLOW (1. รายการสินค้าที่ตัดรับเข้าคลัง / 2. การลงบัญชีแยกประเภท G/L)
          ───────────────────────────────────────────────────────────── */}
          <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            {/* Tab Navigation Bar matching APM260C */}
            <div className="px-3 pt-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1">
                {/* Tab 1: รายการสินค้าที่ตัดรับเข้าคลัง */}
                <button
                  type="button"
                  onClick={() => setFormTab("items")}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                    formTab === "items"
                      ? "border-blue-600 text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-900 rounded-t-md shadow-xs -mb-[1px]"
                      : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  <PackageCheck className="w-4 h-4" />
                  <span>รายการสินค้าที่ตัดรับเข้าคลัง</span>
                  {receiveLines.length > 0 && (
                    <span className="ml-1 px-2 py-0.5 text-[11px] rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 font-mono font-semibold">
                      {receiveLines.length}
                    </span>
                  )}
                </button>

                {/* Tab 2: การลงบัญชีแยกประเภท (G/L) */}
                <button
                  type="button"
                  onClick={() => setFormTab("gl")}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                    formTab === "gl"
                      ? "border-emerald-600 text-emerald-600 dark:text-emerald-400 bg-white dark:bg-slate-900 rounded-t-md shadow-xs -mb-[1px]"
                      : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  <Layers className="w-4 h-4" />
                  <span>การลงบัญชีแยกประเภท (G/L)</span>
                  {glLines.length > 0 && (
                    <span className="ml-1 px-2 py-0.5 text-[11px] rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 font-mono font-semibold">
                      {glLines.length}
                    </span>
                  )}
                </button>
              </div>

              {/* Right: Quick Totals & Add PO button */}
              <div className="flex items-center gap-2 pb-1.5">
                <div className="flex items-center gap-2 px-3 py-1 bg-fuchsia-50 dark:bg-fuchsia-950/40 border border-fuchsia-200 dark:border-fuchsia-800 rounded-md">
                  <span className="text-[11px] font-semibold text-fuchsia-800 dark:text-fuchsia-300">
                    ยอดรวมตัดรับสุทธิ:
                  </span>
                  <span className="font-mono font-bold text-xs text-fuchsia-700 dark:text-fuchsia-300">
                    {formatCurrency(calculatedNetAmount)} บาท
                  </span>
                </div>

                {formTab === "items" && formStatus !== "I" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      fetchPendingPOs(formVendorCode)
                      setIsPOSelectModalOpen(true)
                    }}
                    className="h-7 text-xs text-blue-600 border-blue-200 hover:bg-blue-50 shadow-xs"
                  >
                    + เพิ่มรายการจาก PO
                  </Button>
                )}
              </div>
            </div>

            {/* TAB 1: รายการสินค้าที่ตัดรับเข้าคลัง */}
            {formTab === "items" && (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className="flex-1 min-h-0 overflow-auto p-1">
                  <Table className="text-xs">
                    <TableHeader className="bg-slate-100 dark:bg-slate-800">
                      <TableRow>
                        <TableHead className="w-8 text-center font-bold">#</TableHead>
                        <TableHead className="w-20 font-bold">เลขที่ PO</TableHead>
                        <TableHead className="w-24 font-bold">รหัสสินค้า</TableHead>
                        <TableHead className="min-w-[150px] font-bold">ชื่อสินค้า / รายละเอียด</TableHead>
                        <TableHead className="w-28 font-bold">เลขตัวถัง / แชสซี</TableHead>
                        <TableHead className="w-24 font-bold">เลขเครื่องยนต์</TableHead>
                        <TableHead className="w-14 text-right font-bold">สั่ง (#1)</TableHead>
                        <TableHead className="w-14 text-right font-bold text-slate-500">สั่ง (#2)</TableHead>
                        <TableHead className="w-14 text-right font-bold text-amber-600">คงค้าง (#1)</TableHead>
                        <TableHead className="w-14 text-right font-bold text-amber-600">คงค้าง (#2)</TableHead>
                        <TableHead className="w-20 text-right font-bold text-emerald-700 dark:text-emerald-400">
                          รับ (#1) <span className="text-rose-500">*</span>
                        </TableHead>
                        <TableHead className="w-20 text-right font-bold text-emerald-700 dark:text-emerald-400">
                          รับ (#2)
                        </TableHead>
                        <TableHead className="w-24 text-right font-bold">ราคาต่อหน่วย</TableHead>
                        <TableHead className="w-28 text-right font-bold">ยอดเงินรับ (บาท)</TableHead>
                        {formStatus !== "I" && <TableHead className="w-10 text-center font-bold">ลบ</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {receiveLines.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={15} className="text-center py-12 text-slate-400">
                            ยังไม่มีรายการสินค้าตัดรับ กรุณากดปุ่ม <strong>&quot;+ เพิ่มรายการจาก PO&quot;</strong> ด้านบน
                          </TableCell>
                        </TableRow>
                      ) : (
                        receiveLines.map((line, idx) => (
                          <TableRow key={`line-${line.po_no}-${line.po_seq_no}-${idx}`}>
                            <TableCell className="text-center font-mono text-slate-400 py-2">
                              {idx + 1}
                            </TableCell>
                            <TableCell className="font-mono font-bold text-blue-600 py-2">
                              #{line.po_no} ({line.po_seq_no})
                            </TableCell>
                            <TableCell className="font-mono font-bold py-2">
                              {line.item_code}
                            </TableCell>
                            <TableCell className="py-2 text-slate-800 dark:text-slate-200">
                              {line.item_name || line.item_code}
                            </TableCell>
                            <TableCell className="font-mono text-[11px] py-2">
                              {line.chassis_no || "-"}
                            </TableCell>
                            <TableCell className="font-mono text-[11px] py-2">
                              {line.engine_no || "-"}
                            </TableCell>
                            <TableCell className="text-right font-mono py-2">
                              {line.order_qty1 !== undefined ? line.order_qty1 : line.order_qty}
                            </TableCell>
                            <TableCell className="text-right font-mono text-slate-500 py-2">
                              {line.order_qty2 ?? 0}
                            </TableCell>
                            <TableCell className="text-right font-mono font-bold text-amber-600 py-2">
                              {line.balance_qty1 !== undefined ? line.balance_qty1 : line.balance_qty}
                            </TableCell>
                            <TableCell className="text-right font-mono font-bold text-amber-600 py-2">
                              {line.balance_qty2 ?? 0}
                            </TableCell>

                            {/* Editable Received Qty #1 */}
                            <TableCell className="text-right py-1.5">
                              {formStatus === "I" ? (
                                <span className="font-mono font-bold text-slate-500">{line.received_qty1 ?? line.received_qty}</span>
                              ) : (
                                <Input
                                  type="number"
                                  min="0"
                                  max={(line.balance_qty1 !== undefined ? line.balance_qty1 : line.balance_qty) > 0 ? (line.balance_qty1 !== undefined ? line.balance_qty1 : line.balance_qty) : 999}
                                  value={line.received_qty1 ?? line.received_qty}
                                  onFocus={(e) => e.target.select()}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value) || 0
                                    setReceiveLines(prev => prev.map((l, i) => {
                                      if (i !== idx) return l
                                      const r2 = l.received_qty2 ?? 0
                                      const u1 = l.unit_cost1 ?? l.unit_cost
                                      const u2 = l.unit_cost2 ?? 0
                                      return {
                                        ...l,
                                        received_qty: val,
                                        received_qty1: val,
                                        adjusted_amount: Math.round((val * u1 + r2 * u2) * 100) / 100
                                      }
                                    }))
                                  }}
                                  className="w-16 h-7 text-right font-mono font-bold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 text-xs ml-auto"
                                />
                              )}
                            </TableCell>

                            {/* Editable Received Qty #2 */}
                            <TableCell className="text-right py-1.5">
                              {formStatus === "I" ? (
                                <span className="font-mono font-bold text-slate-500">{line.received_qty2 ?? 0}</span>
                              ) : (
                                <Input
                                  type="number"
                                  min="0"
                                  value={line.received_qty2 ?? 0}
                                  onFocus={(e) => e.target.select()}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value) || 0
                                    setReceiveLines(prev => prev.map((l, i) => {
                                      if (i !== idx) return l
                                      const r1 = l.received_qty1 ?? l.received_qty
                                      const u1 = l.unit_cost1 ?? l.unit_cost
                                      const u2 = l.unit_cost2 ?? 0
                                      return {
                                        ...l,
                                        received_qty2: val,
                                        adjusted_amount: Math.round((r1 * u1 + val * u2) * 100) / 100
                                      }
                                    }))
                                  }}
                                  className="w-16 h-7 text-right font-mono font-bold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 text-xs ml-auto"
                                />
                              )}
                            </TableCell>

                            {/* Unit Cost */}
                            <TableCell className="text-right font-mono py-2">
                              {formatCurrency(line.unit_cost1 ?? line.unit_cost)}
                            </TableCell>

                            {/* Line Amount */}
                            <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-white py-2">
                              {formatCurrency(line.adjusted_amount || ((line.received_qty1 ?? line.received_qty) * (line.unit_cost1 ?? line.unit_cost)))}
                            </TableCell>

                            {/* Remove Action */}
                            {formStatus !== "I" && (
                              <TableCell className="text-center py-2">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setReceiveLines(prev => prev.filter((_, i) => i !== idx))}
                                  className="h-6 w-6 p-0 text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                                  title="ลบรายการนี้"
                                >
                                  ✕
                                </Button>
                              </TableCell>
                            )}
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>

                {/* Total Calculations Box */}
                <div className="shrink-0 p-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-end justify-between gap-4 text-xs">
                  <div className="text-slate-500">
                    {calculatedNetAmount > 0 && (
                      <div>
                        จำนวนเงินตัวอักษร: <strong className="text-slate-800 dark:text-slate-200">{thaiBahtText(calculatedNetAmount)}</strong>
                      </div>
                    )}
                  </div>
                  <div className="w-full md:w-80 space-y-1 font-mono">
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>มูลค่าสินค้าก่อนภาษี:</span>
                      <span>{formatCurrency(calculatedBeforeVat)} บาท</span>
                    </div>
                    {formVatIncluded !== "N" && (
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>ภาษีมูลค่าเพิ่ม ({formVatPct}%):</span>
                        <span>{formatCurrency(calculatedVatAmount)} บาท</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm font-bold text-slate-900 dark:text-white pt-1 border-t border-slate-300 dark:border-slate-700">
                      <span>ยอดเงินรับสุทธิ:</span>
                      <span className="text-blue-600 dark:text-blue-400">{formatCurrency(calculatedNetAmount)} บาท</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: การลงบัญชีแยกประเภท (G/L - GSKGT1) */}
            {formTab === "gl" && (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className="shrink-0 p-2.5 px-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[11px]">
                      ✓ ยอดเดบิต/เครดิตสมดุล (Balanced Dr = Cr)
                    </Badge>
                    <span className="text-xs text-slate-500">
                      บันทึกเข้าผังบัญชีอัตโนมัติ (AS/400 ตาราง <strong>GSKGT1</strong> รหัสเอกสาร <strong>{formDocCode === "611" ? "405 (รถยนต์)" : "404 (ทั่วไป/อะไหล่)"}</strong>)
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs font-mono">
                    <span className="text-slate-500">รหัสเอกสาร G/L:</span>
                    <span className="font-bold text-blue-700 dark:text-blue-400">
                      {formDocCode === "611" ? "405" : "404"}
                    </span>
                    <span className="text-slate-500 ml-2">เลขที่ใบรับ:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {formReceiptNo || "(ระบบรันอัตโนมัติ)"}
                    </span>
                  </div>
                </div>

                {/* GL Distribution Table matching APM260 / APM270 100% Thai Column Headers */}
                <div className="flex-1 min-h-0 overflow-auto">
                  <Table>
                    <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 sticky top-0 z-10">
                      <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                        <TableHead className="w-14 text-center px-1 py-1.5 text-[11px]">ลำดับ (RC)</TableHead>
                        <TableHead className="w-14 text-center px-1 py-1.5 text-[11px]">ข้อ (SQ)</TableHead>
                        <TableHead className="w-24 text-center px-1.5 py-1.5 text-[11px]">รหัสสาขา/แผนก</TableHead>
                        <TableHead className="w-28 text-center px-1.5 py-1.5 text-[11px]">รหัสบัญชี</TableHead>
                        <TableHead className="min-w-[220px] text-left px-2 py-1.5 text-[11px]">ชื่อบัญชี / คำอธิบาย (G/L Narrative)</TableHead>
                        <TableHead className="w-32 text-right px-2 py-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-100">เดบิต (Dr)</TableHead>
                        <TableHead className="w-32 text-right px-2 py-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-100">เครดิต (Cr)</TableHead>
                        <TableHead className="w-16 text-center px-1 py-1.5 text-[11px]">สถานะ</TableHead>
                      </TableRow>
                    </TableHeader>

                    <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                      {glLines.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={8} className="text-center py-12 text-slate-400">
                            ยังไม่มีรายการลงบัญชี (ระบบจะคำนวณและแสดงอัตโนมัติเมื่อเพิ่มรายการสินค้าจากใบสั่งซื้อ)
                          </TableCell>
                        </TableRow>
                      ) : (
                        glLines.map((g, idx) => (
                          <TableRow key={`gl-row-${idx}`} className="divide-x divide-slate-100 dark:divide-slate-800/60 hover:bg-slate-50/70">
                            <TableCell className="text-center font-mono py-1.5 px-1 text-slate-500">{g.rc_no}</TableCell>
                            <TableCell className="text-center font-mono py-1.5 px-1 text-slate-500">{g.sq_no}</TableCell>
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
                              <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[10px] px-1.5 py-0">
                                ปกติ
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>

                {/* GL Summary Footer */}
                <div className="shrink-0 p-2.5 px-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex flex-wrap justify-between items-center gap-2 text-xs">
                  <span className="text-slate-500 text-[11px]">
                    {formDocCode === "611" 
                      ? "* ระบบผูกผังบัญชีรถยนต์อัตโนมัติ: เดบิตสต็อกรถยนต์ (0-7-21-01 / 9-1-11-01) • ภาษีซื้อ 7% (5-4-10-00) • เครดิตเจ้าหนี้การค้า (5-3-01-00)"
                      : "* ระบบผูกผังบัญชีสินค้าทั่วไป/อะไหล่อัตโนมัติ: เดบิตสินค้าคงคลัง (1-1-20-00) • ภาษีซื้อ 7% (0-9-30-00) • เครดิตเจ้าหนี้การค้าทั่วไป (5-3-55-00)"
                    }
                  </span>
                  <div className="flex items-center gap-4 font-mono font-bold text-xs">
                    <span>รวมเดบิต: <strong className="text-blue-700 dark:text-blue-400">{formatCurrency(glLines.reduce((s, g) => s + g.debit, 0))}</strong></span>
                    <span>รวมเครดิต: <strong className="text-blue-700 dark:text-blue-400">{formatCurrency(glLines.reduce((s, g) => s + g.credit, 0))}</strong></span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Detail Action Footer — PINNED AT BOTTOM */}
        <div className="shrink-0 bg-card border-t border-border px-4 py-2 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            {formStatus !== "I" && (
              <Button
                size="sm"
                disabled={submitting || receiveLines.length === 0}
                onClick={handleSaveReceipt}
                className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs gap-1.5 shadow-xs"
              >
                <Check className="h-3.5 w-3.5" />
                {submitting ? "กำลังบันทึก..." : (isEditMode ? "บันทึกการแก้ไข (Enter)" : "บันทึกรับสินค้า (Enter)")}
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsPrintModalOpen(true)}
              className="h-8 text-xs gap-1.5 text-slate-700 dark:text-slate-200"
            >
              <Printer className="h-3.5 w-3.5 text-indigo-500" />
              พิมพ์ใบรับสินค้า (F2)
            </Button>

            {isEditMode && formStatus !== "I" && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsCancelModalOpen(true)}
                className="h-8 text-xs gap-1.5 text-rose-600 border-rose-200 hover:bg-rose-50"
              >
                <XCircle className="h-3.5 w-3.5" />
                ยกเลิกใบรับสินค้า (F21)
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewMode("list")}
              className="h-8 text-xs text-slate-600"
            >
              ย้อนกลับ (F12)
            </Button>
          </div>

          <div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewMode("list")}
              className="h-8 px-3 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-300 font-medium"
            >
              ออก (F3)
            </Button>
          </div>
        </div>
      </div>
      )}


      {/* ─────────────────────────────────────────────────────────────
          MODAL: เลือกใบสั่งซื้อที่ค้างรับ (Select Pending PO Modal)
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
                  placeholder="ค้นหาเลขที่ PO, รหัสผู้ขาย, ชื่อผู้จำหน่าย, เลขเครื่อง, เลขคัสซี, รหัสสินค้า..."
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
                    <TableHead className="w-20 font-bold">เลขที่ PO</TableHead>
                    <TableHead className="w-24 font-bold">วันที่ PO</TableHead>
                    <TableHead className="w-20 font-bold">รหัสผู้ขาย</TableHead>
                    <TableHead className="min-w-[150px] font-bold">ชื่อผู้จำหน่าย</TableHead>
                    <TableHead className="w-28 font-bold">เลขเครื่อง</TableHead>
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
                        #{po.po_no} ({po.seq_no})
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
                      <TableCell className="text-right font-mono py-2">{po.order_qty1 !== undefined ? po.order_qty1 : po.order_qty}</TableCell>
                      <TableCell className="text-right font-mono text-slate-500 py-2">{po.order_qty2 ?? 0}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-amber-600 py-2">{po.balance_qty1 !== undefined ? po.balance_qty1 : po.balance_qty}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-amber-600 py-2">{po.balance_qty2 ?? 0}</TableCell>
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
          MODAL: พิมพ์ใบรับสินค้า (Reprint Delivery Note PDF)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0" showClose={false}>
          <DialogHeader className="p-4 border-b">
            <DialogTitle className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Printer className="h-5 w-5 text-indigo-600" />
              พิมพ์ใบรับสินค้า / DELIVERY NOTE (APM130)
            </DialogTitle>
          </DialogHeader>

          <div className="p-6 overflow-y-auto flex-1 bg-white text-slate-900 font-sans space-y-4 text-xs">
            {/* Print Document Layout */}
            <div className="border border-slate-300 p-6 rounded shadow-sm space-y-4">
              {/* Company Header */}
              <div className="text-center border-b pb-3 space-y-1">
                <h2 className="text-base font-bold">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                <p className="text-slate-600">ใบรับสินค้า อ้างถึงใบสั่งซื้อ (GOODS RECEIPT VOUCHER / DELIVERY NOTE)</p>
                <div className="flex justify-between items-center text-[11px] text-slate-500 pt-2 font-mono">
                  <span>เลขที่เอกสารรับ: <strong>#{selectedReceiptItem?.receipt_no || formReceiptNo}</strong></span>
                  <span>วันที่รับของ: <strong>{selectedReceiptItem?.receipt_date_formatted || formReceiptDate}</strong></span>
                </div>
              </div>

              {/* Vendor & PO Details */}
              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded">
                <div>
                  <span className="text-slate-500">ผู้จำหน่าย:</span>{" "}
                  <strong>{selectedReceiptItem?.vendor_name || formVendorName}</strong> ({selectedReceiptItem?.vendor_code || formVendorCode})
                </div>
                <div>
                  <span className="text-slate-500">อ้างถึงใบสั่งซื้อ (PO No):</span>{" "}
                  <strong className="font-mono">#{selectedReceiptItem?.po_no || receiveLines[0]?.po_no || "-"}</strong>
                </div>
                <div>
                  <span className="text-slate-500">เลขที่ใบส่งของ/ใบกำกับ:</span>{" "}
                  <strong className="font-mono">{selectedReceiptItem?.invoice_no || formDeliveryNoteNo || "-"}</strong>
                </div>
                <div>
                  <span className="text-slate-500">คลังรับสินค้า:</span>{" "}
                  <strong className="font-mono">{selectedReceiptItem?.warehouse_code || formWarehouse}</strong>
                </div>
              </div>

              {/* Line Items Table */}
              <Table className="text-xs border">
                <TableHeader className="bg-slate-100">
                  <TableRow>
                    <TableHead className="w-10 text-center">#</TableHead>
                    <TableHead className="w-28">รหัสสินค้า</TableHead>
                    <TableHead>รายละเอียดสินค้า</TableHead>
                    <TableHead className="w-32">เลขตัวถัง / แชสซี</TableHead>
                    <TableHead className="w-16 text-right">จำนวน</TableHead>
                    <TableHead className="w-24 text-right">ราคา/หน่วย</TableHead>
                    <TableHead className="w-28 text-right">จำนวนเงิน (บาท)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {viewMode === "detail" ? (
                    receiveLines.map((line, idx) => (
                      <TableRow key={`prn-${idx}`}>
                        <TableCell className="text-center font-mono py-1.5">{idx + 1}</TableCell>
                        <TableCell className="font-mono font-bold py-1.5">{line.item_code}</TableCell>
                        <TableCell className="py-1.5">{line.item_name || line.item_code}</TableCell>
                        <TableCell className="font-mono text-[11px] py-1.5">{line.chassis_no || "-"}</TableCell>
                        <TableCell className="text-right font-mono py-1.5">{line.received_qty}</TableCell>
                        <TableCell className="text-right font-mono py-1.5">{formatCurrency(line.unit_cost)}</TableCell>
                        <TableCell className="text-right font-mono font-bold py-1.5">{formatCurrency(line.received_qty * line.unit_cost)}</TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell className="text-center font-mono py-1.5">1</TableCell>
                      <TableCell className="font-mono font-bold py-1.5">{selectedReceiptItem?.item_code}</TableCell>
                      <TableCell className="py-1.5">{selectedReceiptItem?.item_name}</TableCell>
                      <TableCell className="font-mono text-[11px] py-1.5">{selectedReceiptItem?.chassis_no || "-"}</TableCell>
                      <TableCell className="text-right font-mono py-1.5">{selectedReceiptItem?.received_qty}</TableCell>
                      <TableCell className="text-right font-mono py-1.5">{formatCurrency(selectedReceiptItem?.unit_cost || 0)}</TableCell>
                      <TableCell className="text-right font-mono font-bold py-1.5">{formatCurrency(selectedReceiptItem?.received_amount || 0)}</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>

              {/* Total & Signatures */}
              <div className="flex justify-between items-start pt-2">
                <div className="text-xs text-slate-500">
                  ผู้รับของ: {selectedReceiptItem?.created_by || "ADMIN"}
                </div>
                <div className="text-right space-y-1 font-mono text-xs">
                  <div>ยอดรวมทั้งสิ้น: <strong>{formatCurrency(selectedReceiptItem?.amount_after_vat || calculatedNetAmount)} บาท</strong></div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-8 pt-8 text-center text-xs">
                <div className="border-t pt-2">
                  <p>ลงชื่อ ..............................................................</p>
                  <p className="text-slate-500 mt-1">ผู้ตรวจรับสินค้า</p>
                </div>
                <div className="border-t pt-2">
                  <p>ลงชื่อ ..............................................................</p>
                  <p className="text-slate-500 mt-1">ผู้ส่งสินค้า / ผู้จำหน่าย</p>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="p-3 border-t bg-slate-50 dark:bg-slate-800/50 flex justify-between items-center">
            <span className="text-xs text-slate-500">กด Ctrl+P เพื่อพิมพ์ออกเครื่องพิมพ์</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setIsPrintModalOpen(false)}>
                ปิดหน้าต่าง
              </Button>
              <Button size="sm" onClick={() => window.print()} className="bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 text-xs">
                <Printer className="h-3.5 w-3.5" />
                สั่งพิมพ์ (Print)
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
              ยืนยันการยกเลิกใบรับสินค้า #{selectedReceiptNo || formReceiptNo}
            </DialogTitle>
          </DialogHeader>

          <p className="text-xs text-slate-600 dark:text-slate-400">
            คุณแน่ใจหรือไม่ว่าต้องการยกเลิกใบรับสินค้านี้? เมื่อยกเลิกแล้ว:
            <br />• สถานะเอกสารจะเปลี่ยนเป็น <strong>&apos;I&apos; (Inactive)</strong>
            <br />• จำนวนที่ตัดรับจะถูก <strong>คืนยอดคงค้างกลับไปยังใบสั่งซื้อ (PO)</strong> โดยอัตโนมัติ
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
              <span>ค้นหาข้อมูลผู้แทนจำหน่าย / เจ้าหนี้ (BIKVM1)</span>
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-3 text-xs my-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  value={vendorSearch}
                  onChange={(e) => setVendorSearch(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleSearchVendors() }}
                  placeholder="พิมพ์รหัสผู้ขาย หรือ ชื่อผู้จำหน่าย..."
                  className="pl-8 text-xs h-8 bg-white dark:bg-slate-800"
                />
              </div>
              <Button
                size="sm"
                onClick={handleSearchVendors}
                className="h-8 text-xs bg-blue-600 text-white px-3"
              >
                ค้นหา
              </Button>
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

    </div>
  )
}
