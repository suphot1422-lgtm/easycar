"use client"

import React, { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw,
  ChevronLeft, ChevronRight,
  FileSpreadsheet, Building2, Receipt, Clock,
  TrendingUp, UserCheck, ShieldCheck,
  Calendar, Layers, Car, CheckCircle2,
  AlertCircle, LogOut, ArrowRight, ArrowLeft, X, ExternalLink
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter
} from "@/components/ui/dialog"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, formatDocNo, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"
const PAGE_SIZE = 10

// ── Lookup Option Type ──
interface LookupOption {
  code: string
  name: string
  company_code?: string
  branch_code?: string
}

// ── 12 Function Keys Types ──
type FKeyType =
  | "F1"   // Search Name (รายชื่อเจ้าหนี้การค้า)
  | "F2"   // PO.Outstand (ใบสั่งซื้อค้างรับ)
  | "F3"   // PO.Statement (รายการเคลื่อนไหว P.O.)
  | "F4"   // PO./Ser Bal. (ยอดคงเหลือตามคัสซี/สไตล์)
  | "F5"   // A/P Fix Infor (ข้อมูลทั่วไปเจ้าหนี้)
  | "F6"   // A/P Outstand (ยอดหนี้คงค้าง)
  | "F7"   // A/P Statement (รายการเคลื่อนไหวบัญชี)
  | "F8"   // A/P Summary (สรุปยอดบัญชีเจ้าหนี้)
  | "F9"   // Aged/Vendor (วิเคราะห์อายุหนี้ Aging)
  | "F10"  // PO./Ser Amt (ยอดเงินตาม P.O./คัสซี)
  | "F11"  // Chq/Due Dat (เช็คตามวันครบกำหนด)
  | "F12"  // End Of Job (จบการทำงาน / ออก)

// ── Interfaces ──
interface VendorItem {
  status: string
  vendor_code: string
  eng_name: string
  thai_name: string
  address1: string
  address2: string
  address3: string
  region_code: string
  area_code: string
  sub_area_code: string
  amphur_code: string
  zip_code: string
  vendor_type: string
  contact_person: string
  order_type: string
  credit_term?: number
  start_date: number
  start_date_formatted: string
  full_address: string
}

interface POOutstandingItem {
  doc_code?: string
  account_type: string
  company_code?: string
  branch_code?: string
  dept_code?: string
  po_no: number
  seq_no?: number
  po_no_formatted?: string
  po_date_formatted: string
  vendor_code: string
  serial_no: string
  product_code: string
  product_name?: string
  product_display?: string
  po_qty1: number
  po_qty2: number
  balance_qty1: number
  balance_qty2: number
  unit_cost1: number
}

interface POStatementItem {
  row_type?: "ORD" | "REC"
  doc_label?: string
  account_type: string
  doc_code: string
  order_type?: string
  doc_po_no: number
  po_no_formatted?: string
  ref_po_no?: number
  seq_no?: number
  doc_date?: number
  doc_date_formatted: string
  vendor_code?: string
  serial_no: string
  product_code: string
  product_name?: string
  product_display?: string
  invoice_no?: string
  order_qty?: number | null
  received_qty?: number | null
  balance_qty?: number | null
  unit_price?: number
  qty1: number
  qty2: number
  received_qty1: number
  received_qty2: number
  balance_qty1: number | null
  balance_qty2: number | null
}

interface POChassisBalanceItem {
  account_type: string
  doc_code: string
  doc_po_no: number
  doc_date_formatted: string
  vendor_code: string
  product_code: string
  po_qty1: number
  po_qty2: number
  balance_qty1: number
  balance_qty2: number
  frame_no: string
  style_name: string
}

interface VendorProfile {
  status: string
  vendor_code: string
  eng_name: string
  thai_name: string
  address1: string
  address2: string
  address3: string
  region_code: string
  region_name: string
  area_code: string
  area_name: string
  sub_area_code: string
  amphur_code: string
  zip_code: string
  vendor_type: string
  vendor_type_name: string
  contact_person: string
  order_type: string
  order_type_desc: string
  start_date: number
  start_date_formatted: string
}

interface OutstandingItem {
  status: string
  vendor_code: string
  account_type: string
  dept_code?: string
  dept_name?: string
  doc_code: string
  doc_code_abbr?: string
  doc_no: string
  doc_date_formatted: string
  approval_no?: string
  approval_date_formatted?: string
  po_no: number
  payment_type: string | null
  bank_code: string | null
  cheque_no: string | null
  cheque_due_date_formatted: string
  doc_due_date_formatted: string
  receipt_type?: string | null
  receipt_no?: string | null
  receipt_date_formatted?: string
  doc_amount: number
  balance_amount: number
}

interface StatementItem {
  status: string
  vendor_code: string
  account_type: string
  dept_code?: string
  dept_name?: string
  doc_code: string
  doc_no: string
  doc_date_formatted: string
  approval_no?: string
  approval_date_formatted?: string
  po_no: number
  payment_type: string | null
  bank_code: string | null
  cheque_no: string | null
  cheque_due_date_formatted: string
  dr_cr_amount: number
  doc_amount?: number | null
  paid_amount?: number | null
  balance_amount?: number | null
  running_balance: number
  is_debit_note?: boolean
}

interface SummaryData {
  vendor_code: string
  vendor_name: string
  balance_forward: number
  mtd_receipt_voucher: number
  mtd_payment: number
  mtd_debit_note: number
  mtd_credit_note: number
  mtd_adjustment: number
  post_date_cheque_bal: number
  unclear_cheque_bal: number
  cheque_return_bal: number
  advance_debit_note: number
  advance_credit_note: number
  advance_payment_bal: number
  ytd_po: number
  ytd_payment: number
  total_balance: number
}

interface AgingData {
  vendor_code: string
  vendor_name: string
  as_of_date: string
  period: number
  bucket_labels?: string[]
  receipt_voucher: {
    not_yet_due: number[]
    over_due: number[]
    total_not_yet_due: number
    total_over_due: number
  }
  cheque: {
    not_yet_due: number[]
    over_due: number[]
    total_not_yet_due: number
    total_over_due: number
  }
  grand_total: number
}

interface POChassisAmountItem {
  doc_code: string
  doc_po_no: number
  doc_date_formatted: string
  product_name: string
  po_qty1: number
  po_qty2: number
  unit_cost: number
  amount: number
  balance_qty1: number
  balance_qty2: number
  frame_no: string
  style_name: string
}

interface ChequeByDueItem {
  due_date_formatted: string
  process_code: string
  status_code: string
  payment_type: string
  bank_code: string
  cheque_no: string
  doc_code: string
  doc_no: string
  doc_date_formatted: string
  account_type: string
  vendor_code: string
  cheque_amount: number
}

interface ChassisItem {
  chassis_no: string
  customer_name: string
  engine_no: string
  status: string
}

export default function APQ110CPage() {
  const router = useRouter()

  // ── 1. Active F-Key State (ตอนแรกว่างทั้งหมด ยังไม่เลือก F2-F11) ──
  const [activeTab, setActiveTab] = useState<FKeyType | null>(null)

  // ── 2. Filter Bar & Lookups State (Image 4 + Date/Period from Image 3) ──
  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
    { code: "01", name: "บริษัท ระยองอีซูซุเซลส์ จำกัด" },
  ])
  const [branches, setBranches] = useState<LookupOption[]>([
    { code: "00", name: "สำนักงานใหญ่", company_code: "99" },
    { code: "01", name: "สาขา 1", company_code: "99" },
  ])
  const [departments, setDepartments] = useState<LookupOption[]>([
    { code: "00", name: "ส่วนกลาง" },
    { code: "01", name: "รถยนต์" },
  ])
  const [docTypes, setDocTypes] = useState<LookupOption[]>([
    { code: "501", name: "501 เอกสารใบสั่งซื้อ (รถยนต์)" },
    { code: "502", name: "502 เอกสารใบสั่งซื้อ(ทั่วไป)" },
    { code: "503", name: "503 การติดตั้งของแถม" },
    { code: "504", name: "504 แคมเปญ TIS" },
  ])

  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterDept, setFilterDept] = useState("ALL")
  const [filterDocCode, setFilterDocCode] = useState("ALL")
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
  const [filterSearch, setFilterSearch] = useState("")
  const [filterReceiptStatus, setFilterReceiptStatus] = useState<"ALL" | "OUTSTANDING" | "RECEIVED">("OUTSTANDING")

  const formBranches = useMemo(() => {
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

  // ── AS/400 Unified Search Criteria Bar State ──
  const [criteriaVendorCode, setCriteriaVendorCode] = useState("")
  const [criteriaVendorName, setCriteriaVendorName] = useState("")
  const [criteriaAccountType, setCriteriaAccountType] = useState("")
  const [criteriaBranch, setCriteriaBranch] = useState("00")

  // Synchronize criteriaAccountType when company and department are specifically chosen
  useEffect(() => {
    if (filterCompany && filterCompany !== "ALL" && filterDept && filterDept !== "ALL") {
      setCriteriaAccountType(`${filterCompany}${filterDept}`)
    } else {
      setCriteriaAccountType("")
    }
  }, [filterCompany, filterDept])
  const [criteriaYear, setCriteriaYear] = useState("26")
  const [criteriaPoNo, setCriteriaPoNo] = useState("")
  const [criteriaCarFlag, setCriteriaCarFlag] = useState("Y")
  const [criteriaFrame, setCriteriaFrame] = useState("")
  const [criteriaDate, setCriteriaDate] = useState(() => {
    const today = new Date()
    const d = String(today.getDate()).padStart(2, "0")
    const m = String(today.getMonth() + 1).padStart(2, "0")
    const y = String(today.getFullYear()).slice(-2)
    return `${d}/${m}/${y}`
  })
  const [criteriaPeriod, setCriteriaPeriod] = useState("30")
  const [criteriaGeneralSearch, setCriteriaGeneralSearch] = useState("")

  // ── 3. Data Collections per F-Key ──
  // F1: Vendor List
  const [vendors, setVendors] = useState<VendorItem[]>([])
  const [loadingF1, setLoadingF1] = useState(false)
  const [totalVendors, setTotalVendors] = useState(0)
  const [f1Page, setF1Page] = useState(1)

  // F2: PO Outstanding
  const [poOutstandingList, setPoOutstandingList] = useState<POOutstandingItem[]>([])
  const [loadingF2, setLoadingF2] = useState(false)
  const [f2Page, setF2Page] = useState(1)

  // Saved state & page memory when navigating between F2 (P.O. Outstanding) and F3 (P.O. Statement)
  const previousF2StateRef = React.useRef<{
    page: number
    filterSearch: string
    criteriaPoNo: string
    filterDocCode: string
    filterBranch: string
    filterCompany: string
    list: POOutstandingItem[]
  } | null>(null)
  const preservedF2PageRef = React.useRef<number | null>(null)
  const isBackNavigatingRef = React.useRef(false)

  // Saved state & page memory when navigating between F6 (A/P Outstanding) and F7 (A/P Statement)
  const previousF6StateRef = React.useRef<{
    page: number
    filterSearch: string
    criteriaPoNo: string
    filterReceiptStatus: "ALL" | "OUTSTANDING" | "RECEIVED"
    filterDateFrom: string
    filterDateTo: string
    criteriaAccountType: string
    list: OutstandingItem[]
    total: number
  } | null>(null)
  const preservedF6PageRef = React.useRef<number | null>(null)

  // F3: PO Statement
  const [poStatementList, setPoStatementList] = useState<POStatementItem[]>([])
  const [loadingF3, setLoadingF3] = useState(false)
  const [f3Page, setF3Page] = useState(1)

  // F4: PO Chassis Balance
  const [poChassisBalanceList, setPoChassisBalanceList] = useState<POChassisBalanceItem[]>([])
  const [poChassisBalanceStyle, setPoChassisBalanceStyle] = useState("")
  const [loadingF4, setLoadingF4] = useState(false)
  const [f4Page, setF4Page] = useState(1)

  // F5: Fix Info
  const [profileData, setProfileData] = useState<VendorProfile | null>(null)
  const [loadingF5, setLoadingF5] = useState(false)

  // F6: Outstanding Invoices
  const [outstandingList, setOutstandingList] = useState<OutstandingItem[]>([])
  const [outstandingTotal, setOutstandingTotal] = useState(0)
  const [loadingF6, setLoadingF6] = useState(false)
  const [f6Page, setF6Page] = useState(1)

  // F7: Statement Ledger
  const [statementList, setStatementList] = useState<StatementItem[]>([])
  const [loadingF7, setLoadingF7] = useState(false)
  const [f7Page, setF7Page] = useState(1)

  // F8: Summary
  const [summaryData, setSummaryData] = useState<SummaryData | null>(null)
  const [loadingF8, setLoadingF8] = useState(false)

  // F9: Aging
  const [agingData, setAgingData] = useState<AgingData | null>(null)
  const [loadingF9, setLoadingF9] = useState(false)

  // Dynamic Aging Bucket Labels according to AS/400 SCRN04: 1-N, (N+1)-2N, (2N+1)-3N, Over (3N+1)
  const agingPeriod = useMemo(() => {
    const p = parseInt(criteriaPeriod, 10)
    return isNaN(p) || p <= 0 ? 30 : p
  }, [criteriaPeriod])

  const agingBucketLabels = useMemo(() => {
    if (agingData?.bucket_labels && agingData.bucket_labels.length === 4) {
      return agingData.bucket_labels
    }
    const n = agingPeriod
    return [
      `1 - ${n}`,
      `${n + 1} - ${2 * n}`,
      `${2 * n + 1} - ${3 * n}`,
      `Over ${3 * n + 1}`,
    ]
  }, [agingData, agingPeriod])

  // F10: PO Chassis Amount
  const [poChassisAmountList, setPoChassisAmountList] = useState<POChassisAmountItem[]>([])
  const [poChassisAmountStyle, setPoChassisAmountStyle] = useState("")
  const [poChassisTotalAmount, setPoChassisTotalAmount] = useState(0)
  const [loadingF10, setLoadingF10] = useState(false)
  const [f10Page, setF10Page] = useState(1)

  // F11: Cheques by Due Date
  const [chequesList, setChequesList] = useState<ChequeByDueItem[]>([])
  const [chequesTotalAmount, setChequesTotalAmount] = useState(0)
  const [loadingF11, setLoadingF11] = useState(false)
  const [f11Page, setF11Page] = useState(1)

  // ── 4. Vendor Lookup Modal State (matching APM110 / BIKVM1) ──
  const [isLookupOpen, setIsLookupOpen] = useState(false)
  const [lookupQuery, setLookupQuery] = useState("")
  const [lookupList, setLookupList] = useState<VendorItem[]>([])
  const [loadingLookup, setLoadingLookup] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(0)

  // ── Chassis Lookup Modal State (BIKSTY) ──
  const [isChassisLookupOpen, setIsChassisLookupOpen] = useState(false)
  const [chassisLookupQuery, setChassisLookupQuery] = useState("")
  const [chassisLookupList, setChassisLookupList] = useState<ChassisItem[]>([])
  const [loadingChassisLookup, setLoadingChassisLookup] = useState(false)

  // ── 5. Fetch Handlers per F-Key ──

  // Fetch F1: Vendors List
  const fetchF1Vendors = useCallback(async () => {
    setLoadingF1(true)
    try {
      const params = new URLSearchParams()
      if (criteriaGeneralSearch.trim()) params.append("search", criteriaGeneralSearch.trim())
      if (criteriaFrame && criteriaFrame.trim()) params.append("frame", criteriaFrame.trim())
      params.append("limit", "500")

      const res = await fetch(`${API_BASE}/api/v1/ap/vendors?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setVendors(data.items || [])
        setTotalVendors(data.total || 0)
      }
    } catch (err) {
      console.error("Failed to fetch vendors", err)
    } finally {
      setLoadingF1(false)
    }
  }, [criteriaGeneralSearch, criteriaFrame])

  // Fetch F2: PO Outstanding & All Status
  const fetchF2POOutstanding = useCallback(async (
    targetPage?: number,
    overridePoNo?: string
  ) => {
    setLoadingF2(true)
    try {
      const params = new URLSearchParams()
      if (criteriaVendorCode.trim()) params.append("vendor", criteriaVendorCode.trim())
      const poToUse = overridePoNo !== undefined ? overridePoNo : criteriaPoNo
      if (poToUse.trim()) params.append("po_no", poToUse.trim())
      if (filterCompany.trim() && filterCompany.trim() !== "ALL") params.append("company", filterCompany.trim())
      if (filterBranch.trim() && filterBranch.trim() !== "ALL") params.append("branch", filterBranch.trim())
      if (filterDept.trim() && filterDept.trim() !== "ALL") params.append("dept", filterDept.trim())
      if (filterDocCode.trim() && filterDocCode.trim() !== "ALL") params.append("doc_code", filterDocCode.trim())
      if (criteriaFrame.trim()) params.append("frame", criteriaFrame.trim())
      if (filterReceiptStatus) params.append("receipt_status", filterReceiptStatus)
      if (filterDateFrom.trim()) params.append("date_from", filterDateFrom.trim())
      if (filterDateTo.trim()) params.append("date_to", filterDateTo.trim())

      const res = await fetch(`${API_BASE}/api/v1/ap/po/outstanding?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        const items = data.items || []
        setPoOutstandingList(items)
        const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
        if (typeof targetPage === "number") {
          setF2Page(Math.min(targetPage, totalPages))
        } else if (preservedF2PageRef.current !== null) {
          const target = preservedF2PageRef.current
          preservedF2PageRef.current = null
          setF2Page(Math.min(target, totalPages))
        } else {
          setF2Page(1)
        }
      }
    } catch (err) {
      console.error("Failed to fetch PO outstanding", err)
    } finally {
      setLoadingF2(false)
    }
  }, [criteriaVendorCode, criteriaPoNo, filterCompany, filterBranch, filterDept, filterDocCode, criteriaFrame, filterReceiptStatus, filterDateFrom, filterDateTo])

  // Fetch F3: PO Statement
  const fetchF3POStatement = useCallback(async (
    overridePoNo?: string,
    overrideDocCode?: string,
    overrideBranch?: string,
    overrideCompany?: string
  ) => {
    setLoadingF3(true)
    try {
      const params = new URLSearchParams()
      const effectivePoNo = overridePoNo !== undefined ? overridePoNo : (criteriaPoNo.trim() || filterSearch.trim())
      if (criteriaVendorCode.trim()) params.append("vendor", criteriaVendorCode.trim())
      if (effectivePoNo.trim()) params.append("po_no", effectivePoNo.trim())

      const effectiveCompany = overrideCompany || (filterCompany.trim() !== "ALL" ? filterCompany.trim() : "")
      if (effectiveCompany) params.append("company", effectiveCompany)

      const effectiveBranch = overrideBranch || criteriaBranch.trim() || (filterBranch !== "ALL" ? filterBranch.trim() : "")
      if (effectiveBranch) params.append("branch", effectiveBranch)

      const effectiveDocCode = overrideDocCode || (filterDocCode.trim() !== "ALL" ? filterDocCode.trim() : "")
      if (effectiveDocCode) params.append("doc_code", effectiveDocCode)

      // When querying a specific PO, only filter by company/branch/doc_code to prevent clashing with department/date
      if (!effectivePoNo.trim()) {
        if (criteriaYear.trim()) params.append("year", criteriaYear.trim())
        if (filterDept.trim() && filterDept !== "ALL") params.append("dept", filterDept.trim())
        if (criteriaAccountType.trim() && criteriaAccountType !== "ALL") params.append("account_type", criteriaAccountType.trim())
        if (criteriaFrame.trim()) params.append("frame", criteriaFrame.trim())
        if (filterDateFrom.trim()) params.append("date_from", filterDateFrom.trim())
        if (filterDateTo.trim()) params.append("date_to", filterDateTo.trim())
      }

      const res = await fetch(`${API_BASE}/api/v1/ap/po/statement?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setPoStatementList(data.items || [])
        setF3Page(1)
      }
    } catch (err) {
      console.error("Failed to fetch PO statement", err)
    } finally {
      setLoadingF3(false)
    }
  }, [criteriaVendorCode, criteriaPoNo, filterSearch, criteriaYear, criteriaAccountType, criteriaBranch, criteriaFrame, filterCompany, filterBranch, filterDept, filterDocCode, filterDateFrom, filterDateTo])

  // Handler when selecting/double-clicking a PO row in F2 to jump directly to F3 (Image 1 -> Image 2)
  const handleSelectPOToF3 = useCallback((row: POOutstandingItem | number | string) => {
    let poStr = ""
    let docCode = ""
    let brnCode = ""
    let cmpCode = ""
    if (typeof row === "object" && row !== null) {
      poStr = String(row.po_no || "").trim()
      docCode = String(row.doc_code || "").trim()
      brnCode = String(row.branch_code || "").trim()
      cmpCode = String(row.company_code || "").trim()
    } else {
      poStr = String(row).trim()
    }

    // Save exact F2 state (page, search, filters, and list) so returning to F2 restores page perfectly
    previousF2StateRef.current = {
      page: f2Page,
      filterSearch,
      criteriaPoNo,
      filterDocCode,
      filterBranch,
      filterCompany,
      list: poOutstandingList,
    }
    preservedF2PageRef.current = f2Page

    setCriteriaPoNo(poStr)
    setFilterSearch(poStr)
    if (docCode) setFilterDocCode(docCode)
    if (brnCode) setFilterBranch(brnCode)
    if (cmpCode) setFilterCompany(cmpCode)
    setActiveTab("F3")
    fetchF3POStatement(poStr, docCode, brnCode, cmpCode)
  }, [f2Page, filterSearch, criteriaPoNo, filterDocCode, filterBranch, filterCompany, poOutstandingList, fetchF3POStatement])

  // Centralized handler to return from F3 back to F2 (Image 2 -> Image 1)
  const handleBackToF2 = useCallback(() => {
    const saved = previousF2StateRef.current
    if (saved) {
      isBackNavigatingRef.current = true
      preservedF2PageRef.current = saved.page
      setFilterSearch(saved.filterSearch)
      setCriteriaPoNo(saved.criteriaPoNo)
      setFilterDocCode(saved.filterDocCode)
      setFilterBranch(saved.filterBranch)
      setFilterCompany(saved.filterCompany)
      if (saved.list && saved.list.length > 0) {
        setPoOutstandingList(saved.list)
      }
      setF2Page(saved.page)
      previousF2StateRef.current = null
      setActiveTab("F2")
      fetchF2POOutstanding(saved.page, saved.criteriaPoNo)
    } else {
      setCriteriaPoNo("")
      setFilterSearch("")
      setActiveTab("F2")
      fetchF2POOutstanding(1, "")
    }
  }, [fetchF2POOutstanding])

  // Fetch F4: PO Chassis Balance
  const fetchF4POChassisBalance = useCallback(async () => {
    setLoadingF4(true)
    try {
      const params = new URLSearchParams()
      if (criteriaFrame.trim()) params.append("frame", criteriaFrame.trim())
      if (criteriaVendorCode.trim()) params.append("vendor", criteriaVendorCode.trim())
      if (criteriaPoNo.trim()) params.append("po_no", criteriaPoNo.trim())
      if (criteriaAccountType.trim()) params.append("account_type", criteriaAccountType.trim())
      if (criteriaBranch.trim()) params.append("branch", criteriaBranch.trim())

      const res = await fetch(`${API_BASE}/api/v1/ap/po/chassis-balance?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setPoChassisBalanceList(data.items || [])
        setPoChassisBalanceStyle(data.style_name || "")
        setF4Page(1)
      }
    } catch (err) {
      console.error("Failed to fetch PO chassis balance", err)
    } finally {
      setLoadingF4(false)
    }
  }, [criteriaFrame, criteriaVendorCode, criteriaPoNo, criteriaAccountType, criteriaBranch])

  // Fetch F5: Fix Info
  const fetchF5FixInfo = useCallback(async () => {
    if (!criteriaVendorCode.trim()) return
    setLoadingF5(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/ap/vendors/${criteriaVendorCode.trim()}/fix-info`)
      if (res.ok) {
        const data = await res.json()
        setProfileData(data)
        if (data.thai_name) setCriteriaVendorName(data.thai_name)
      } else {
        setProfileData(null)
      }
    } catch (err) {
      console.error("Failed to fetch fix-info", err)
    } finally {
      setLoadingF5(false)
    }
  }, [criteriaVendorCode])

  // Fetch F6: Outstanding Invoices (Real-time Balance from BIKYM1 - BIKYM2)
  const fetchF6Outstanding = useCallback(async (overrideDocNo?: string, targetPage?: number) => {
    if (!criteriaVendorCode.trim()) return
    setLoadingF6(true)
    try {
      const params = new URLSearchParams()
      const docToFilter = typeof overrideDocNo === "string" ? overrideDocNo.trim() : (filterSearch.trim() || criteriaPoNo.trim())
      if (docToFilter) params.append("doc_no", docToFilter)
      if (filterCompany.trim() && filterCompany.trim() !== "ALL") params.append("company", filterCompany.trim())
      if (filterBranch.trim() && filterBranch.trim() !== "ALL") params.append("branch", filterBranch.trim())
      if (filterDept.trim() && filterDept.trim() !== "ALL") params.append("dept", filterDept.trim())
      if (criteriaAccountType.trim()) params.append("account_type", criteriaAccountType.trim())
      if (filterReceiptStatus) params.append("status", filterReceiptStatus)
      if (filterDateFrom.trim()) params.append("date_from", filterDateFrom.trim())
      if (filterDateTo.trim()) params.append("date_to", filterDateTo.trim())
      const res = await fetch(`${API_BASE}/api/v1/ap/vendors/${criteriaVendorCode.trim()}/outstanding?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        const items = data.items || []
        setOutstandingList(items)
        setOutstandingTotal(data.total_balance_amount || 0)
        const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
        if (typeof targetPage === "number") {
          setF6Page(Math.min(targetPage, totalPages))
        } else if (preservedF6PageRef.current !== null) {
          const target = preservedF6PageRef.current
          preservedF6PageRef.current = null
          setF6Page(Math.min(target, totalPages))
        } else {
          setF6Page(1)
        }
      }
    } catch (err) {
      console.error("Failed to fetch outstanding", err)
    } finally {
      setLoadingF6(false)
    }
  }, [criteriaVendorCode, filterCompany, filterBranch, filterDept, criteriaAccountType, filterReceiptStatus, filterDateFrom, filterDateTo, filterSearch, criteriaPoNo])

  // Fetch F7: Statement Ledger
  const fetchF7Statement = useCallback(async (overrideDocNo?: string) => {
    if (!criteriaVendorCode.trim()) return
    setLoadingF7(true)
    setF7Page(1)
    try {
      const params = new URLSearchParams()
      const docToFilter = typeof overrideDocNo === "string" ? overrideDocNo.trim() : (filterSearch.trim() || criteriaPoNo.trim())
      if (docToFilter) params.append("doc_no", docToFilter)
      if (filterCompany.trim() && filterCompany.trim() !== "ALL") params.append("company", filterCompany.trim())
      if (filterBranch.trim() && filterBranch.trim() !== "ALL") params.append("branch", filterBranch.trim())
      if (filterDept.trim() && filterDept.trim() !== "ALL") params.append("dept", filterDept.trim())
      if (criteriaAccountType.trim()) params.append("account_type", criteriaAccountType.trim())
      if (filterDateFrom.trim()) params.append("date_from", filterDateFrom.trim())
      if (filterDateTo.trim()) params.append("date_to", filterDateTo.trim())
      const query = params.toString() ? `?${params.toString()}` : ""
      const res = await fetch(`${API_BASE}/api/v1/ap/vendors/${criteriaVendorCode.trim()}/statement${query}`)
      if (res.ok) {
        const data = await res.json()
        setStatementList(data.items || [])
        setF7Page(1)
      }
    } catch (err) {
      console.error("Failed to fetch statement", err)
    } finally {
      setLoadingF7(false)
    }
  }, [criteriaVendorCode, filterCompany, filterBranch, filterDept, criteriaAccountType, filterDateFrom, filterDateTo, filterSearch, criteriaPoNo])

  // Drilldown from F6 (Invoice click) to F7 (Statement)
  const handleDrilldownToStatement = (docNo: string) => {
    const cleanDoc = docNo.trim()
    previousF6StateRef.current = {
      page: f6Page,
      filterSearch,
      criteriaPoNo,
      filterReceiptStatus,
      filterDateFrom,
      filterDateTo,
      criteriaAccountType,
      list: outstandingList,
      total: outstandingTotal,
    }
    preservedF6PageRef.current = f6Page
    setFilterSearch(cleanDoc)
    setCriteriaPoNo(cleanDoc)
    setActiveTab("F7")
    fetchF7Statement(cleanDoc)
  }

  // Centralized handler to return from F7 back to F6 (Image 2 -> Image 1)
  const handleBackToF6 = useCallback(() => {
    const saved = previousF6StateRef.current
    if (saved) {
      isBackNavigatingRef.current = true
      preservedF6PageRef.current = saved.page
      setFilterSearch(saved.filterSearch)
      setCriteriaPoNo(saved.criteriaPoNo)
      setFilterReceiptStatus(saved.filterReceiptStatus)
      setFilterDateFrom(saved.filterDateFrom)
      setFilterDateTo(saved.filterDateTo)
      setCriteriaAccountType(saved.criteriaAccountType)
      if (saved.list && saved.list.length > 0) {
        setOutstandingList(saved.list)
        setOutstandingTotal(saved.total)
      }
      setF6Page(saved.page)
      previousF6StateRef.current = null
      setActiveTab("F6")
      fetchF6Outstanding(saved.filterSearch || saved.criteriaPoNo || "", saved.page)
    } else {
      setCriteriaPoNo("")
      setFilterSearch("")
      setActiveTab("F6")
      fetchF6Outstanding("")
    }
  }, [fetchF6Outstanding])

  // Fetch F8: Summary
  const fetchF8Summary = useCallback(async () => {
    if (!criteriaVendorCode.trim()) return
    setLoadingF8(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/ap/vendors/${criteriaVendorCode.trim()}/summary`)
      if (res.ok) {
        const data = await res.json()
        setSummaryData(data)
        if (data.vendor_name) setCriteriaVendorName(data.vendor_name)
      }
    } catch (err) {
      console.error("Failed to fetch summary", err)
    } finally {
      setLoadingF8(false)
    }
  }, [criteriaVendorCode])

  // Fetch F9: Aging
  const fetchF9Aging = useCallback(async () => {
    if (!criteriaVendorCode.trim()) return
    setLoadingF9(true)
    try {
      const params = new URLSearchParams()
      if (criteriaDate.trim()) params.append("as_of_date", criteriaDate.trim())
      if (criteriaPeriod.trim()) params.append("period", criteriaPeriod.trim())
      if (criteriaAccountType.trim()) params.append("account_type", criteriaAccountType.trim())
      if (criteriaBranch.trim()) params.append("branch", criteriaBranch.trim())

      const res = await fetch(`${API_BASE}/api/v1/ap/vendors/${criteriaVendorCode.trim()}/aging?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setAgingData(data)
        if (data.vendor_name) setCriteriaVendorName(data.vendor_name)
      }
    } catch (err) {
      console.error("Failed to fetch aging", err)
    } finally {
      setLoadingF9(false)
    }
  }, [criteriaVendorCode, criteriaDate, criteriaPeriod, criteriaAccountType, criteriaBranch])

  // Fetch F10: PO Chassis Amount
  const fetchF10POChassisAmount = useCallback(async () => {
    setLoadingF10(true)
    try {
      const params = new URLSearchParams()
      if (criteriaFrame.trim()) params.append("frame", criteriaFrame.trim())
      if (criteriaVendorCode.trim()) params.append("vendor", criteriaVendorCode.trim())
      if (criteriaPoNo.trim()) params.append("po_no", criteriaPoNo.trim())
      if (criteriaAccountType.trim()) params.append("account_type", criteriaAccountType.trim())
      if (criteriaBranch.trim()) params.append("branch", criteriaBranch.trim())

      const res = await fetch(`${API_BASE}/api/v1/ap/po/chassis-amount?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setPoChassisAmountList(data.items || [])
        setPoChassisAmountStyle(data.style_name || "")
        setPoChassisTotalAmount(data.total_amount || 0)
      }
    } catch (err) {
      console.error("Failed to fetch PO chassis amount", err)
    } finally {
      setLoadingF10(false)
    }
  }, [criteriaFrame, criteriaVendorCode, criteriaPoNo, criteriaAccountType, criteriaBranch])

  // Fetch F11: Cheques by Due Date
  const fetchF11Cheques = useCallback(async () => {
    setLoadingF11(true)
    try {
      const params = new URLSearchParams()
      if (criteriaVendorCode.trim()) params.append("vendor", criteriaVendorCode.trim())
      if (filterDateFrom.trim()) params.append("from_date", filterDateFrom.trim())
      if (filterDateTo.trim()) params.append("to_date", filterDateTo.trim())
      if (criteriaAccountType.trim()) params.append("account_type", criteriaAccountType.trim())
      if (filterCompany && filterCompany !== "ALL") params.append("company", filterCompany)
      if (filterBranch && filterBranch !== "ALL") params.append("branch", filterBranch)
      params.append("limit", "200")

      const res = await fetch(`${API_BASE}/api/v1/ap/cheques-by-due?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setChequesList(data.items || [])
        setChequesTotalAmount(data.total_amount || 0)
      }
    } catch (err) {
      console.error("Failed to fetch cheques", err)
    } finally {
      setLoadingF11(false)
    }
  }, [criteriaVendorCode, filterDateFrom, filterDateTo, criteriaAccountType, filterCompany, filterBranch])

  // ── Load Lookups on Mount ──
  const fetchLookups = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/lookups`)
      if (res.ok) {
        const data = await res.json()
        if (data.companies && data.companies.length > 0) setCompanies(data.companies)
        if (data.branches && data.branches.length > 0) setBranches(data.branches)
        if (data.departments && data.departments.length > 0) setDepartments(data.departments)
        if (data.doc_types && data.doc_types.length > 0) setDocTypes(data.doc_types)
      }
    } catch (e) {
      console.error("Failed to load lookups", e)
    }
  }, [])

  useEffect(() => {
    fetchLookups()
  }, [fetchLookups])

  // ── Unified Search Trigger ──
  const handleExecuteSearch = useCallback((targetPo?: string | React.MouseEvent | unknown) => {
    const searchPo = typeof targetPo === "string" ? targetPo.trim() : (filterSearch.trim() || criteriaPoNo.trim())
    if (searchPo) {
      setCriteriaPoNo(searchPo)
    }
    if (filterBranch && filterBranch !== "ALL") {
      setCriteriaBranch(filterBranch)
    }

    switch (activeTab) {
      case "F1":
        fetchF1Vendors()
        break
      case "F2":
        fetchF2POOutstanding()
        break
      case "F3":
        fetchF3POStatement(searchPo || undefined)
        break
      case "F4":
        fetchF4POChassisBalance()
        break
      case "F5":
        fetchF5FixInfo()
        break
      case "F6":
        fetchF6Outstanding(searchPo || undefined)
        break
      case "F7":
        fetchF7Statement(searchPo || undefined)
        break
      case "F8":
        fetchF8Summary()
        break
      case "F9":
        fetchF9Aging()
        break
      case "F10":
        fetchF10POChassisAmount()
        break
      case "F11":
        fetchF11Cheques()
        break
      default:
        break
    }
  }, [
    activeTab,
    filterSearch,
    criteriaPoNo,
    filterDateFrom,
    filterDateTo,
    filterReceiptStatus,
    filterBranch,
    fetchF1Vendors,
    fetchF2POOutstanding,
    fetchF3POStatement,
    fetchF4POChassisBalance,
    fetchF5FixInfo,
    fetchF6Outstanding,
    fetchF7Statement,
    fetchF8Summary,
    fetchF9Aging,
    fetchF10POChassisAmount,
    fetchF11Cheques
  ])

  // Clear filter criteria
  const handleClearCriteria = () => {
    const today = new Date()
    const d = String(today.getDate()).padStart(2, "0")
    const m = String(today.getMonth() + 1).padStart(2, "0")
    const y = String(today.getFullYear()).slice(-2)
    setFilterDateFrom(`01/${m}/${y}`)
    setFilterDateTo(`${d}/${m}/${y}`)
    setFilterSearch("")
    setCriteriaPoNo("")
    setCriteriaFrame("")
    setCriteriaGeneralSearch("")
    setCriteriaVendorCode("")
    setCriteriaVendorName("")
    setFilterDept("ALL")
    setFilterDocCode("ALL")
    setFilterReceiptStatus("OUTSTANDING")
    setCriteriaAccountType("")
    previousF6StateRef.current = null
    setActiveTab(null)
    setF1Page(1)
    setF2Page(1)
    setF3Page(1)
    setF4Page(1)
    setF6Page(1)
    setF7Page(1)
    setF10Page(1)
    setF11Page(1)
  }

  // Trigger search only when an activeTab is selected
  useEffect(() => {
    if (isBackNavigatingRef.current) {
      isBackNavigatingRef.current = false
      return
    }
    if (activeTab) {
      handleExecuteSearch()
    }
  }, [activeTab, handleExecuteSearch])

  // Auto refetch when receipt/debt status or doc code change on F2, F3 or F6 tab
  useEffect(() => {
    if (isBackNavigatingRef.current) return
    if (activeTab === "F2") {
      fetchF2POOutstanding()
    } else if (activeTab === "F3") {
      fetchF3POStatement(criteriaPoNo || filterSearch || undefined)
    } else if (activeTab === "F6") {
      fetchF6Outstanding()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterReceiptStatus, filterDocCode])

  // Auto refetch when criteriaDate or criteriaPeriod change on F9 tab
  useEffect(() => {
    if (isBackNavigatingRef.current) return
    if (activeTab === "F9") {
      fetchF9Aging()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [criteriaDate, criteriaPeriod])

  // Auto refetch when criteriaVendorCode, date range or company/branch change on F11 tab
  useEffect(() => {
    if (isBackNavigatingRef.current) return
    if (activeTab === "F11") {
      fetchF11Cheques()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, criteriaVendorCode, filterDateFrom, filterDateTo, filterCompany, filterBranch, criteriaAccountType])


  // ── 6. Vendor Search Modal Functions (like APM110 / Image 3) ──
  const handleOpenVendorLookup = async () => {
    setIsLookupOpen(true)
    setLookupQuery("")
    setHighlightedIndex(0)
    setLoadingLookup(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/ap/vendors?limit=200`)
      if (res.ok) {
        const data = await res.json()
        setLookupList(data.items || [])
      }
    } catch (err) {
      console.error("Failed to load lookup vendors", err)
    } finally {
      setLoadingLookup(false)
    }
  }

  const handleSearchLookupVendors = async () => {
    setLoadingLookup(true)
    try {
      const q = lookupQuery.trim()
      const url = q
        ? `${API_BASE}/api/v1/ap/vendors?search=${encodeURIComponent(q)}&limit=200`
        : `${API_BASE}/api/v1/ap/vendors?limit=200`
      const res = await fetch(url)
      if (res.ok) {
        const data = await res.json()
        setLookupList(data.items || [])
      }
    } catch (err) {
      console.error("Failed to search vendors", err)
    } finally {
      setLoadingLookup(false)
    }
  }

  const filteredLookupList = useMemo(() => {
    if (!lookupQuery.trim()) return lookupList
    const q = lookupQuery.toLowerCase().trim()
    return lookupList.filter(v =>
      v.vendor_code.toLowerCase().includes(q) ||
      (v.thai_name && v.thai_name.toLowerCase().includes(q)) ||
      (v.eng_name && v.eng_name.toLowerCase().includes(q)) ||
      (v.full_address && v.full_address.toLowerCase().includes(q))
    )
  }, [lookupList, lookupQuery])

  const handleSelectVendor = (vendor: VendorItem) => {
    setCriteriaVendorCode(vendor.vendor_code)
    setCriteriaVendorName(vendor.thai_name || vendor.eng_name || "")
    setIsLookupOpen(false)
    if (activeTab) {
      handleExecuteSearch()
    }
  }

  const handleSelectVendorByCode = async (code: string) => {
    if (!code || !code.trim()) {
      setCriteriaVendorName("")
      return
    }
    const cleanCode = code.trim().toUpperCase()
    const existing = lookupList.find(v => v.vendor_code.toUpperCase() === cleanCode) || vendors.find(v => v.vendor_code.toUpperCase() === cleanCode)
    if (existing) {
      setCriteriaVendorCode(existing.vendor_code)
      setCriteriaVendorName(existing.thai_name || existing.eng_name || "")
      return
    }
    try {
      const res = await fetch(`${API_BASE}/api/v1/ap/vendors?search=${encodeURIComponent(cleanCode)}&limit=1`)
      if (res.ok) {
        const data = await res.json()
        const found = (data.items || []).find((v: VendorItem) => v.vendor_code.toUpperCase() === cleanCode) || data.items?.[0]
        if (found) {
          setCriteriaVendorCode(found.vendor_code)
          setCriteriaVendorName(found.thai_name || found.eng_name || "")
        } else {
          setCriteriaVendorName("")
        }
      }
    } catch (e) {
      console.error("Error looking up vendor by code:", e)
    }
  }

  // ── Chassis Search Modal Functions (BIKSTY) ──
  const handleOpenChassisLookup = async () => {
    setIsChassisLookupOpen(true)
    setChassisLookupQuery("")
    setLoadingChassisLookup(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/ap/lookup/chassis?limit=100`)
      if (res.ok) {
        const data = await res.json()
        setChassisLookupList(data || [])
      }
    } catch (err) {
      console.error("Failed to load chassis lookup", err)
    } finally {
      setLoadingChassisLookup(false)
    }
  }

  const handleSearchChassisLookup = async () => {
    setLoadingChassisLookup(true)
    try {
      const q = chassisLookupQuery.trim()
      const url = q
        ? `${API_BASE}/api/v1/ap/lookup/chassis?search=${encodeURIComponent(q)}&limit=100`
        : `${API_BASE}/api/v1/ap/lookup/chassis?limit=100`
      const res = await fetch(url)
      if (res.ok) {
        const data = await res.json()
        setChassisLookupList(data || [])
      }
    } catch (err) {
      console.error("Failed to search chassis lookup", err)
    } finally {
      setLoadingChassisLookup(false)
    }
  }

  const handleSelectChassis = (item: ChassisItem) => {
    setCriteriaFrame(item.chassis_no)
    setIsChassisLookupOpen(false)
    if (activeTab) {
      handleExecuteSearch()
    }
  }

  // ── 7. Global Keyboard Shortcuts (F1 - F12) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Avoid intercepting inside modal if ESC or normal typing
      if (isLookupOpen) {
        if (e.key === "Escape") {
          setIsLookupOpen(false)
        } else if (e.key === "ArrowDown") {
          e.preventDefault()
          setHighlightedIndex(prev => Math.min(prev + 1, filteredLookupList.length - 1))
        } else if (e.key === "ArrowUp") {
          e.preventDefault()
          setHighlightedIndex(prev => Math.max(prev - 1, 0))
        } else if (e.key === "Enter" && filteredLookupList[highlightedIndex]) {
          e.preventDefault()
          handleSelectVendor(filteredLookupList[highlightedIndex])
        }
        return
      }

      if (isChassisLookupOpen) {
        if (e.key === "Escape") {
          setIsChassisLookupOpen(false)
        }
        return
      }

      if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("F1")
      } else if (e.key === "F2") {
        e.preventDefault()
        if (activeTab === "F3") {
          handleBackToF2()
        } else if (activeTab === "F2") {
          handleOpenVendorLookup()
        } else {
          setActiveTab("F2")
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        if (activeTab === "F3") {
          handleBackToF2()
        }
      } else if (e.key === "F4") {
        e.preventDefault()
        handleOpenChassisLookup()
      } else if (e.key === "F5") {
        e.preventDefault()
        setActiveTab("F5")
      } else if (e.key === "F6") {
        e.preventDefault()
        if (activeTab === "F7") {
          handleBackToF6()
        } else {
          setActiveTab("F6")
        }
      } else if (e.key === "F7") {
        e.preventDefault()
        if (activeTab === "F7" && previousF6StateRef.current) {
          handleBackToF6()
        } else {
          setActiveTab("F7")
        }
      } else if (e.key === "F8") {
        e.preventDefault()
        setActiveTab("F8")
      } else if (e.key === "F9") {
        e.preventDefault()
        setActiveTab("F9")
      } else if (e.key === "F10") {
        e.preventDefault()
        setActiveTab("F10")
      } else if (e.key === "F11") {
        e.preventDefault()
        setActiveTab("F11")
      } else if (e.key === "F12") {
        e.preventDefault()
        if (activeTab === "F3") {
          handleBackToF2()
        } else if (activeTab === "F7" && previousF6StateRef.current) {
          handleBackToF6()
        } else {
          router.push("/ap")
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [activeTab, isLookupOpen, isChassisLookupOpen, filteredLookupList, highlightedIndex, router, handleBackToF2, handleBackToF6])

  // Pagination for F1
  const totalF1Pages = Math.max(1, Math.ceil(vendors.length / PAGE_SIZE))
  const paginatedVendors = useMemo(() => {
    const start = (f1Page - 1) * PAGE_SIZE
    return vendors.slice(start, start + PAGE_SIZE)
  }, [vendors, f1Page])

  // Pagination for F2 (Rule 12: PAGE_SIZE = 10)
  const totalF2Pages = Math.max(1, Math.ceil(poOutstandingList.length / PAGE_SIZE))
  const paginatedPOOutstanding = useMemo(() => {
    const start = (f2Page - 1) * PAGE_SIZE
    return poOutstandingList.slice(start, start + PAGE_SIZE)
  }, [poOutstandingList, f2Page])

  // Pagination for F3 (Rule 12: PAGE_SIZE = 10)
  const totalF3Pages = Math.max(1, Math.ceil(poStatementList.length / PAGE_SIZE))
  const paginatedPOStatement = useMemo(() => {
    const start = (f3Page - 1) * PAGE_SIZE
    return poStatementList.slice(start, start + PAGE_SIZE)
  }, [poStatementList, f3Page])

  // Pagination for F4 (Rule 12: PAGE_SIZE = 10)
  const totalF4Pages = Math.max(1, Math.ceil(poChassisBalanceList.length / PAGE_SIZE))
  const paginatedPOChassisBalance = useMemo(() => {
    const start = (f4Page - 1) * PAGE_SIZE
    return poChassisBalanceList.slice(start, start + PAGE_SIZE)
  }, [poChassisBalanceList, f4Page])

  // Pagination for F6 (Rule 12: PAGE_SIZE = 10)
  const totalF6Pages = Math.max(1, Math.ceil(outstandingList.length / PAGE_SIZE))
  const paginatedOutstanding = useMemo(() => {
    const start = (f6Page - 1) * PAGE_SIZE
    return outstandingList.slice(start, start + PAGE_SIZE)
  }, [outstandingList, f6Page])

  // Pagination for F7 (Rule 12: PAGE_SIZE = 10)
  const totalF7Pages = Math.max(1, Math.ceil(statementList.length / PAGE_SIZE))
  const paginatedStatement = useMemo(() => {
    const start = (f7Page - 1) * PAGE_SIZE
    return statementList.slice(start, start + PAGE_SIZE)
  }, [statementList, f7Page])

  const statementTotals = useMemo(() => {
    let totalDocAmount = 0
    let totalPaidAmount = 0
    for (const it of statementList) {
      if (it.doc_amount != null) totalDocAmount += Number(it.doc_amount) || 0
      if (it.paid_amount != null) {
        const amt = Number(it.paid_amount) || 0
        totalPaidAmount += it.is_debit_note ? -amt : amt
      }
    }
    return {
      totalDocAmount,
      totalPaidAmount,
      totalBalanceAmount: totalDocAmount - totalPaidAmount,
    }
  }, [statementList])

  // Pagination for F10 (Rule 12: PAGE_SIZE = 10)
  const totalF10Pages = Math.max(1, Math.ceil(poChassisAmountList.length / PAGE_SIZE))
  const paginatedPOChassisAmount = useMemo(() => {
    const start = (f10Page - 1) * PAGE_SIZE
    return poChassisAmountList.slice(start, start + PAGE_SIZE)
  }, [poChassisAmountList, f10Page])

  // Pagination for F11 (Rule 12: PAGE_SIZE = 10)
  const totalF11Pages = Math.max(1, Math.ceil(chequesList.length / PAGE_SIZE))
  const paginatedCheques = useMemo(() => {
    const start = (f11Page - 1) * PAGE_SIZE
    return chequesList.slice(start, start + PAGE_SIZE)
  }, [chequesList, f11Page])

  // ── 8. Excel Export Handler ──
  const handleExportExcel = () => {
    if (activeTab === "F1") {
      exportReportToExcel({
        reportCode: "APQ110_F1",
        reportTitle: "สอบถามข้อมูลเจ้าหนี้การค้า (Inquiry A/P Vendors List)",
        params: { "ค้นหา": criteriaGeneralSearch || "ทั้งหมด" },
        headers: ["ลำดับ", "ชื่อภาษาไทย", "ชื่อภาษาอังกฤษ", "รหัสเจ้าหนี้", "ที่อยู่เจ้าหนี้", "ประเภท", "สถานะ"],
        rows: vendors.map((v, idx) => [
          idx + 1,
          v.thai_name || "-",
          v.eng_name || "-",
          v.vendor_code,
          v.full_address || "-",
          v.vendor_type || "-",
          v.status === "A" ? "ปกติ" : "ยกเลิก"
        ]),
        summary: { "จำนวนเจ้าหนี้ทั้งหมด": `${vendors.length} ราย` }
      })
    } else if (activeTab === "F2") {
      exportReportToExcel({
        reportCode: "APQ110_F2",
        reportTitle: "ยอดค้างส่งตามใบสั่งซื้อ (P.O. Outstanding)",
        params: { "เจ้าหนี้": criteriaVendorCode || "ทั้งหมด", "สาขา": criteriaBranch || "ทั้งหมด" },
        headers: ["ลำดับ", "ประเภท", "เลขที่ P.O.", "วันที่ P.O.", "รหัสเจ้าหนี้", "เลขคัสซี / ตัวถัง", "รหัสสินค้า - ชื่อสินค้า", "จำนวนสั่ง #1", "จำนวนสั่ง #2", "คงเหลือ #1", "คงเหลือ #2", "ราคาต่อหน่วย"],
        rows: poOutstandingList.map((it, idx) => [
          idx + 1,
          it.doc_code === "502" ? "ทั่วไป" : (it.doc_code === "503" ? "ของแถม" : (it.doc_code === "504" ? "แคมเปญ" : "รถยนต์")),
          it.po_no_formatted || String(it.po_no || "").padStart(6, "0"),
          it.po_date_formatted || "-",
          it.vendor_code || "-",
          it.serial_no || "-",
          it.product_display || it.product_code || "-",
          it.po_qty1 || 0,
          it.po_qty2 || 0,
          it.balance_qty1 || 0,
          it.balance_qty2 || 0,
          it.unit_cost1 || 0
        ]),
        summary: { "จำนวนรายการทั้งหมด": `${poOutstandingList.length} รายการ` }
      })
    } else if (activeTab === "F3") {
      exportReportToExcel({
        reportCode: "APQ110_F3",
        reportTitle: `สเตทเมนท์ใบสั่งซื้อ (P.O. Statement) ${criteriaPoNo ? `เลขที่ ${criteriaPoNo}` : ""}`,
        params: { "เจ้าหนี้": criteriaVendorCode || "ทั้งหมด", "ใบสั่งซื้อ": criteriaPoNo || "ทั้งหมด" },
        headers: [
          "ลำดับ", "ประเภทเอกสาร", "เลขที่", "วันที่", "รหัสเจ้าหนี้", "เลขคัสซี / ตัวถัง", "รหัสสินค้า - ชื่อสินค้า",
          "จำนวนสั่ง #1", "จำนวนสั่ง #2", "รับแล้ว #1", "รับแล้ว #2", "คงเหลือ #1", "คงเหลือ #2", "ราคาต่อหน่วย"
        ],
        rows: poStatementList.map((it, idx) => [
          idx + 1,
          it.row_type === "REC" ? "ใบรับ" : "ใบสั่งซื้อ",
          it.po_no_formatted || String(it.doc_po_no || "").padStart(6, "0"),
          it.doc_date_formatted || "-",
          it.vendor_code || criteriaVendorCode || "-",
          it.serial_no || "-",
          it.product_display || it.product_code || "-",
          it.row_type === "ORD" ? (it.order_qty ?? it.qty1 ?? "-") : "-",
          it.row_type === "ORD" ? (it.qty2 > 0 ? it.qty2 : "-") : "-",
          it.row_type === "REC" ? (it.received_qty ?? it.received_qty1 ?? "-") : "-",
          it.row_type === "REC" ? (it.received_qty2 > 0 ? it.received_qty2 : "-") : "-",
          (it.balance_qty !== null && it.balance_qty !== undefined) ? it.balance_qty : (it.balance_qty1 !== null && it.balance_qty1 !== undefined ? it.balance_qty1 : "-"),
          (it.balance_qty2 !== null && it.balance_qty2 !== undefined && it.balance_qty2 > 0) ? it.balance_qty2 : "-",
          it.unit_price || 0
        ]),
        summary: { "จำนวนรายการทั้งหมด": `${poStatementList.length} รายการ` }
      })
    } else if (activeTab === "F6") {
      exportReportToExcel({
        reportCode: "APQ110_F6",
        reportTitle: `ยอดหนี้คงค้างเจ้าหนี้ ${criteriaVendorCode} ${criteriaVendorName}`,
        params: { "รหัสเจ้าหนี้": criteriaVendorCode, "เลขที่เอกสาร": filterSearch || "ทั้งหมด" },
        headers: ["ลำดับ", "รหัสเอกสาร", "เลขที่ใบกำกับภาษี", "วันที่เอกสาร", "แผนก", "วันครบกำหนด", "ประเภท", "เลขที่ใบรับ", "วันที่รับสินค้า", "ยอดหนี้", "ยอดคงค้าง"],
        rows: outstandingList.map((it, idx) => [
          idx + 1,
          it.doc_code_abbr || it.doc_code,
          it.doc_no,
          it.doc_date_formatted,
          it.dept_name ? `${it.dept_code} ${it.dept_name}` : (it.dept_code || "-"),
          it.doc_due_date_formatted || "-",
          it.receipt_type || "-",
          it.receipt_no ? String(it.receipt_no).replace(/^\(/, "") : "-",
          it.receipt_date_formatted || "-",
          it.doc_amount,
          it.balance_amount
        ]),
        summary: { "ยอดคงค้างรวม": outstandingTotal }
      })
    } else if (activeTab === "F7") {
      exportReportToExcel({
        reportCode: "APQ110_F7",
        reportTitle: `สเตทเมนต์บัญชีเจ้าหนี้ ${criteriaVendorCode} ${criteriaVendorName}`,
        params: { "รหัสเจ้าหนี้": criteriaVendorCode, "เลขที่เอกสาร": filterSearch || "ทั้งหมด" },
        headers: ["ลำดับ", "ประเภท", "เลขที่เอกสาร", "วันที่เอกสาร", "อนุมัติจ่าย", "วันที่", "แผนก", "ธนาคาร", "เลขที่เช็ค", "วันที่เช็ค", "ยอดเงิน", "รับ/จ่าย", "ยอดคงเหลือ"],
        rows: statementList.map((it, idx) => [
          idx + 1,
          it.doc_code,
          it.doc_no,
          it.doc_date_formatted,
          it.doc_code === "PAY" ? (it.approval_no || "-") : "",
          it.doc_code === "PAY" ? (it.approval_date_formatted || "-") : "",
          it.dept_name ? `${it.dept_code} ${it.dept_name}` : (it.dept_code || "-"),
          it.bank_code || "-",
          it.cheque_no || "-",
          it.cheque_due_date_formatted || "-",
          it.doc_amount != null ? it.doc_amount : "-",
          it.paid_amount != null ? it.paid_amount : "-",
          it.balance_amount != null ? it.balance_amount : "-"
        ]),
        summary: { "จำนวนรายการทั้งหมด": `${statementList.length} รายการ` }
      })
    } else if (activeTab === "F9" && agingData) {
      exportReportToExcel({
        reportCode: "APQ110_F9",
        reportTitle: `รายงานวิเคราะห์อายุหนี้ (Aged By Vendor) ${criteriaVendorCode} ${criteriaVendorName}`,
        params: {
          "รหัสเจ้าหนี้": criteriaVendorCode,
          "ณ วันที่": agingData.as_of_date || criteriaDate,
          "งวด (วัน)": `${agingPeriod} วัน`
        },
        headers: ["หมวดรายการ", "ช่วงอายุ (วัน)", "ยังไม่ถึงกำหนด (Not Yet Due)", "เกินกำหนดชำระ (Over Due)"],
        rows: [
          ["ใบกำกับภาษี (Tax Invoice)", agingBucketLabels[0], agingData.receipt_voucher.not_yet_due[0], agingData.receipt_voucher.over_due[0]],
          ["ใบกำกับภาษี (Tax Invoice)", agingBucketLabels[1], agingData.receipt_voucher.not_yet_due[1], agingData.receipt_voucher.over_due[1]],
          ["ใบกำกับภาษี (Tax Invoice)", agingBucketLabels[2], agingData.receipt_voucher.not_yet_due[2], agingData.receipt_voucher.over_due[2]],
          ["ใบกำกับภาษี (Tax Invoice)", agingBucketLabels[3], agingData.receipt_voucher.not_yet_due[3], agingData.receipt_voucher.over_due[3]],
          ["ใบกำกับภาษี (Tax Invoice)", "รวม (Total)", agingData.receipt_voucher.total_not_yet_due, agingData.receipt_voucher.total_over_due],
          ["เช็คจ่าย (Cheque)", agingBucketLabels[0], agingData.cheque.not_yet_due[0], agingData.cheque.over_due[0]],
          ["เช็คจ่าย (Cheque)", agingBucketLabels[1], agingData.cheque.not_yet_due[1], agingData.cheque.over_due[1]],
          ["เช็คจ่าย (Cheque)", agingBucketLabels[2], agingData.cheque.not_yet_due[2], agingData.cheque.over_due[2]],
          ["เช็คจ่าย (Cheque)", agingBucketLabels[3], agingData.cheque.not_yet_due[3], agingData.cheque.over_due[3]],
          ["เช็คจ่าย (Cheque)", "รวม (Total)", agingData.cheque.total_not_yet_due, agingData.cheque.total_over_due],
        ],
        summary: {
          "ยอดรวมทั้งสิ้น ยังไม่ถึงกำหนด": agingData.receipt_voucher.total_not_yet_due + agingData.cheque.total_not_yet_due,
          "ยอดรวมทั้งสิ้น เกินกำหนดชำระ": agingData.receipt_voucher.total_over_due + agingData.cheque.total_over_due
        }
      })
    } else if (activeTab === "F11" && chequesList.length > 0) {
      exportReportToExcel({
        reportCode: "APQ110_F11",
        reportTitle: `รายงานเช็คตามวันครบกำหนด (Cheques By Due Date) ${criteriaVendorCode ? `${criteriaVendorCode} ${criteriaVendorName}` : "ทุกเจ้าหนี้"}`,
        params: {
          "รหัสเจ้าหนี้": criteriaVendorCode || "ทั้งหมด",
          "ช่วงระหว่างวันที่": `${filterDateFrom || "-"} ถึง ${filterDateTo || "-"}`,
          "สมุดบัญชี": criteriaAccountType || "ทั้งหมด",
        },
        headers: ["#", "วันครบกำหนด", "สถานะ", "ธนาคาร", "เลขที่เช็ค", "ประเภท", "เลขที่เอกสาร", "วันที่เอกสาร", "สมุดบัญชี", "รหัสเจ้าหนี้", "จำนวนเงินเช็ค"],
        rows: chequesList.map((it, idx) => [
          idx + 1,
          it.due_date_formatted || "-",
          it.status_code || it.process_code || "-",
          it.bank_code || "-",
          it.cheque_no || "-",
          it.doc_code || "-",
          it.doc_no || "-",
          it.doc_date_formatted || "-",
          it.account_type || "-",
          it.vendor_code || "-",
          it.cheque_amount
        ]),
        summary: {
          "ยอดเงินเช็ครวมทั้งหมด": chequesTotalAmount
        }
      })
    }
  }

  // 12 F-Keys configuration items
  const fKeyTabs: { key: FKeyType; label: string; desc: string }[] = [
    { key: "F1", label: "F1 รายชื่อเจ้าหนี้", desc: "Search Name" },
    { key: "F2", label: "F2 P.O. ค้างรับ", desc: "PO.Outstand" },
    { key: "F3", label: "F3 P.O. สเตทเมนต์", desc: "PO.Statement" },
    { key: "F4", label: "F4 คงเหลือตามคัสซี", desc: "PO./Ser Bal." },
    { key: "F5", label: "F5 ข้อมูลทั่วไป", desc: "A/P Fix Infor" },
    { key: "F6", label: "F6 หนี้คงค้าง", desc: "A/P Outstand" },
    { key: "F7", label: "F7 สเตทเมนต์", desc: "A/P Statement" },
    { key: "F8", label: "F8 สรุปยอดบัญชี", desc: "A/P Summary" },
    { key: "F9", label: "F9 วิเคราะห์อายุหนี้", desc: "Aged/Vendor" },
    { key: "F10", label: "F10 ยอดเงินตามคัสซี", desc: "PO./Ser Amt" },
    { key: "F11", label: "F11 เช็คตาม Due", desc: "Chq/Due Dat" },
    { key: "F12", label: "F12 จบการทำงาน", desc: "End Of Job" },
  ]

  return (
    <div className="h-full flex flex-col overflow-hidden text-slate-800 dark:text-slate-100 min-h-0">
      <div className="space-y-1.5 w-full flex-1 flex flex-col min-h-0 overflow-hidden">

        {/* ── 1. Top Header Card ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-50 tracking-tight">
              สอบถามข้อมูลระบบเจ้าหนี้การค้า
            </h1>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (activeTab === "F2") {
                  fetchF2POOutstanding(f2Page)
                } else {
                  handleExecuteSearch()
                }
              }}
              className="border-slate-300 dark:border-slate-700 text-xs h-7 px-2.5 flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className={cn("w-3 h-3", (loadingF1 || loadingF2 || loadingF3 || loadingF4 || loadingF5 || loadingF6 || loadingF7 || loadingF8 || loadingF9 || loadingF10 || loadingF11) && "animate-spin")} />
              <span>รีเฟรชข้อมูล</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              className="border-slate-300 dark:border-slate-700 text-xs h-7 px-2.5 flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
            >
              <FileSpreadsheet className="w-3 h-3" />
              <span>ส่งออก Excel</span>
            </Button>
            <Button
              type="button"
              variant={activeTab === "F3" || (activeTab === "F7" && Boolean(previousF6StateRef.current)) ? "outline" : "destructive"}
              size="sm"
              onClick={() => {
                if (activeTab === "F3") {
                  handleBackToF2()
                } else if (activeTab === "F7" && previousF6StateRef.current) {
                  handleBackToF6()
                } else {
                  router.push("/ap")
                }
              }}
              className={cn(
                "text-xs h-7 px-2.5 flex items-center gap-1 shadow-sm cursor-pointer",
                activeTab === "F3" || (activeTab === "F7" && Boolean(previousF6StateRef.current))
                  ? "border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                  : ""
              )}
              title={
                activeTab === "F3"
                  ? "กลับหน้ารายการ P.O. ค้างรับ (F2)"
                  : activeTab === "F7" && Boolean(previousF6StateRef.current)
                    ? "กลับหน้ารายการหนี้คงค้าง (F6)"
                    : "จบการทำงาน / ออกสู่เมนูหลัก (F12)"
              }
            >
              {activeTab === "F3" || (activeTab === "F7" && Boolean(previousF6StateRef.current)) ? (
                <ArrowLeft className="w-3 h-3" />
              ) : (
                <LogOut className="w-3 h-3" />
              )}
              <span>
                {activeTab === "F3"
                  ? "กลับหน้า F2"
                  : activeTab === "F7" && Boolean(previousF6StateRef.current)
                    ? "กลับหน้า F6"
                    : "ออก (F12)"}
              </span>
            </Button>
          </div>
        </div>

        {/* ── 2. Top Ribbon: 6 Function Keys Buttons (F2, F6, F7, F8, F9, F11) ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm p-1.5 shrink-0">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
            {fKeyTabs.filter(t => !["F1", "F3", "F4", "F5", "F10", "F12"].includes(t.key)).map(t => {
              const isActive = activeTab === t.key
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    if (activeTab === "F3" && t.key === "F2") {
                      handleBackToF2()
                    } else if (t.key === "F6" && (activeTab === "F7" || previousF6StateRef.current)) {
                      handleBackToF6()
                    } else {
                      if (activeTab === "F7" && previousF6StateRef.current) {
                        const saved = previousF6StateRef.current
                        setFilterSearch(saved.filterSearch)
                        setCriteriaPoNo(saved.criteriaPoNo)
                        previousF6StateRef.current = null
                      }
                      setActiveTab(t.key)
                    }
                  }}
                  className={cn(
                    "px-2.5 py-1.5 text-left rounded border transition-all flex flex-col justify-between text-xs cursor-pointer select-none",
                    isActive
                      ? "bg-blue-600 text-white border-blue-700 shadow-sm ring-1 ring-blue-500 font-semibold"
                      : "bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700/60"
                  )}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className={cn("font-bold text-[11px]", isActive ? "text-white" : "text-blue-600 dark:text-blue-400")}>
                      {t.key}
                    </span>
                    {isActive && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    )}
                  </div>
                  <span className="text-[11px] truncate mt-0.5 leading-tight font-medium">
                    {t.label.replace(/^F\d+\s+/, "")}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* ── 3. Filter Criteria Panel (Modern 2-Row Filter Bar + F1 Chassis Search Row) ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-3 py-1.5 text-xs space-y-1.5 shrink-0">
          {/* Row 1: บริษัท, สาขา, แผนก, ประเภทเอกสาร (จัดหน้าใหม่ ไม่ทับตัวอื่น ตามภาพที่ 2) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
            {/* บริษัท */}
            <div className="lg:col-span-3 flex items-center gap-2 min-w-0">
              <span className="w-14 font-medium text-slate-600 dark:text-slate-300 text-right shrink-0 text-xs">บริษัท</span>
              <select
                value={filterCompany}
                onChange={(e) => setFilterCompany(e.target.value)}
                className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 h-7 truncate"
              >
                <option value="ALL">ทุกบริษัท</option>
                {companies.map((c) => (
                  <option key={c.code} value={c.code}>{c.code} {c.name}</option>
                ))}
              </select>
            </div>

            {/* สาขา */}
            <div className="lg:col-span-3 flex items-center gap-2 min-w-0">
              <span className="w-12 font-medium text-slate-600 dark:text-slate-300 text-right shrink-0 text-xs">สาขา</span>
              <select
                value={filterBranch}
                onChange={(e) => {
                  setFilterBranch(e.target.value)
                  if (e.target.value !== "ALL") setCriteriaBranch(e.target.value)
                }}
                className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 h-7 truncate"
              >
                <option value="ALL">ทุกสาขา</option>
                {formBranches.map((b) => {
                  const code = b.code || b.branch_code
                  return (
                    <option key={code} value={code}>
                      {code} — {b.name}
                    </option>
                  )
                })}
              </select>
            </div>

            {/* แผนก */}
            <div className={cn("flex items-center gap-2 min-w-0", (activeTab === null || ["F2", "F3", "F4", "F10"].includes(activeTab)) ? "lg:col-span-2" : "lg:col-span-3")}>
              <span className="w-12 font-medium text-slate-600 dark:text-slate-300 text-right shrink-0 text-xs">แผนก</span>
              <select
                value={filterDept}
                onChange={(e) => setFilterDept(e.target.value)}
                className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 h-7 truncate"
              >
                <option value="ALL">ทุกแผนก</option>
                {departments.map((d) => (
                  <option key={d.code} value={d.code}>{d.code} {d.name}</option>
                ))}
              </select>
            </div>

            {/* ประเภทเอกสารใบสั่งซื้อ — แสดงเฉพาะแท็บที่เกี่ยวกับใบสั่งซื้อ (F2, F3, F4, F10) */}
            {(activeTab === null || ["F2", "F3", "F4", "F10"].includes(activeTab)) && (
              <div className="lg:col-span-4 flex items-center gap-2 min-w-0">
                <span className="w-20 font-medium text-slate-600 dark:text-slate-300 text-right shrink-0 text-xs">ประเภทใบสั่งซื้อ</span>
                <select
                  value={filterDocCode}
                  onChange={(e) => {
                    setFilterDocCode(e.target.value)
                    setF2Page(1)
                  }}
                  className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 h-7 truncate"
                >
                  <option value="ALL">ทั้งหมด</option>
                  {docTypes.map((dt) => (
                    <option key={dt.code} value={dt.code}>
                      {dt.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Row 2: ช่วงระหว่างวันที่, วันที่/งวด (Date / Period วัน) และ เลขที่เอกสาร (ตามคำสั่งผู้ใช้และภาพที่ 1 & 2) */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            {/* ช่วงระหว่างวันที่ */}
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-medium text-slate-600 dark:text-slate-300 text-right shrink-0 text-xs">
                ช่วงระหว่างวันที่
              </span>
              <div className="w-28 shrink-0">
                <AS400DatePicker
                  value={filterDateFrom}
                  onChange={setFilterDateFrom}
                  className="w-full text-xs h-7"
                />
              </div>
              <span className="text-slate-400 shrink-0 text-xs">ถึง</span>
              <div className="w-28 shrink-0">
                <AS400DatePicker
                  value={filterDateTo}
                  onChange={setFilterDateTo}
                  className="w-full text-xs h-7"
                />
              </div>
            </div>

            {/* วันที่ / งวด (Date / Period วัน) — สำหรับ ณ วันที่ใส่ และนับไปอีก x วันตาม งวด(วัน) วิเคราะห์อายุเจ้าหนี้ */}
            <div className="flex items-center gap-1.5 shrink-0 pl-3 border-l border-slate-200 dark:border-slate-800">
              <span
                className="font-medium text-slate-600 dark:text-slate-300 text-right shrink-0 text-xs"
                title="ณ วันที่สำหรับวิเคราะห์อายุเจ้าหนี้ (As-of Date)"
              >
                วันที่:
              </span>
              <div className="w-28 shrink-0">
                <AS400DatePicker
                  value={criteriaDate}
                  onChange={setCriteriaDate}
                  placeholder="DD/MM/YY"
                  className="w-full text-xs h-7"
                />
              </div>
              <span
                className="font-medium text-slate-600 dark:text-slate-300 text-right shrink-0 text-xs ml-1"
                title="งวดวันสำหรับวิเคราะห์อายุหนี้ (Period วัน)"
              >
                งวด (วัน):
              </span>
              <div className="w-14 shrink-0">
                <Input
                  value={criteriaPeriod}
                  onChange={(e) => setCriteriaPeriod(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleExecuteSearch()
                  }}
                  onFocus={(e) => e.target.select()}
                  maxLength={3}
                  className="h-7 text-xs font-mono font-bold text-center bg-white dark:bg-slate-900 border-slate-300"
                />
              </div>
            </div>

            {/* เลขที่เอกสาร (PoNo / DocNo) */}
            <div className="flex items-center gap-2 flex-1 min-w-[220px]">
              <span className="font-medium text-slate-600 dark:text-slate-300 text-right shrink-0 text-xs">
                เลขที่เอกสาร
              </span>
              <div className="relative flex-1 min-w-[120px]">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  value={filterSearch}
                  onChange={(e) => {
                    setFilterSearch(e.target.value)
                    setCriteriaPoNo(e.target.value)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleExecuteSearch()
                  }}
                  className="pl-8 text-xs bg-white dark:bg-slate-900 border-slate-300 h-7 w-full"
                />
              </div>
              <Button
                type="button"
                size="sm"
                onClick={handleExecuteSearch}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-7 px-3 shrink-0 font-medium flex items-center gap-1 shadow-sm"
              >
                <Search className="w-3.5 h-3.5" />
                <span>ค้นหา...</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleClearCriteria}
                className="text-xs h-7 px-2 border-slate-300 hover:bg-slate-100 shrink-0"
                title="ล้างเงื่อนไข"
              >
                ล้าง
              </Button>
            </div>
          </div>

          {/* Row 3: 1. ผู้จำหน่าย / เจ้าหนี้ (ตามแบบ APM110 / ภาพที่ 2) | 2. กรองคัสซี */}
          <div className="flex flex-wrap items-end gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
            {/* ส่วนที่ 1: ผู้จำหน่าย / เจ้าหนี้ (ค้นหาผู้ขาย F2 + ช่องคู่รหัส/ชื่อ + ปล่อยว่างได้) */}
            <div className="flex-1 min-w-[320px] max-w-[580px] flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label className="font-semibold text-slate-700 dark:text-slate-300 text-xs flex items-center gap-1">
                  <span>ผู้จำหน่าย / เจ้าหนี้</span>
                </label>
                <button
                  type="button"
                  onClick={handleOpenVendorLookup}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:text-blue-800 font-semibold hover:underline flex items-center gap-1"
                  title="คลิกเพื่อค้นหาผู้จำหน่าย (F2)"
                >
                  <Search className="w-3 h-3" />
                  <span>ค้นหาผู้ขาย (F2)</span>
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <Input
                  value={criteriaVendorCode}
                  onChange={(e) => {
                    const val = e.target.value
                    setCriteriaVendorCode(val)
                    if (!val.trim()) {
                      setCriteriaVendorName("")
                    }
                  }}
                  onBlur={() => {
                    if (criteriaVendorCode.trim()) {
                      handleSelectVendorByCode(criteriaVendorCode.trim())
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      if (criteriaVendorCode.trim()) {
                        handleSelectVendorByCode(criteriaVendorCode.trim())
                      }
                      handleExecuteSearch()
                    }
                  }}
                  onFocus={(e) => e.target.select()}
                  maxLength={10}
                  className="text-xs h-7 w-28 shrink-0 font-mono font-bold bg-white dark:bg-slate-900 border-slate-300 text-blue-700 dark:text-blue-400"
                />
                <Input
                  value={criteriaVendorName}
                  disabled
                  className="text-xs h-7 flex-1 bg-slate-50 dark:bg-slate-800/80 border-slate-300 text-slate-900 dark:text-slate-100 font-medium [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
                {criteriaVendorCode && (
                  <button
                    type="button"
                    onClick={() => {
                      setCriteriaVendorCode("")
                      setCriteriaVendorName("")
                      handleExecuteSearch()
                    }}
                    className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1 shrink-0 transition-colors"
                    title="ล้างผู้จำหน่าย / เจ้าหนี้"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* ส่วนที่ 2: กรองคัสซี */}
            <div className="flex-1 min-w-[240px] max-w-[380px] flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label className="font-semibold text-slate-700 dark:text-slate-300 text-xs flex items-center gap-1">
                  <span>เลขคัสซี / ตัวถัง</span>
                </label>
                <button
                  type="button"
                  onClick={handleOpenChassisLookup}
                  className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 font-semibold hover:underline flex items-center gap-1"
                  title="คลิกเพื่อค้นหาเลขคัสซี (F4)"
                >
                  <Search className="w-3 h-3" />
                  <span>ค้นหาคัสซี (F4)</span>
                </button>
              </div>
              <div className="relative w-full">
                <Input
                  value={criteriaFrame}
                  onChange={(e) => {
                    setCriteriaFrame(e.target.value.toUpperCase())
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleExecuteSearch()
                    }
                  }}
                  onFocus={(e) => e.target.select()}
                  maxLength={20}
                  className="h-7 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-900 border-slate-300 text-indigo-700 dark:text-indigo-400 w-full"
                />
                {criteriaFrame && (
                  <button
                    type="button"
                    onClick={() => {
                      setCriteriaFrame("")
                      if (activeTab) handleExecuteSearch()
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    title="ล้างเลขคัสซี"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* ส่วนที่ 3: สถานะหนี้ (F6) หรือ สถานะการรับของ (F2/F3/F4/F10) — ซ่อนเมื่ออยู่แท็บ F7, F8, F9, F11 */}
            {(activeTab === null || ["F2", "F3", "F4", "F6", "F10"].includes(activeTab)) && (
              <div className="w-44 shrink-0 flex flex-col gap-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300 text-xs flex items-center justify-between">
                  <span>{activeTab === "F6" ? "สถานะหนี้" : "สถานะการรับของ"}</span>
                </label>
                <select
                  value={filterReceiptStatus}
                  onChange={(e) => {
                    const val = e.target.value as "ALL" | "OUTSTANDING" | "RECEIVED"
                    setFilterReceiptStatus(val)
                  }}
                  className="h-7 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold cursor-pointer shadow-sm"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="OUTSTANDING">{activeTab === "F6" ? "ค้างชำระ" : "ค้างรับ"}</option>
                  <option value="RECEIVED">{activeTab === "F6" ? "ชำระแล้ว" : "รับแล้ว"}</option>
                </select>
              </div>
            )}
          </div>
        </div>

        {/* ── 4. Main Inquiry Display Area ── */}
        <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm overflow-hidden flex flex-col">

          {/* ตอนแรกหน้าจอว่างทั้งหมด จนกว่าจะกด F2 - F11 */}
          {activeTab === null && (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400 dark:text-slate-500">
              <Layers className="w-12 h-12 mb-3 text-slate-300 dark:text-slate-600 stroke-[1.5]" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                กรุณาเลือกฟังก์ชันสอบถาม (F2 – F11) จากแถบด้านบน
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                หรือระบุเงื่อนไขผู้จำหน่าย / เลขคัสซี แล้วกดเลือกเมนูสอบถามที่ต้องการ
              </p>
            </div>
          )}

          {/* ═════════════════ F1: Search Name (SCRDA01 / Image 4) ═════════════════ */}
          {activeTab === "F1" && (
            <div className="flex flex-col justify-between flex-1 min-h-0">
              <div className="overflow-x-auto overflow-y-auto flex-1 min-h-0 border-b border-slate-200 dark:border-slate-800">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-sm">
                    <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                      <TableHead className="py-1 px-2.5 w-12 text-center">#</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[220px]">ชื่อภาษาไทย</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[200px]">ชื่อภาษาอังกฤษ</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[280px]">ที่อยู่เจ้าหนี้</TableHead>
                      <TableHead className="py-1 px-2 w-16 text-center">ประเภท</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">รหัสเจ้าหนี้</TableHead>
                      <TableHead className="py-1 px-2 w-16 text-center">สถานะ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {loadingF1 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="h-40 text-center text-slate-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                          กำลังโหลดข้อมูลเจ้าหนี้การค้า...
                        </TableCell>
                      </TableRow>
                    ) : paginatedVendors.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="h-32 text-center text-slate-400">
                          ไม่พบข้อมูลเจ้าหนี้การค้าตามเงื่อนไขที่ระบุ
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedVendors.map((v, idx) => {
                        const isSelected = criteriaVendorCode === v.vendor_code
                        return (
                          <TableRow
                            key={v.vendor_code}
                            onClick={() => {
                              setCriteriaVendorCode(v.vendor_code)
                              setCriteriaVendorName(v.thai_name || v.eng_name || "")
                            }}
                            className={cn(
                              "h-9 hover:bg-blue-50/70 dark:hover:bg-slate-800/60 cursor-pointer transition-colors divide-x divide-slate-200 dark:divide-slate-800",
                              isSelected && "bg-blue-50 dark:bg-blue-950/40 font-medium"
                            )}
                          >
                            <TableCell className="text-center font-mono text-[11px] text-slate-500">
                              {(f1Page - 1) * PAGE_SIZE + idx + 1}
                            </TableCell>
                            <TableCell className="text-slate-800 dark:text-slate-100 font-medium">
                              {v.thai_name || "-"}
                            </TableCell>
                            <TableCell className="text-slate-600 dark:text-slate-300">
                              {v.eng_name || "-"}
                            </TableCell>
                            <TableCell className="text-slate-600 dark:text-slate-400 truncate max-w-[280px]">
                              {v.full_address || "-"}
                            </TableCell>
                            <TableCell className="text-center font-mono font-semibold">
                              {v.vendor_type || "-"}
                            </TableCell>
                            <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                              {v.vendor_code}
                            </TableCell>
                            <TableCell className="text-center">
                              {v.status === "A" ? (
                                <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                                  ปกติ
                                </span>
                              ) : (
                                <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                                  ยกเลิก
                                </span>
                              )}
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* F1 Pagination */}
              <div className="px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between text-xs shrink-0">
                <span className="text-slate-500">
                  แสดง {paginatedVendors.length > 0 ? (f1Page - 1) * PAGE_SIZE + 1 : 0} ถึง {Math.min(f1Page * PAGE_SIZE, vendors.length)} จากทั้งหมด {vendors.length} ราย
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={f1Page <= 1}
                    onClick={() => setF1Page(prev => Math.max(prev - 1, 1))}
                    className="h-7 text-xs border-slate-300"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                    ก่อนหน้า
                  </Button>
                  <span className="px-2 font-mono text-slate-700 dark:text-slate-300 font-semibold">
                    หน้า {f1Page} / {totalF1Pages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={f1Page >= totalF1Pages}
                    onClick={() => setF1Page(prev => Math.min(prev + 1, totalF1Pages))}
                    className="h-7 text-xs border-slate-300"
                  >
                    ถัดไป
                    <ChevronRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* ═════════════════ F2: P.O. Outstanding (SCRDA02) ═════════════════ */}
          {activeTab === "F2" && (
            <div className="flex-1 min-h-0 flex flex-col justify-between">
              <div className="overflow-x-auto overflow-y-auto flex-1 min-h-0">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-sm">
                    <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase divide-x divide-slate-200 dark:divide-slate-700">
                      <TableHead className="py-1 px-2 w-12 text-center">#</TableHead>
                      <TableHead className="py-1 px-2 w-24 text-center">ประเภทสั่งซื้อ</TableHead>
                      <TableHead className="py-1 px-2.5 w-28 text-center">เลขที่ P.O.</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันที่ P.O.</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">รหัสเจ้าหนี้</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[160px]">เลขคัสซี / ตัวถัง</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[240px]">รหัสสินค้า - ชื่อสินค้า</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-right">จำนวนสั่ง #1</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-right">จำนวนสั่ง #2</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-right">คงเหลือ #1</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-right">คงเหลือ #2</TableHead>
                      <TableHead className="py-1 px-2.5 w-28 text-right">ราคาต่อหน่วย</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {loadingF2 ? (
                      <TableRow>
                        <TableCell colSpan={12} className="h-32 text-center text-slate-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                          กำลังโหลดข้อมูล P.O. ค้างรับ...
                        </TableCell>
                      </TableRow>
                    ) : poOutstandingList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={12} className="h-32 text-center text-slate-400">
                          ไม่พบรายการใบสั่งซื้อค้างรับตามเงื่อนไข
                        </TableCell>
                      </TableRow>
                    ) : (
                      (() => {
                        let currentGroup = 0
                        return paginatedPOOutstanding.map((it, idx) => {
                          const globalIdx = (f2Page - 1) * PAGE_SIZE + idx + 1
                          const poNoPadded = it.po_no_formatted || String(it.po_no || "").padStart(6, "0")
                          const isFirstInPO = idx === 0 || paginatedPOOutstanding[idx - 1].po_no !== it.po_no
                          if (idx > 0 && isFirstInPO) {
                            currentGroup += 1
                          }
                          const isOddGroup = currentGroup % 2 === 1
                          const groupBgClass = isOddGroup
                            ? "bg-rose-50/70 dark:bg-rose-950/30"
                            : "bg-white dark:bg-slate-900"

                          let badgeColor = "bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/40 dark:text-blue-400"
                          let docTypeName = "รถยนต์"
                          if (it.doc_code === "502") {
                            docTypeName = "ทั่วไป"
                            badgeColor = "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-400"
                          } else if (it.doc_code === "503") {
                            docTypeName = "ของแถม"
                            badgeColor = "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400"
                          } else if (it.doc_code === "504") {
                            docTypeName = "แคมเปญ"
                            badgeColor = "bg-purple-50 text-purple-700 border-purple-300 dark:bg-purple-950/40 dark:text-purple-400"
                          } else if (it.doc_code && it.doc_code !== "501") {
                            docTypeName = it.doc_code
                          }

                          return (
                            <TableRow
                              key={idx}
                              onDoubleClick={() => handleSelectPOToF3(it)}
                              title="ดับเบิลคลิกเพื่อดูสเตทเมนท์ (F3)"
                              className={`h-8 divide-x divide-slate-200 dark:divide-slate-800 font-mono transition-colors hover:bg-rose-100/60 dark:hover:bg-rose-900/30 cursor-pointer select-none ${groupBgClass} ${isFirstInPO && idx > 0 ? "border-t-2 border-slate-300 dark:border-slate-600 shadow-xs" : ""
                                }`}
                            >
                              <TableCell className="text-center text-slate-500 font-sans">{globalIdx}</TableCell>
                              <TableCell className="text-center">
                                <span className={`font-semibold px-2 py-0.5 rounded text-[11px] border ${badgeColor}`}>
                                  {docTypeName}
                                </span>
                              </TableCell>
                              <TableCell className="text-center font-bold text-blue-700 dark:text-blue-400">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleSelectPOToF3(it)
                                  }}
                                  className="underline hover:text-blue-900 dark:hover:text-blue-300 cursor-pointer"
                                  title="คลิกเพื่อดูสเตทเมนท์ใบสั่งซื้อนี้ (F3)"
                                >
                                  {poNoPadded}
                                </button>
                              </TableCell>
                              <TableCell className="text-center">{it.po_date_formatted}</TableCell>
                              <TableCell className="text-center">{it.vendor_code}</TableCell>
                              <TableCell className="text-slate-800 dark:text-slate-200 font-medium">{it.serial_no || "-"}</TableCell>
                              <TableCell className="text-slate-800 dark:text-slate-200 font-medium whitespace-nowrap">
                                {it.product_display || (it.product_name && it.product_name !== it.product_code ? `${it.product_code} - ${it.product_name}` : it.product_code)}
                              </TableCell>
                              <TableCell className="text-right">{it.po_qty1 > 0 ? it.po_qty1 : ""}</TableCell>
                              <TableCell className="text-right">{it.po_qty2 > 0 ? it.po_qty2 : ""}</TableCell>
                              <TableCell className="text-right font-bold text-blue-700 dark:text-blue-400">
                                {it.balance_qty1 !== null && it.balance_qty1 !== undefined
                                  ? (it.balance_qty1 > 0 ? it.balance_qty1 : (it.po_qty1 > 0 ? 0 : ""))
                                  : ""}
                              </TableCell>
                              <TableCell className="text-right">
                                {it.balance_qty2 !== null && it.balance_qty2 !== undefined
                                  ? (it.balance_qty2 > 0 ? it.balance_qty2 : (it.po_qty2 > 0 ? 0 : ""))
                                  : ""}
                              </TableCell>
                              <TableCell className="text-right font-semibold">{formatCurrency(it.unit_cost1)}</TableCell>
                            </TableRow>
                          )
                        })
                      })()
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* F2 Pagination — มาตรฐานขนาด 10 แถวต่อหน้า (Rule 12: PAGE_SIZE = 10) */}
              <div className="px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between text-xs shrink-0">
                <span className="text-slate-500">
                  แสดง {poOutstandingList.length > 0 ? (f2Page - 1) * PAGE_SIZE + 1 : 0} ถึง {Math.min(f2Page * PAGE_SIZE, poOutstandingList.length)} จากทั้งหมด {poOutstandingList.length} รายการ (แสดงหน้าละ 10 แถว)
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={f2Page <= 1}
                    onClick={() => setF2Page(prev => Math.max(prev - 1, 1))}
                    className="h-7 text-xs border-slate-300"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                    ก่อนหน้า
                  </Button>
                  <span className="px-2 font-mono text-slate-700 dark:text-slate-300 font-semibold">
                    หน้า {f2Page} / {totalF2Pages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={f2Page >= totalF2Pages}
                    onClick={() => setF2Page(prev => Math.min(prev + 1, totalF2Pages))}
                    className="h-7 text-xs border-slate-300"
                  >
                    ถัดไป
                    <ChevronRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* ═════════════════ F3: P.O. Statement (SCRDA03 / Image 3) ═════════════════ */}
          {activeTab === "F3" && (
            <div className="flex-1 min-h-0 flex flex-col">
              {/* Optional Active PO Filter Banner */}
              {criteriaPoNo && (
                <div className="px-3 py-1.5 bg-blue-50 dark:bg-blue-950/40 border-b border-blue-200 dark:border-blue-900 flex items-center justify-between text-xs shrink-0">
                  <div className="flex items-center gap-2 text-blue-800 dark:text-blue-300">
                    <span className="font-semibold">แสดงสเตทเมนท์เฉพาะใบสั่งซื้อเลขที่:</span>
                    <span className="font-mono font-bold bg-white dark:bg-blue-900 px-2 py-0.5 rounded border border-blue-300 text-blue-700 dark:text-blue-300">
                      {String(criteriaPoNo).padStart(6, "0")}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleBackToF2}
                    className="h-6 text-xs text-blue-700 hover:text-blue-900 hover:bg-blue-100 dark:hover:bg-blue-900 flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    กลับหน้า F2 (ดูรายการ P.O. ค้างรับ)
                  </Button>
                </div>
              )}

              <div className="overflow-x-auto overflow-y-auto flex-1 min-h-0">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-sm">
                    <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase divide-x divide-slate-200 dark:divide-slate-700">
                      <TableHead className="py-1 px-2 w-12 text-center">#</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">ประเภทเอกสาร</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">เลขที่</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันที่</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">รหัสเจ้าหนี้</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[160px]">เลขคัสซี / ตัวถัง</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[220px]">รหัสสินค้า - ชื่อสินค้า</TableHead>
                      <TableHead className="py-1 px-2 w-18 text-right">จำนวนสั่ง #1</TableHead>
                      <TableHead className="py-1 px-2 w-18 text-right">จำนวนสั่ง #2</TableHead>
                      <TableHead className="py-1 px-2 w-18 text-right">รับแล้ว #1</TableHead>
                      <TableHead className="py-1 px-2 w-18 text-right">รับแล้ว #2</TableHead>
                      <TableHead className="py-1 px-2 w-18 text-right">คงเหลือ #1</TableHead>
                      <TableHead className="py-1 px-2 w-18 text-right">คงเหลือ #2</TableHead>
                      <TableHead className="py-1 px-2.5 w-28 text-right">ราคาต่อหน่วย</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {loadingF3 ? (
                      <TableRow>
                        <TableCell colSpan={14} className="h-32 text-center text-slate-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                          กำลังโหลดข้อมูลสเตทเมนต์ใบสั่งซื้อ...
                        </TableCell>
                      </TableRow>
                    ) : poStatementList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={14} className="h-32 text-center text-slate-400">
                          ไม่พบประวัติรายการเคลื่อนไหวใบสั่งซื้อ
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedPOStatement.map((it, idx) => {
                        const globalIdx = (f3Page - 1) * PAGE_SIZE + idx + 1
                        const isRec = it.row_type === "REC"
                        const poNoPadded = it.po_no_formatted || String(it.doc_po_no || "").padStart(6, "0")
                        const pDisplay = it.product_display || (it.product_name && it.product_name !== it.product_code ? `${it.product_code} - ${it.product_name}` : it.product_code)

                        return (
                          <TableRow
                            key={idx}
                            className={cn(
                              "h-8 divide-x divide-slate-200 dark:divide-slate-800 font-mono transition-colors",
                              isRec
                                ? "bg-emerald-50/70 hover:bg-emerald-100/70 dark:bg-emerald-950/30 dark:hover:bg-emerald-950/50 text-emerald-950 dark:text-emerald-200"
                                : "hover:bg-slate-50 dark:hover:bg-slate-800/50 bg-white dark:bg-slate-900"
                            )}
                          >
                            <TableCell className="text-center text-slate-400 text-[11px] font-sans">{globalIdx}</TableCell>

                            {/* 1. ประเภทเอกสาร */}
                            <TableCell className="text-center">
                              {isRec ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-900/50 dark:text-emerald-300 shadow-xs">
                                  ใบรับ
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-300 dark:bg-blue-900/50 dark:text-blue-300 shadow-xs">
                                  ใบสั่งซื้อ
                                </span>
                              )}
                            </TableCell>

                            {/* 2. เลขที่ */}
                            <TableCell className={cn("text-center font-bold", isRec ? "text-emerald-700 dark:text-emerald-400" : "text-blue-700 dark:text-blue-400")}>
                              {poNoPadded}
                            </TableCell>

                            {/* 3. วันที่ */}
                            <TableCell className="text-center">{it.doc_date_formatted}</TableCell>

                            {/* 4. รหัสเจ้าหนี้ */}
                            <TableCell className="text-center font-medium">{it.vendor_code || criteriaVendorCode || "-"}</TableCell>

                            {/* 5. เลขคัสซี / ตัวถัง */}
                            <TableCell className="text-slate-800 dark:text-slate-200 font-medium">
                              {it.serial_no || "-"}
                            </TableCell>

                            {/* 6. รหัสสินค้า - ชื่อสินค้า */}
                            <TableCell className="text-slate-800 dark:text-slate-200 font-medium whitespace-nowrap">
                              <span className={cn(isRec ? "pl-2 flex items-center gap-1.5" : "")}>
                                {isRec && <span className="text-emerald-500 font-bold">↳</span>}
                                <span>{pDisplay}</span>
                                {isRec && it.invoice_no && (
                                  <span className="text-[10px] bg-emerald-200/80 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-300 px-1 py-0.2 rounded font-sans font-medium border border-emerald-300">
                                    ใบกำกับ: {it.invoice_no}
                                  </span>
                                )}
                              </span>
                            </TableCell>

                            {/* 7. จำนวนสั่ง #1 */}
                            <TableCell className="text-right">
                              {!isRec ? (it.order_qty !== null && it.order_qty !== undefined ? (it.order_qty > 0 ? it.order_qty : "-") : (it.qty1 > 0 ? it.qty1 : "-")) : <span className="text-slate-400 font-sans">-</span>}
                            </TableCell>

                            {/* 8. จำนวนสั่ง #2 */}
                            <TableCell className="text-right">
                              {!isRec ? (it.qty2 > 0 ? it.qty2 : "-") : <span className="text-slate-400 font-sans">-</span>}
                            </TableCell>

                            {/* 9. รับแล้ว #1 */}
                            <TableCell className="text-right font-bold text-emerald-700 dark:text-emerald-400">
                              {isRec ? (it.received_qty !== null && it.received_qty !== undefined ? it.received_qty : (it.received_qty1 || 0)) : <span className="text-slate-400 font-sans font-normal">-</span>}
                            </TableCell>

                            {/* 10. รับแล้ว #2 */}
                            <TableCell className="text-right font-bold text-emerald-700 dark:text-emerald-400">
                              {isRec ? (it.received_qty2 > 0 ? it.received_qty2 : "-") : <span className="text-slate-400 font-sans font-normal">-</span>}
                            </TableCell>

                            {/* 11. คงเหลือ #1 */}
                            <TableCell className="text-right font-bold text-blue-700 dark:text-blue-400">
                              {(it.balance_qty !== null && it.balance_qty !== undefined)
                                ? it.balance_qty
                                : (it.balance_qty1 !== null && it.balance_qty1 !== undefined ? it.balance_qty1 : <span className="text-slate-400 font-sans font-normal">-</span>)}
                            </TableCell>

                            {/* 12. คงเหลือ #2 */}
                            <TableCell className="text-right font-bold text-blue-700 dark:text-blue-400">
                              {(it.balance_qty2 !== null && it.balance_qty2 !== undefined && it.balance_qty2 > 0)
                                ? it.balance_qty2
                                : <span className="text-slate-400 font-sans font-normal">-</span>}
                            </TableCell>

                            {/* 13. ราคาต่อหน่วย */}
                            <TableCell className="text-right font-semibold text-slate-800 dark:text-slate-200">
                              {formatCurrency(it.unit_price || 0)}
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* F3 Pagination — มาตรฐานขนาด 10 แถวต่อหน้า (Rule 12: PAGE_SIZE = 10) */}
              <div className="px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between text-xs shrink-0">
                <span className="text-slate-500">
                  แสดง {poStatementList.length > 0 ? (f3Page - 1) * PAGE_SIZE + 1 : 0} ถึง {Math.min(f3Page * PAGE_SIZE, poStatementList.length)} จากทั้งหมด {poStatementList.length} รายการ (แสดงหน้าละ 10 แถว)
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    onClick={handleBackToF2}
                    className="h-7 text-xs bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-medium flex items-center gap-1 shadow-sm mr-2 cursor-pointer"
                    title="กลับไปยังหน้ารายการ P.O. ค้างรับ (F2)"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>กลับหน้า F2</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={f3Page <= 1}
                    onClick={() => setF3Page(prev => Math.max(prev - 1, 1))}
                    className="h-7 text-xs border-slate-300"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                    ก่อนหน้า
                  </Button>
                  <span className="px-2 font-mono text-slate-700 dark:text-slate-300 font-semibold">
                    หน้า {f3Page} / {totalF3Pages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={f3Page >= totalF3Pages}
                    onClick={() => setF3Page(prev => Math.min(prev + 1, totalF3Pages))}
                    className="h-7 text-xs border-slate-300"
                  >
                    ถัดไป
                    <ChevronRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* ═════════════════ F4: PO Statement by Style / Chassis Balance (SCRDA07) ═════════════════ */}
          {activeTab === "F4" && (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="overflow-x-auto overflow-y-auto flex-1 min-h-0">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-sm">
                    <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase divide-x divide-slate-200 dark:divide-slate-700">
                      <TableHead className="py-1 px-2 w-12 text-center">#</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-center">สมุดบัญชี</TableHead>
                      <TableHead className="py-1 px-2 w-16 text-center">ประเภท</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">เลขที่ P.O.</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันที่</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">รหัสเจ้าหนี้</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[160px]">รหัสสินค้า</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-right">จำนวนสั่ง #1</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-right">จำนวนสั่ง #2</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-right">คงเหลือ #1</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-right">คงเหลือ #2</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {loadingF4 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-violet-600" />
                          กำลังค้นหายอดคงเหลือตามคัสซี...
                        </TableCell>
                      </TableRow>
                    ) : paginatedPOChassisBalance.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                          {criteriaFrame ? `ไม่พบข้อมูลสำหรับเลขคัสซี ${criteriaFrame}` : "กรุณากรอกเลขคัสซี (Frame No.) ในแถบค้นหาด้านบนเพื่อดูข้อมูล"}
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedPOChassisBalance.map((it, idx) => {
                        const globalIdx = (f4Page - 1) * PAGE_SIZE + idx + 1
                        return (
                          <TableRow key={idx} className="h-8 hover:bg-slate-50 dark:hover:bg-slate-800/50 divide-x divide-slate-200 dark:divide-slate-800 font-mono">
                            <TableCell className="text-center text-slate-500">{globalIdx}</TableCell>
                            <TableCell className="text-center font-bold">{it.account_type}</TableCell>
                            <TableCell className="text-center font-bold text-violet-700">{it.doc_code}</TableCell>
                            <TableCell className="text-center font-bold">{String(it.doc_po_no || "").padStart(6, "0")}</TableCell>
                            <TableCell className="text-center">{it.doc_date_formatted}</TableCell>
                            <TableCell className="text-center">{it.vendor_code}</TableCell>
                            <TableCell className="text-slate-800 dark:text-slate-200">{it.product_code}</TableCell>
                            <TableCell className="text-right">{it.po_qty1}</TableCell>
                            <TableCell className="text-right">{it.po_qty2}</TableCell>
                            <TableCell className="text-right font-bold text-blue-700 dark:text-blue-400">{it.balance_qty1}</TableCell>
                            <TableCell className="text-right">{it.balance_qty2}</TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* F4 Pagination — มาตรฐานขนาด 10 แถวต่อหน้า (Rule 12: PAGE_SIZE = 10) */}
              <div className="px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between text-xs shrink-0">
                <span className="text-slate-500">
                  แสดง {poChassisBalanceList.length > 0 ? (f4Page - 1) * PAGE_SIZE + 1 : 0} ถึง {Math.min(f4Page * PAGE_SIZE, poChassisBalanceList.length)} จากทั้งหมด {poChassisBalanceList.length} รายการ (แสดงหน้าละ 10 แถว)
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={f4Page <= 1}
                    onClick={() => setF4Page(prev => Math.max(prev - 1, 1))}
                    className="h-7 text-xs border-slate-300"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                    ก่อนหน้า
                  </Button>
                  <span className="px-2 font-mono text-slate-700 dark:text-slate-300 font-semibold">
                    หน้า {f4Page} / {totalF4Pages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={f4Page >= totalF4Pages}
                    onClick={() => setF4Page(prev => Math.min(prev + 1, totalF4Pages))}
                    className="h-7 text-xs border-slate-300"
                  >
                    ถัดไป
                    <ChevronRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* ═════════════════ F5: A/P Fix Information (SCRN02) ═════════════════ */}
          {activeTab === "F5" && (
            <div className="flex-1 min-h-0 overflow-y-auto p-4 max-w-4xl mx-auto w-full space-y-4">

              {loadingF5 ? (
                <div className="py-20 text-center text-slate-400">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                  กำลังโหลดข้อมูลหลักเจ้าหนี้...
                </div>
              ) : !profileData ? (
                <div className="py-16 text-center text-slate-400">
                  <AlertCircle className="w-8 h-8 mx-auto mb-2 text-amber-500 opacity-60" />
                  <p>ไม่พบข้อมูลเจ้าหนี้ หรือยังไม่ได้ระบุรหัสเจ้าหนี้ในแถบค้นหา</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleOpenVendorLookup}
                    className="mt-3 text-xs"
                  >
                    คลิกเพื่อค้นหารหัสเจ้าหนี้ (F2)
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded border border-slate-200 dark:border-slate-700 space-y-3">
                    <h4 className="font-bold text-blue-700 dark:text-blue-400 text-xs border-b border-slate-200 dark:border-slate-700 pb-1.5">
                      ข้อมูลชื่อและที่อยู่ติดต่อ
                    </h4>
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 font-medium">รหัสเจ้าหนี้ (Vendor Code):</span>
                        <span className="font-mono font-bold text-red-700 dark:text-red-400 text-sm">
                          {profileData.vendor_code}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 font-medium">สถานะบันทึก (Activity):</span>
                        {profileData.status === "A" ? (
                          <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                            ปกติ
                          </span>
                        ) : (
                          <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                            ยกเลิก
                          </span>
                        )}
                      </div>
                      <div className="flex justify-between items-start">
                        <span className="text-slate-500 font-medium">ชื่อภาษาไทย:</span>
                        <span className="font-bold text-slate-800 dark:text-slate-100 text-right max-w-[240px]">
                          {profileData.thai_name || "-"}
                        </span>
                      </div>
                      <div className="flex justify-between items-start">
                        <span className="text-slate-500 font-medium">ชื่อภาษาอังกฤษ:</span>
                        <span className="font-medium text-slate-700 dark:text-slate-300 text-right max-w-[240px]">
                          {profileData.eng_name || "-"}
                        </span>
                      </div>
                      <div className="flex justify-between items-start pt-1 border-t border-slate-200 dark:border-slate-700">
                        <span className="text-slate-500 font-medium">ที่อยู่:</span>
                        <span className="text-slate-700 dark:text-slate-300 text-right max-w-[240px] leading-relaxed">
                          {[profileData.address1, profileData.address2, profileData.address3].filter(Boolean).join(" ") || "-"}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 font-medium">รหัสไปรษณีย์:</span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                          {profileData.zip_code || "-"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded border border-slate-200 dark:border-slate-700 space-y-3">
                    <h4 className="font-bold text-blue-700 dark:text-blue-400 text-xs border-b border-slate-200 dark:border-slate-700 pb-1.5">
                      ข้อมูลพื้นที่และการค้า
                    </h4>
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 font-medium">รหัสเขต (Region Code):</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {profileData.region_code} {profileData.region_name && `(${profileData.region_name})`}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 font-medium">รหัสพื้นที่ (Area Code):</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {profileData.area_code} {profileData.area_name && `(${profileData.area_name})`}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 font-medium">รหัสพื้นที่ย่อย (Sub-Area):</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {profileData.sub_area_code || "-"}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 font-medium">อำเภอ/จังหวัด:</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {profileData.amphur_code || "-"}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 font-medium">ประเภทเจ้าหนี้ (Vendor Type):</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {profileData.vendor_type} {profileData.vendor_type_name && `(${profileData.vendor_type_name})`}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 font-medium">ผู้ติดต่อ (Contact Person):</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {profileData.contact_person || "-"}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 font-medium">ประเภทการสั่งซื้อ (Order Type):</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {profileData.order_type} {profileData.order_type_desc && `(${profileData.order_type_desc})`}
                        </span>
                      </div>
                      <div className="flex justify-between items-center pt-1 border-t border-slate-200 dark:border-slate-700">
                        <span className="text-slate-500 font-medium">วันที่เริ่มติดต่อ:</span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                          {profileData.start_date_formatted || "-"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ═════════════════ F6: A/P Outstanding (SCRDA04) ═════════════════ */}
          {activeTab === "F6" && (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="overflow-x-auto overflow-y-auto flex-1 min-h-0">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-sm">
                    <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase divide-x divide-slate-200 dark:divide-slate-700">
                      <TableHead className="py-1 px-2 w-12 text-center">#</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-center">รหัสเอกสาร</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[140px]">เลขที่ใบกำกับภาษี</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันที่เอกสาร</TableHead>
                      <TableHead className="py-1 px-2.5 w-28 text-center">แผนก</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันครบกำหนด</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-center">ประเภท</TableHead>
                      <TableHead className="py-1 px-2.5 w-28 text-center">เลขที่ใบรับ</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันที่</TableHead>
                      <TableHead className="py-1 px-2.5 w-28 text-right">ยอดหนี้</TableHead>
                      <TableHead className="py-1 px-2.5 w-28 text-right">ยอดคงค้าง</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {loadingF6 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                          กำลังโหลดยอดหนี้คงค้าง...
                        </TableCell>
                      </TableRow>
                    ) : paginatedOutstanding.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                          ไม่พบยอดหนี้คงค้างสำหรับเจ้าหนี้ {criteriaVendorCode} ({filterReceiptStatus === "OUTSTANDING" ? "สถานะ: ค้างชำระ" : filterReceiptStatus === "RECEIVED" ? "สถานะ: ชำระแล้ว" : "สถานะ: ทั้งหมด"})
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedOutstanding.map((it, idx) => {
                        const globalIdx = (f6Page - 1) * PAGE_SIZE + idx + 1
                        return (
                          <TableRow key={idx} className="h-8 hover:bg-slate-50 dark:hover:bg-slate-800/50 divide-x divide-slate-200 dark:divide-slate-800 font-mono">
                            <TableCell className="text-center text-slate-500">{globalIdx}</TableCell>
                            <TableCell className="text-center font-bold text-slate-900 dark:text-slate-100">{it.doc_code_abbr || it.doc_code}</TableCell>
                            <TableCell className="font-bold text-slate-800 dark:text-slate-100">
                              <button
                                type="button"
                                onClick={() => handleDrilldownToStatement(it.doc_no)}
                                className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 hover:underline font-bold font-mono text-left cursor-pointer transition-colors"
                                title={`คลิกเพื่อดูสเตทเมนต์ (F7) สำหรับใบกำกับภาษี ${it.doc_no}`}
                              >
                                {it.doc_no}
                              </button>
                            </TableCell>
                            <TableCell className="text-center">{it.doc_date_formatted}</TableCell>
                            <TableCell className="text-center font-medium text-slate-700 dark:text-slate-300">
                              {it.dept_name ? `${it.dept_code} ${it.dept_name}` : (it.dept_code || "-")}
                            </TableCell>
                            <TableCell className="text-center font-medium text-slate-600 dark:text-slate-300">{it.doc_due_date_formatted || "-"}</TableCell>
                            <TableCell className="text-center font-bold text-blue-700 dark:text-blue-400">{it.receipt_type || "-"}</TableCell>
                            <TableCell className="text-center font-bold text-blue-700 dark:text-blue-400">{it.receipt_no ? String(it.receipt_no).replace(/^\(/, "") : "-"}</TableCell>
                            <TableCell className="text-center font-medium text-blue-700 dark:text-blue-400">{it.receipt_date_formatted || "-"}</TableCell>
                            <TableCell className="text-right">{formatCurrency(it.doc_amount)}</TableCell>
                            <TableCell className={`text-right font-bold ${it.balance_amount > 0 ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                              {formatCurrency(it.balance_amount)}
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                  <TableFooter className="sticky bottom-0 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 font-mono font-bold text-xs">
                    <TableRow>
                      <TableCell colSpan={10} className="text-right pr-4 font-sans text-slate-700 dark:text-slate-300">
                        ยอดคงค้างรวมทั้งหมด:
                      </TableCell>
                      <TableCell className="text-right font-bold text-red-600 dark:text-red-400">
                        {formatCurrency(outstandingTotal)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </div>

              {/* F6 Pagination — มาตรฐานขนาด 10 แถวต่อหน้า (Rule 12: PAGE_SIZE = 10) */}
              <div className="px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between text-xs shrink-0">
                <span className="text-slate-500">
                  แสดง {outstandingList.length > 0 ? (f6Page - 1) * PAGE_SIZE + 1 : 0} ถึง {Math.min(f6Page * PAGE_SIZE, outstandingList.length)} จากทั้งหมด {outstandingList.length} รายการ (แสดงหน้าละ 10 แถว)
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={f6Page <= 1}
                    onClick={() => setF6Page(prev => Math.max(prev - 1, 1))}
                    className="h-7 text-xs border-slate-300"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                    ก่อนหน้า
                  </Button>
                  <span className="px-2 font-mono text-slate-700 dark:text-slate-300 font-semibold">
                    หน้า {f6Page} / {totalF6Pages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={f6Page >= totalF6Pages}
                    onClick={() => setF6Page(prev => Math.min(prev + 1, totalF6Pages))}
                    className="h-7 text-xs border-slate-300"
                  >
                    ถัดไป
                    <ChevronRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* ═════════════════ F7: A/P Statement (SCRDA05) ═════════════════ */}
          {activeTab === "F7" && (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="overflow-x-auto overflow-y-auto flex-1 min-h-0">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-sm">
                    <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase divide-x divide-slate-200 dark:divide-slate-700">
                      <TableHead className="py-1 px-2 w-12 text-center">#</TableHead>
                      <TableHead className="py-1 px-2 w-16 text-center">ประเภท</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[140px] text-center">เลขที่เอกสาร</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันที่เอกสาร</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">อนุมัติจ่าย</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันที่</TableHead>
                      <TableHead className="py-1 px-2.5 w-28 text-center">แผนก</TableHead>
                      <TableHead className="py-1 px-2 w-16 text-center">ธนาคาร</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">เลขที่เช็ค</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันที่เช็ค</TableHead>
                      <TableHead className="py-1 px-2.5 w-28 text-right">ยอดเงิน</TableHead>
                      <TableHead className="py-1 px-2.5 w-28 text-right">รับ/จ่าย</TableHead>
                      <TableHead className="py-1 px-2.5 w-28 text-right">ยอดคงเหลือ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {loadingF7 ? (
                      <TableRow>
                        <TableCell colSpan={13} className="h-32 text-center text-slate-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600" />
                          กำลังโหลดสเตทเมนต์บัญชีเจ้าหนี้...
                        </TableCell>
                      </TableRow>
                    ) : paginatedStatement.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={13} className="h-32 text-center text-slate-400">
                          {statementList.length === 0
                            ? `ไม่พบประวัติความเคลื่อนไหวบัญชีสำหรับเจ้าหนี้ ${criteriaVendorCode}`
                            : "ไม่พบข้อมูลในหน้านี้"}
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedStatement.map((it, idx) => {
                        const globalIdx = (f7Page - 1) * PAGE_SIZE + idx + 1
                        const isPay = it.doc_code === "PAY"
                        return (
                          <TableRow
                            key={idx}
                            className={cn(
                              "h-8 hover:bg-slate-50 dark:hover:bg-slate-800/50 divide-x divide-slate-200 dark:divide-slate-800 font-mono transition-colors",
                              isPay && "bg-blue-50/40 dark:bg-blue-950/20"
                            )}
                          >
                            <TableCell className="text-center text-slate-500">{globalIdx}</TableCell>
                            <TableCell className={cn("text-center font-bold", isPay ? "text-blue-700 dark:text-blue-400" : "text-emerald-700 dark:text-emerald-400")}>
                              {it.doc_code}
                            </TableCell>
                            <TableCell className={cn("font-bold text-center", isPay ? "text-blue-800 dark:text-blue-300" : "text-slate-800 dark:text-slate-100")}>
                              {formatDocNo(it.doc_no)}
                            </TableCell>
                            <TableCell className="text-center text-slate-600 dark:text-slate-400">{it.doc_date_formatted}</TableCell>
                            <TableCell className="text-center font-mono font-semibold text-blue-700 dark:text-blue-400">
                              {isPay ? (it.approval_no || "-") : ""}
                            </TableCell>
                            <TableCell className="text-center text-slate-600 dark:text-slate-400">
                              {isPay ? (it.approval_date_formatted || "-") : ""}
                            </TableCell>
                            <TableCell className="text-center font-medium text-slate-700 dark:text-slate-300">
                              {it.dept_name ? `${it.dept_code} ${it.dept_name}` : (it.dept_code || "-")}
                            </TableCell>
                            <TableCell className="text-center font-semibold text-slate-700 dark:text-slate-300">
                              {isPay ? (it.bank_code || "-") : ""}
                            </TableCell>
                            <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300">
                              {isPay ? (it.cheque_no || "-") : ""}
                            </TableCell>
                            <TableCell className="text-center text-slate-600 dark:text-slate-400">
                              {isPay ? (it.cheque_due_date_formatted || "-") : ""}
                            </TableCell>
                            <TableCell className="text-right font-semibold text-slate-800 dark:text-slate-100">
                              {it.doc_amount != null ? formatCurrency(it.doc_amount) : ""}
                            </TableCell>
                            <TableCell className={cn(
                              "text-right font-semibold",
                              it.is_debit_note
                                ? "text-amber-600 dark:text-amber-400 font-bold"
                                : it.paid_amount != null
                                  ? "text-blue-700 dark:text-blue-400"
                                  : ""
                            )}>
                              {it.paid_amount != null ? (
                                it.is_debit_note
                                  ? `+${formatCurrency(it.paid_amount)}`
                                  : formatCurrency(it.paid_amount)
                              ) : ""}
                            </TableCell>
                            <TableCell className={cn("text-right font-semibold", it.balance_amount === 0 ? "text-emerald-600 dark:text-emerald-400 font-bold" : "text-slate-800 dark:text-slate-100")}>
                              {it.balance_amount != null ? formatCurrency(it.balance_amount) : ""}
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                  <TableFooter className="sticky bottom-0 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 font-mono font-bold text-xs">
                    <TableRow className="divide-x divide-slate-200 dark:divide-slate-700">
                      <TableCell colSpan={10} className="text-right pr-4 font-sans text-slate-700 dark:text-slate-300">
                        ยอดรวมทั้งหมด:
                      </TableCell>
                      <TableCell className="text-right font-bold text-slate-800 dark:text-slate-100">
                        {formatCurrency(statementTotals.totalDocAmount)}
                      </TableCell>
                      <TableCell className="text-right font-bold text-blue-700 dark:text-blue-400">
                        {formatCurrency(statementTotals.totalPaidAmount)}
                      </TableCell>
                      <TableCell className={cn(
                        "text-right font-bold",
                        statementTotals.totalBalanceAmount > 0
                          ? "text-red-600 dark:text-red-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      )}>
                        {formatCurrency(statementTotals.totalBalanceAmount)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </div>

              {/* F7 Pagination — มาตรฐานขนาด 10 แถวต่อหน้า (Rule 12: PAGE_SIZE = 10) */}
              <div className="px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between text-xs shrink-0">
                <span className="text-slate-500">
                  แสดง {statementList.length > 0 ? (f7Page - 1) * PAGE_SIZE + 1 : 0} ถึง {Math.min(f7Page * PAGE_SIZE, statementList.length)} จากทั้งหมด {statementList.length} รายการ (แสดงหน้าละ 10 แถว)
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    onClick={handleBackToF6}
                    className="h-7 text-xs bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-medium flex items-center gap-1 shadow-sm mr-2 cursor-pointer"
                    title="กลับไปยังหน้ารายการหนี้คงค้าง (F6)"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>กลับหน้า F6</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={f7Page <= 1}
                    onClick={() => setF7Page(prev => Math.max(prev - 1, 1))}
                    className="h-7 text-xs border-slate-300"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                    ก่อนหน้า
                  </Button>
                  <span className="px-2 font-mono text-slate-700 dark:text-slate-300 font-semibold">
                    หน้า {f7Page} / {totalF7Pages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={f7Page >= totalF7Pages}
                    onClick={() => setF7Page(prev => Math.min(prev + 1, totalF7Pages))}
                    className="h-7 text-xs border-slate-300"
                  >
                    ถัดไป
                    <ChevronRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* ═════════════════ F8: A/P Summary (SCRN03) ═════════════════ */}
          {activeTab === "F8" && (
            <div className="flex-1 min-h-0 overflow-y-auto p-4 max-w-4xl mx-auto w-full space-y-4">

              {loadingF8 ? (
                <div className="py-20 text-center text-slate-400">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                  กำลังโหลดข้อมูลสรุปยอดบัญชี...
                </div>
              ) : !summaryData ? (
                <div className="py-16 text-center text-slate-400">
                  ไม่พบข้อมูลสรุปยอดบัญชีสำหรับเจ้าหนี้ {criteriaVendorCode}
                </div>
              ) : (
                <div className="space-y-4 text-xs">
                  {/* Total Balance Hero Banner */}
                  <div className="bg-gradient-to-r from-blue-900 to-indigo-900 text-white p-4 rounded-lg shadow flex items-center justify-between">
                    <div>
                      <span className="text-blue-200 text-xs font-semibold">ยอดหนี้คงเหลือสุทธิ (Total A/P Balance)</span>
                      <div className="text-2xl font-bold font-mono mt-0.5">
                        {formatCurrency(summaryData.total_balance)}
                      </div>
                    </div>
                    <div className="text-right text-[11px] text-blue-200">
                      <div>สมุดบัญชี: <strong className="text-white font-mono">{criteriaAccountType || "ทั้งหมด (ALL)"}</strong></div>
                      <div>สาขา: <strong className="text-white font-mono">{criteriaBranch}</strong></div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Section 1: Monthly Transactions (MTD) */}
                    <div className="bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded border border-slate-200 dark:border-slate-700 space-y-2">
                      <h4 className="font-bold text-blue-700 dark:text-blue-400 text-xs border-b border-slate-200 dark:border-slate-700 pb-1 flex items-center justify-between">
                        <span>ยอดประจำเดือน (M.T.D. Transactions)</span>
                        <span className="text-[10px] text-slate-400">iszdta.BIKYM3</span>
                      </h4>
                      <div className="space-y-1.5 font-mono text-xs">
                        <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-600 dark:text-slate-400 font-sans">ยอดยกมาใบสำคัญรับ (Balance Forward):</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">{formatCurrency(summaryData.balance_forward)}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-600 dark:text-slate-400 font-sans">รับของประจำเดือน (M.T.D. Receipt Voucher):</span>
                          <span className="font-bold text-emerald-600">{formatCurrency(summaryData.mtd_receipt_voucher)}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-600 dark:text-slate-400 font-sans">จ่ายเงินประจำเดือน (M.T.D. Payment):</span>
                          <span className="font-bold text-blue-600">{formatCurrency(summaryData.mtd_payment)}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-600 dark:text-slate-400 font-sans">ใบเพิ่มหนี้ประจำเดือน (M.T.D. Debit Note):</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">{formatCurrency(summaryData.mtd_debit_note)}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-600 dark:text-slate-400 font-sans">ใบลดหนี้ประจำเดือน (M.T.D. Credit Note):</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">{formatCurrency(summaryData.mtd_credit_note)}</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="text-slate-600 dark:text-slate-400 font-sans">ปรับปรุงประจำเดือน (M.T.D. Adjustment):</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">{formatCurrency(summaryData.mtd_adjustment)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Section 2: Cheques & Advances & YTD */}
                    <div className="bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded border border-slate-200 dark:border-slate-700 space-y-2">
                      <h4 className="font-bold text-blue-700 dark:text-blue-400 text-xs border-b border-slate-200 dark:border-slate-700 pb-1 flex items-center justify-between">
                        <span>เช็ค ยอดล่วงหน้า และสะสมทั้งปี (Y.T.D.)</span>
                        <span className="text-[10px] text-slate-400">SCRN03</span>
                      </h4>
                      <div className="space-y-1.5 font-mono text-xs">
                        <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-600 dark:text-slate-400 font-sans">เช็ครอตัดบัญชี (Post Date Cheque Balance):</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">{formatCurrency(summaryData.post_date_cheque_bal)}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-600 dark:text-slate-400 font-sans">เช็ครอเคลียร์ (Unclear Cheque Balance):</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">{formatCurrency(summaryData.unclear_cheque_bal)}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-600 dark:text-slate-400 font-sans">เช็คคืน (Cheque Return Balance):</span>
                          <span className="font-semibold text-rose-600">{formatCurrency(summaryData.cheque_return_bal)}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-600 dark:text-slate-400 font-sans">จ่ายเงินล่วงหน้า (Advance Payment):</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">{formatCurrency(summaryData.advance_payment_bal)}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-600 dark:text-slate-400 font-sans">สั่งซื้อสะสมทั้งปี (Y.T.D. Purchasing Order):</span>
                          <span className="font-bold text-indigo-600">{formatCurrency(summaryData.ytd_po)}</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="text-slate-600 dark:text-slate-400 font-sans">จ่ายเงินสะสมทั้งปี (Y.T.D. Payment):</span>
                          <span className="font-bold text-blue-600">{formatCurrency(summaryData.ytd_payment)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ═════════════════ F9: Age By Vendor (SCRN04 / Image 2) ═════════════════ */}
          {activeTab === "F9" && (
            <div className="flex-1 min-h-0 flex flex-col p-3">
              {loadingF9 ? (
                <div className="py-20 text-center text-slate-400">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-pink-600" />
                  กำลังคำนวณการวิเคราะห์อายุหนี้...
                </div>
              ) : !agingData ? (
                <div className="py-16 text-center text-slate-400">
                  ไม่พบข้อมูลวิเคราะห์อายุหนี้สำหรับเจ้าหนี้ {criteriaVendorCode}
                </div>
              ) : (
                <div className="flex-1 min-h-0 flex flex-col">
                  {/* AS/400 Style Aging Table matching Image 2 */}
                  <div className="overflow-x-auto overflow-y-auto flex-1 min-h-0 border-2 border-slate-300 dark:border-slate-700 rounded-lg shadow-inner">
                    <table className="w-full text-xs text-left border-collapse font-mono">
                      <thead className="sticky top-0 z-10 bg-slate-800 text-white shadow-sm">
                        <tr className="bg-slate-800 text-white border-b border-slate-700 text-center h-9">
                          <th className="py-1 px-3 text-left w-36 font-sans">หมวดรายการ</th>
                          <th className="py-1 px-2 w-36 font-sans whitespace-nowrap">ช่วงอายุ (วัน)</th>
                          <th className="py-1 px-3 text-right font-sans text-emerald-400">ยังไม่ถึงกำหนด (Not Yet Due)</th>
                          <th className="py-1 px-3 text-right font-sans text-red-400">เกินกำหนดชำระ (Over Due)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {/* Tax Invoice Rows */}
                        <tr className="bg-slate-50 dark:bg-slate-900/60 font-medium">
                          <td rowSpan={5} className="py-2 px-3 align-top font-bold text-slate-900 dark:text-slate-100 font-sans border-r border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/80">
                            ใบกำกับภาษี<br />(Tax Invoice)
                          </td>
                          <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-300 font-bold">{agingBucketLabels[0]}</td>
                          <td className="py-1.5 px-3 text-right text-slate-800 dark:text-slate-200 font-semibold">{formatCurrency(agingData.receipt_voucher.not_yet_due[0])}</td>
                          <td className="py-1.5 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.receipt_voucher.over_due[0])}</td>
                        </tr>
                        <tr className="hover:bg-slate-50/80">
                          <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-300 font-bold">{agingBucketLabels[1]}</td>
                          <td className="py-1.5 px-3 text-right text-slate-800 dark:text-slate-200 font-semibold">{formatCurrency(agingData.receipt_voucher.not_yet_due[1])}</td>
                          <td className="py-1.5 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.receipt_voucher.over_due[1])}</td>
                        </tr>
                        <tr className="hover:bg-slate-50/80">
                          <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-300 font-bold">{agingBucketLabels[2]}</td>
                          <td className="py-1.5 px-3 text-right text-slate-800 dark:text-slate-200 font-semibold">{formatCurrency(agingData.receipt_voucher.not_yet_due[2])}</td>
                          <td className="py-1.5 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.receipt_voucher.over_due[2])}</td>
                        </tr>
                        <tr className="hover:bg-slate-50/80">
                          <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-300 font-bold">{agingBucketLabels[3]}</td>
                          <td className="py-1.5 px-3 text-right text-slate-800 dark:text-slate-200 font-semibold">{formatCurrency(agingData.receipt_voucher.not_yet_due[3])}</td>
                          <td className="py-1.5 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.receipt_voucher.over_due[3])}</td>
                        </tr>
                        <tr className="bg-amber-50 dark:bg-amber-950/30 font-bold border-b-2 border-slate-300 dark:border-slate-700">
                          <td className="py-2 px-2 text-center font-sans text-slate-800 dark:text-slate-200 whitespace-nowrap">รวม (Total)</td>
                          <td className="py-2 px-3 text-right text-emerald-700 dark:text-emerald-400">{formatCurrency(agingData.receipt_voucher.total_not_yet_due)}</td>
                          <td className="py-2 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.receipt_voucher.total_over_due)}</td>
                        </tr>

                        {/* Cheque Rows */}
                        <tr className="bg-slate-50 dark:bg-slate-900/60 font-medium">
                          <td rowSpan={5} className="py-2 px-3 align-top font-bold text-slate-900 dark:text-slate-100 font-sans border-r border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/80">
                            เช็คจ่าย<br />(Cheque)
                          </td>
                          <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-300 font-bold">{agingBucketLabels[0]}</td>
                          <td className="py-1.5 px-3 text-right text-slate-800 dark:text-slate-200 font-semibold">{formatCurrency(agingData.cheque.not_yet_due[0])}</td>
                          <td className="py-1.5 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.cheque.over_due[0])}</td>
                        </tr>
                        <tr className="hover:bg-slate-50/80">
                          <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-300 font-bold">{agingBucketLabels[1]}</td>
                          <td className="py-1.5 px-3 text-right text-slate-800 dark:text-slate-200 font-semibold">{formatCurrency(agingData.cheque.not_yet_due[1])}</td>
                          <td className="py-1.5 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.cheque.over_due[1])}</td>
                        </tr>
                        <tr className="hover:bg-slate-50/80">
                          <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-300 font-bold">{agingBucketLabels[2]}</td>
                          <td className="py-1.5 px-3 text-right text-slate-800 dark:text-slate-200 font-semibold">{formatCurrency(agingData.cheque.not_yet_due[2])}</td>
                          <td className="py-1.5 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.cheque.over_due[2])}</td>
                        </tr>
                        <tr className="hover:bg-slate-50/80">
                          <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-300 font-bold">{agingBucketLabels[3]}</td>
                          <td className="py-1.5 px-3 text-right text-slate-800 dark:text-slate-200 font-semibold">{formatCurrency(agingData.cheque.not_yet_due[3])}</td>
                          <td className="py-1.5 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.cheque.over_due[3])}</td>
                        </tr>
                        <tr className="bg-amber-50 dark:bg-amber-950/30 font-bold">
                          <td className="py-2 px-2 text-center font-sans text-slate-800 dark:text-slate-200 whitespace-nowrap">รวม (Total)</td>
                          <td className="py-2 px-3 text-right text-emerald-700 dark:text-emerald-400">{formatCurrency(agingData.cheque.total_not_yet_due)}</td>
                          <td className="py-2 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.cheque.total_over_due)}</td>
                        </tr>
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-900 text-white font-bold h-10 border-t-2 border-slate-700">
                          <td colSpan={2} className="py-2 px-3 font-sans text-right">
                            ยอดรวมทั้งสิ้น (Grand Total):
                          </td>
                          <td className="py-2 px-3 text-right text-emerald-400 font-mono text-sm">
                            {formatCurrency(agingData.receipt_voucher.total_not_yet_due + agingData.cheque.total_not_yet_due)}
                          </td>
                          <td className="py-2 px-3 text-right text-red-400 font-mono text-sm font-bold">
                            {formatCurrency(agingData.receipt_voucher.total_over_due + agingData.cheque.total_over_due)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ═════════════════ F10: PO By Serial Amount & Cost (SCRDA08 / Image 5) ═════════════════ */}
          {activeTab === "F10" && (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="overflow-x-auto overflow-y-auto flex-1 min-h-0">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-sm">
                    <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase divide-x divide-slate-200 dark:divide-slate-700">
                      <TableHead className="py-1 px-2 w-12 text-center">#</TableHead>
                      <TableHead className="py-1 px-2 w-16 text-center">ประเภท</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">เลขที่ P.O.</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันที่</TableHead>
                      <TableHead className="py-1 px-3 min-w-[200px]">ชื่อสินค้า / รายการ</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-right">จำนวนสั่ง #1</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-right">จำนวนสั่ง #2</TableHead>
                      <TableHead className="py-1 px-2.5 w-28 text-right">ราคาต่อหน่วย (Cost)</TableHead>
                      <TableHead className="py-1 px-3 w-32 text-right">ยอดเงิน (Amount)</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-right">คงเหลือ #1</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-right">คงเหลือ #2</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {loadingF10 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-pink-600" />
                          กำลังค้นหายอดเงินและต้นทุนตามคัสซี...
                        </TableCell>
                      </TableRow>
                    ) : paginatedPOChassisAmount.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                          {criteriaFrame ? `ไม่พบข้อมูลสำหรับเลขคัสซี ${criteriaFrame}` : "กรุณากรอกเลขคัสซี (Frame No.) ในแถบค้นหาด้านบนเพื่อดูข้อมูล"}
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedPOChassisAmount.map((it, idx) => {
                        const globalIdx = (f10Page - 1) * PAGE_SIZE + idx + 1
                        return (
                          <TableRow key={idx} className="h-8 hover:bg-slate-50 dark:hover:bg-slate-800/50 divide-x divide-slate-200 dark:divide-slate-800 font-mono">
                            <TableCell className="text-center text-slate-500">{globalIdx}</TableCell>
                            <TableCell className="text-center font-bold text-pink-700">{it.doc_code}</TableCell>
                            <TableCell className="text-center font-bold">{String(it.doc_po_no || "").padStart(6, "0")}</TableCell>
                            <TableCell className="text-center">{it.doc_date_formatted}</TableCell>
                            <TableCell className="font-sans text-slate-800 dark:text-slate-100 font-medium">{it.product_name}</TableCell>
                            <TableCell className="text-right">{it.po_qty1}</TableCell>
                            <TableCell className="text-right">{it.po_qty2}</TableCell>
                            <TableCell className="text-right">{formatCurrency(it.unit_cost)}</TableCell>
                            <TableCell className="text-right font-bold text-slate-900 dark:text-slate-50">{formatCurrency(it.amount)}</TableCell>
                            <TableCell className="text-right font-bold text-blue-700 dark:text-blue-400">{it.balance_qty1}</TableCell>
                            <TableCell className="text-right">{it.balance_qty2}</TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                  <TableFooter className="sticky bottom-0 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 font-mono font-bold text-xs">
                    <TableRow>
                      <TableCell colSpan={8} className="text-right pr-4 font-sans text-slate-700 dark:text-slate-300">
                        ยอดเงินรวมทั้งหมด:
                      </TableCell>
                      <TableCell className="text-right font-bold text-slate-900 dark:text-slate-100">
                        {formatCurrency(poChassisTotalAmount)}
                      </TableCell>
                      <TableCell colSpan={2} />
                    </TableRow>
                  </TableFooter>
                </Table>
              </div>

              {/* F10 Pagination — มาตรฐานขนาด 10 แถวต่อหน้า (Rule 12: PAGE_SIZE = 10) */}
              <div className="px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between text-xs shrink-0">
                <span className="text-slate-500">
                  แสดง {poChassisAmountList.length > 0 ? (f10Page - 1) * PAGE_SIZE + 1 : 0} ถึง {Math.min(f10Page * PAGE_SIZE, poChassisAmountList.length)} จากทั้งหมด {poChassisAmountList.length} รายการ (แสดงหน้าละ 10 แถว)
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={f10Page <= 1}
                    onClick={() => setF10Page(prev => Math.max(prev - 1, 1))}
                    className="h-7 text-xs border-slate-300"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                    ก่อนหน้า
                  </Button>
                  <span className="px-2 font-mono text-slate-700 dark:text-slate-300 font-semibold">
                    หน้า {f10Page} / {totalF10Pages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={f10Page >= totalF10Pages}
                    onClick={() => setF10Page(prev => Math.min(prev + 1, totalF10Pages))}
                    className="h-7 text-xs border-slate-300"
                  >
                    ถัดไป
                    <ChevronRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* ═════════════════ F11: Cheques by Due Date (SCRDA06) ═════════════════ */}
          {activeTab === "F11" && (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="overflow-x-auto overflow-y-auto flex-1 min-h-0">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-sm">
                    <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase divide-x divide-slate-200 dark:divide-slate-700">
                      <TableHead className="py-1 px-2 w-12 text-center">#</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันครบกำหนด</TableHead>
                      <TableHead className="py-1 px-2 w-14 text-center">สถานะ</TableHead>
                      <TableHead className="py-1 px-2 w-16 text-center">ธนาคาร</TableHead>
                      <TableHead className="py-1 px-2.5 w-28 text-center">เลขที่เช็ค</TableHead>
                      <TableHead className="py-1 px-2 w-16 text-center">ประเภท</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[140px]">เลขที่เอกสาร</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันที่เอกสาร</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-center">สมุดบัญชี</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">รหัสเจ้าหนี้</TableHead>
                      <TableHead className="py-1 px-3 w-32 text-right">จำนวนเงินเช็ค</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {loadingF11 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-teal-600" />
                          กำลังโหลดรายการเช็คตามวันครบกำหนด...
                        </TableCell>
                      </TableRow>
                    ) : paginatedCheques.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                          {chequesList.length === 0 ? "ไม่พบรายการเช็คตามเงื่อนไขที่ระบุ" : "ไม่พบข้อมูลในหน้านี้"}
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedCheques.map((it, idx) => {
                        const globalIdx = (f11Page - 1) * PAGE_SIZE + idx + 1
                        return (
                          <TableRow key={idx} className="h-8 hover:bg-slate-50 dark:hover:bg-slate-800/50 divide-x divide-slate-200 dark:divide-slate-800 font-mono">
                            <TableCell className="text-center text-slate-500">{globalIdx}</TableCell>
                            <TableCell className="text-center font-bold text-teal-700 dark:text-teal-400">{it.due_date_formatted || "-"}</TableCell>
                            <TableCell className="text-center">
                              <span className="font-semibold text-slate-700 dark:text-slate-300">
                                {it.status_code || it.process_code || "-"}
                              </span>
                            </TableCell>
                            <TableCell className="text-center font-bold">{it.bank_code || "-"}</TableCell>
                            <TableCell className="text-center font-bold text-blue-700 dark:text-blue-400">{it.cheque_no || "-"}</TableCell>
                            <TableCell className="text-center">{it.doc_code}</TableCell>
                            <TableCell className="font-bold text-slate-800 dark:text-slate-100">{it.doc_no}</TableCell>
                            <TableCell className="text-center">{it.doc_date_formatted}</TableCell>
                            <TableCell className="text-center">{it.account_type || "-"}</TableCell>
                            <TableCell className="text-center">{it.vendor_code}</TableCell>
                            <TableCell className="text-right font-bold text-slate-900 dark:text-slate-50">{formatCurrency(it.cheque_amount)}</TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                  <TableFooter className="sticky bottom-0 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 font-mono font-bold text-xs">
                    <TableRow>
                      <TableCell colSpan={10} className="text-right pr-4 font-sans text-slate-700 dark:text-slate-300">
                        ยอดเงินเช็ครวมทั้งหมด:
                      </TableCell>
                      <TableCell className="text-right font-bold text-teal-700 dark:text-teal-300">
                        {formatCurrency(chequesTotalAmount)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </div>

              {/* F11 Pagination — มาตรฐานขนาด 10 แถวต่อหน้า (Rule 12: PAGE_SIZE = 10) */}
              <div className="px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between text-xs shrink-0">
                <span className="text-slate-500">
                  แสดง {chequesList.length > 0 ? (f11Page - 1) * PAGE_SIZE + 1 : 0} ถึง {Math.min(f11Page * PAGE_SIZE, chequesList.length)} จากทั้งหมด {chequesList.length} รายการ (แสดงหน้าละ 10 แถว)
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={f11Page <= 1}
                    onClick={() => setF11Page(prev => Math.max(prev - 1, 1))}
                    className="h-7 text-xs border-slate-300"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                    ก่อนหน้า
                  </Button>
                  <span className="px-2 font-mono text-slate-700 dark:text-slate-300 font-semibold">
                    หน้า {f11Page} / {totalF11Pages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={f11Page >= totalF11Pages}
                    onClick={() => setF11Page(prev => Math.min(prev + 1, totalF11Pages))}
                    className="h-7 text-xs border-slate-300"
                  >
                    ถัดไป
                    <ChevronRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* ═════════════════ F12: End Of Job ═════════════════ */}
          {activeTab === "F12" && (
            <div className="p-8 max-w-md mx-auto text-center space-y-4 my-auto">
              <div className="w-14 h-14 bg-rose-100 dark:bg-rose-950/60 text-rose-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
                <LogOut className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                จบการทำงานระบบสอบถามข้อมูลเจ้าหนี้ (End Of Job)
              </h3>
              <p className="text-xs text-slate-500">
                คุณต้องการออกจากโปรแกรม APQ110C กลับสู่เมนูหลักระบบเจ้าหนี้การค้าหรือไม่?
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setActiveTab("F1")}
                  className="text-xs h-8"
                >
                  ยกเลิก (กลับสู่ F1)
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => router.push("/ap")}
                  className="text-xs h-8"
                >
                  ยืนยันออกจากโปรแกรม (F12)
                </Button>
              </div>
            </div>
          )}

        </div>

      </div>

      {/* ── 6. Vendor Search Modal Dialog (ค้นหาข้อมูลผู้แทนจำหน่าย / เจ้าหนี้ — BIKVM1 ตามภาพที่ 3) ── */}
      <Dialog open={isLookupOpen} onOpenChange={setIsLookupOpen}>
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
                  autoFocus
                  value={lookupQuery}
                  onChange={(e) => setLookupQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSearchLookupVendors()
                  }}
                  className="pl-8 text-xs h-8 bg-white dark:bg-slate-800"
                />
              </div>
              <Button
                size="sm"
                onClick={handleSearchLookupVendors}
                className="h-8 text-xs bg-blue-600 text-white px-3"
              >
                ค้นหา
              </Button>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded max-h-72 overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 text-[11px] sticky top-0 z-10">
                  <TableRow>
                    <TableHead className="w-24 text-center">รหัสผู้ขาย</TableHead>
                    <TableHead>ชื่อผู้แทนจำหน่าย</TableHead>
                    <TableHead className="w-28 text-center">เครดิตเทอม</TableHead>
                    <TableHead className="w-20 text-center">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingLookup ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-slate-500">
                        <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-2 text-blue-600" />
                        กำลังค้นหา...
                      </TableCell>
                    </TableRow>
                  ) : filteredLookupList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-slate-500">
                        ไม่พบข้อมูลผู้แทนจำหน่าย
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredLookupList.map((v) => (
                      <TableRow
                        key={v.vendor_code}
                        onDoubleClick={() => handleSelectVendor(v)}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400">
                          {v.vendor_code}
                        </TableCell>
                        <TableCell className="font-medium">
                          {v.thai_name || v.eng_name || "-"}
                        </TableCell>
                        <TableCell className="text-center font-mono">
                          {v.credit_term || 30} วัน
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            onClick={() => handleSelectVendor(v)}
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

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsLookupOpen(false)}
              className="text-xs"
            >
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Modal ค้นหาเลขคัสซี / ตัวถัง (BIKSTY) ── */}
      <Dialog open={isChassisLookupOpen} onOpenChange={setIsChassisLookupOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Car className="w-5 h-5 text-indigo-600" />
              <span>ค้นหาข้อมูลเลขคัสซี / ตัวถัง (BIKSTY)</span>
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-3 text-xs my-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  autoFocus
                  value={chassisLookupQuery}
                  onChange={(e) => setChassisLookupQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSearchChassisLookup()
                  }}
                  className="pl-8 text-xs h-8 bg-white dark:bg-slate-800"
                />
              </div>
              <Button
                size="sm"
                onClick={handleSearchChassisLookup}
                className="h-8 text-xs bg-indigo-700 hover:bg-indigo-800 text-white px-3"
              >
                ค้นหา
              </Button>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded max-h-72 overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 text-[11px] sticky top-0 z-10">
                  <TableRow>
                    <TableHead className="w-40 text-center">เลขคัสซี / ตัวถัง</TableHead>
                    <TableHead>ลูกค้า / รุ่นสินค้า</TableHead>
                    <TableHead className="w-32 text-center">หมายเลขเครื่อง</TableHead>
                    <TableHead className="w-20 text-center">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingChassisLookup ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-slate-500">
                        <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-2 text-indigo-600" />
                        กำลังค้นหา...
                      </TableCell>
                    </TableRow>
                  ) : chassisLookupList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-slate-500">
                        ไม่พบข้อมูลเลขคัสซี
                      </TableCell>
                    </TableRow>
                  ) : (
                    chassisLookupList.map((c) => (
                      <TableRow
                        key={c.chassis_no}
                        onDoubleClick={() => handleSelectChassis(c)}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <TableCell className="text-center font-mono font-bold text-indigo-700 dark:text-indigo-400">
                          {c.chassis_no}
                        </TableCell>
                        <TableCell className="font-medium">
                          {c.customer_name || "-"}
                        </TableCell>
                        <TableCell className="text-center font-mono">
                          {c.engine_no || "-"}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            onClick={() => handleSelectChassis(c)}
                            className="h-6 text-[10px] px-2 bg-indigo-700 hover:bg-indigo-800 text-white"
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
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsChassisLookupOpen(false)}
              className="text-xs"
            >
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  )
}
