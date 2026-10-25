"use client"

import React, { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw,
  ChevronLeft, ChevronRight,
  FileSpreadsheet, Building2, Receipt, Clock,
  TrendingUp, UserCheck, ShieldCheck,
  Calendar, Layers, Car, CheckCircle2,
  AlertCircle, LogOut, ArrowRight, X, ExternalLink
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription
} from "@/components/ui/dialog"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"
const PAGE_SIZE = 15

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
  start_date: number
  start_date_formatted: string
  full_address: string
}

interface POOutstandingItem {
  account_type: string
  po_no: number
  po_date_formatted: string
  vendor_code: string
  serial_no: string
  product_code: string
  po_qty1: number
  po_qty2: number
  balance_qty1: number
  balance_qty2: number
  unit_cost1: number
}

interface POStatementItem {
  account_type: string
  doc_code: string
  doc_po_no: number
  doc_date_formatted: string
  serial_no: string
  product_code: string
  qty1: number
  qty2: number
  received_qty1: number
  received_qty2: number
  balance_qty1: number
  balance_qty2: number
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
  doc_code: string
  doc_no: string
  doc_date_formatted: string
  po_no: number
  payment_type: string | null
  bank_code: string | null
  cheque_no: string | null
  cheque_due_date_formatted: string
  doc_due_date_formatted: string
  doc_amount: number
  balance_amount: number
}

interface StatementItem {
  status: string
  vendor_code: string
  account_type: string
  doc_code: string
  doc_no: string
  doc_date_formatted: string
  po_no: number
  payment_type: string | null
  bank_code: string | null
  cheque_no: string | null
  cheque_due_date_formatted: string
  dr_cr_amount: number
  balance_amount: number
  running_balance: number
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

export default function APQ110CPage() {
  const router = useRouter()

  // ── 1. Active F-Key State ──
  const [activeTab, setActiveTab] = useState<FKeyType>("F1")

  // ── 2. AS/400 Unified Search Criteria Bar State (Vnd/Ac/Br, Yr/Po/Car, Date, Frame) ──
  const [criteriaVendorCode, setCriteriaVendorCode] = useState("30001")
  const [criteriaVendorName, setCriteriaVendorName] = useState("ตรีเพชรอีซูซุเซลส์ บจก.")
  const [criteriaAccountType, setCriteriaAccountType] = useState("9901")
  const [criteriaBranch, setCriteriaBranch] = useState("00")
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
  const [criteriaVendorType, setCriteriaVendorType] = useState("ALL")

  // ── 3. Data Collections per F-Key ──
  // F1: Vendor List
  const [vendors, setVendors] = useState<VendorItem[]>([])
  const [loadingF1, setLoadingF1] = useState(false)
  const [totalVendors, setTotalVendors] = useState(0)
  const [f1Page, setF1Page] = useState(1)

  // F2: PO Outstanding
  const [poOutstandingList, setPoOutstandingList] = useState<POOutstandingItem[]>([])
  const [loadingF2, setLoadingF2] = useState(false)

  // F3: PO Statement
  const [poStatementList, setPoStatementList] = useState<POStatementItem[]>([])
  const [loadingF3, setLoadingF3] = useState(false)

  // F4: PO Chassis Balance
  const [poChassisBalanceList, setPoChassisBalanceList] = useState<POChassisBalanceItem[]>([])
  const [poChassisBalanceStyle, setPoChassisBalanceStyle] = useState("")
  const [loadingF4, setLoadingF4] = useState(false)

  // F5: Fix Info
  const [profileData, setProfileData] = useState<VendorProfile | null>(null)
  const [loadingF5, setLoadingF5] = useState(false)

  // F6: Outstanding Invoices
  const [outstandingList, setOutstandingList] = useState<OutstandingItem[]>([])
  const [outstandingTotal, setOutstandingTotal] = useState(0)
  const [loadingF6, setLoadingF6] = useState(false)

  // F7: Statement Ledger
  const [statementList, setStatementList] = useState<StatementItem[]>([])
  const [loadingF7, setLoadingF7] = useState(false)

  // F8: Summary
  const [summaryData, setSummaryData] = useState<SummaryData | null>(null)
  const [loadingF8, setLoadingF8] = useState(false)

  // F9: Aging
  const [agingData, setAgingData] = useState<AgingData | null>(null)
  const [loadingF9, setLoadingF9] = useState(false)

  // F10: PO Chassis Amount
  const [poChassisAmountList, setPoChassisAmountList] = useState<POChassisAmountItem[]>([])
  const [poChassisAmountStyle, setPoChassisAmountStyle] = useState("")
  const [poChassisTotalAmount, setPoChassisTotalAmount] = useState(0)
  const [loadingF10, setLoadingF10] = useState(false)

  // F11: Cheques by Due Date
  const [chequesList, setChequesList] = useState<ChequeByDueItem[]>([])
  const [chequesTotalAmount, setChequesTotalAmount] = useState(0)
  const [loadingF11, setLoadingF11] = useState(false)

  // ── 4. Vendor Lookup Modal State (matching APM260) ──
  const [isLookupOpen, setIsLookupOpen] = useState(false)
  const [lookupQuery, setLookupQuery] = useState("")
  const [lookupList, setLookupList] = useState<VendorItem[]>([])
  const [loadingLookup, setLoadingLookup] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(0)

  // ── 5. Fetch Handlers per F-Key ──

  // Fetch F1: Vendors List
  const fetchF1Vendors = useCallback(async () => {
    setLoadingF1(true)
    try {
      const params = new URLSearchParams()
      if (criteriaGeneralSearch.trim()) params.append("search", criteriaGeneralSearch.trim())
      if (criteriaVendorType && criteriaVendorType !== "ALL") params.append("vendor_type", criteriaVendorType)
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
  }, [criteriaGeneralSearch, criteriaVendorType])

  // Fetch F2: PO Outstanding
  const fetchF2POOutstanding = useCallback(async () => {
    setLoadingF2(true)
    try {
      const params = new URLSearchParams()
      if (criteriaVendorCode.trim()) params.append("vendor", criteriaVendorCode.trim())
      if (criteriaPoNo.trim()) params.append("po_no", criteriaPoNo.trim())
      if (criteriaAccountType.trim()) params.append("account_type", criteriaAccountType.trim())
      if (criteriaBranch.trim()) params.append("branch", criteriaBranch.trim())
      if (criteriaFrame.trim()) params.append("frame", criteriaFrame.trim())

      const res = await fetch(`${API_BASE}/api/v1/ap/po/outstanding?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setPoOutstandingList(data.items || [])
      }
    } catch (err) {
      console.error("Failed to fetch PO outstanding", err)
    } finally {
      setLoadingF2(false)
    }
  }, [criteriaVendorCode, criteriaPoNo, criteriaAccountType, criteriaBranch, criteriaFrame])

  // Fetch F3: PO Statement
  const fetchF3POStatement = useCallback(async () => {
    setLoadingF3(true)
    try {
      const params = new URLSearchParams()
      if (criteriaVendorCode.trim()) params.append("vendor", criteriaVendorCode.trim())
      if (criteriaPoNo.trim()) params.append("po_no", criteriaPoNo.trim())
      if (criteriaYear.trim()) params.append("year", criteriaYear.trim())
      if (criteriaAccountType.trim()) params.append("account_type", criteriaAccountType.trim())
      if (criteriaBranch.trim()) params.append("branch", criteriaBranch.trim())
      if (criteriaFrame.trim()) params.append("frame", criteriaFrame.trim())

      const res = await fetch(`${API_BASE}/api/v1/ap/po/statement?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setPoStatementList(data.items || [])
      }
    } catch (err) {
      console.error("Failed to fetch PO statement", err)
    } finally {
      setLoadingF3(false)
    }
  }, [criteriaVendorCode, criteriaPoNo, criteriaYear, criteriaAccountType, criteriaBranch, criteriaFrame])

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

  // Fetch F6: Outstanding Invoices
  const fetchF6Outstanding = useCallback(async () => {
    if (!criteriaVendorCode.trim()) return
    setLoadingF6(true)
    try {
      const params = new URLSearchParams()
      if (criteriaAccountType.trim()) params.append("account_type", criteriaAccountType.trim())
      const res = await fetch(`${API_BASE}/api/v1/ap/vendors/${criteriaVendorCode.trim()}/outstanding?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setOutstandingList(data.items || [])
        setOutstandingTotal(data.total_balance_amount || 0)
      }
    } catch (err) {
      console.error("Failed to fetch outstanding", err)
    } finally {
      setLoadingF6(false)
    }
  }, [criteriaVendorCode, criteriaAccountType])

  // Fetch F7: Statement Ledger
  const fetchF7Statement = useCallback(async () => {
    if (!criteriaVendorCode.trim()) return
    setLoadingF7(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/ap/vendors/${criteriaVendorCode.trim()}/statement`)
      if (res.ok) {
        const data = await res.json()
        setStatementList(data.items || [])
      }
    } catch (err) {
      console.error("Failed to fetch statement", err)
    } finally {
      setLoadingF7(false)
    }
  }, [criteriaVendorCode])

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
      if (criteriaDate.trim()) params.append("from_date", criteriaDate.trim())
      if (criteriaAccountType.trim()) params.append("account_type", criteriaAccountType.trim())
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
  }, [criteriaVendorCode, criteriaDate, criteriaAccountType])

  // ── Unified Search Trigger ──
  const handleExecuteSearch = useCallback(() => {
    switch (activeTab) {
      case "F1":
        fetchF1Vendors()
        break
      case "F2":
        fetchF2POOutstanding()
        break
      case "F3":
        fetchF3POStatement()
        break
      case "F4":
        fetchF4POChassisBalance()
        break
      case "F5":
        fetchF5FixInfo()
        break
      case "F6":
        fetchF6Outstanding()
        break
      case "F7":
        fetchF7Statement()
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

  // Trigger search when activeTab changes
  useEffect(() => {
    handleExecuteSearch()
  }, [handleExecuteSearch])

  // Initial load of F1
  useEffect(() => {
    fetchF1Vendors()
  }, [fetchF1Vendors])

  // ── 6. Vendor Search Modal Functions (like APM260) ──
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

      if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("F1")
      } else if (e.key === "F2") {
        e.preventDefault()
        // If already on F2, toggle vendor lookup or switch to F2
        if (activeTab === "F2") {
          handleOpenVendorLookup()
        } else {
          setActiveTab("F2")
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        setActiveTab("F3")
      } else if (e.key === "F4") {
        e.preventDefault()
        setActiveTab("F4")
      } else if (e.key === "F5") {
        e.preventDefault()
        setActiveTab("F5")
      } else if (e.key === "F6") {
        e.preventDefault()
        setActiveTab("F6")
      } else if (e.key === "F7") {
        e.preventDefault()
        setActiveTab("F7")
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
        router.push("/ap")
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [activeTab, isLookupOpen, filteredLookupList, highlightedIndex, router])

  // Pagination for F1
  const totalF1Pages = Math.max(1, Math.ceil(vendors.length / PAGE_SIZE))
  const paginatedVendors = useMemo(() => {
    const start = (f1Page - 1) * PAGE_SIZE
    return vendors.slice(start, start + PAGE_SIZE)
  }, [vendors, f1Page])

  // ── 8. Excel Export Handler ──
  const handleExportExcel = () => {
    if (activeTab === "F1") {
      exportReportToExcel({
        reportCode: "APQ110_F1",
        reportTitle: "สอบถามข้อมูลเจ้าหนี้การค้า (Inquiry A/P Vendors List)",
        params: { "ค้นหา": criteriaGeneralSearch || "ทั้งหมด" },
        headers: ["ลำดับ", "สถานะ", "รหัสเจ้าหนี้", "ชื่อภาษาไทย", "ชื่อภาษาอังกฤษ", "ที่อยู่", "รหัสไปรษณีย์", "ประเภท", "ผู้ติดต่อ", "วันที่เริ่ม"],
        rows: vendors.map((v, idx) => [
          idx + 1,
          v.status === "A" ? "ปกติ" : "ยกเลิก",
          v.vendor_code,
          v.thai_name,
          v.eng_name,
          v.full_address,
          v.zip_code,
          v.vendor_type,
          v.contact_person,
          v.start_date_formatted || "-"
        ]),
        summary: { "จำนวนเจ้าหนี้ทั้งหมด": `${vendors.length} ราย` }
      })
    } else if (activeTab === "F6") {
      exportReportToExcel({
        reportCode: "APQ110_F6",
        reportTitle: `ยอดหนี้คงค้างเจ้าหนี้ ${criteriaVendorCode} ${criteriaVendorName}`,
        params: { "รหัสเจ้าหนี้": criteriaVendorCode },
        headers: ["ลำดับ", "เลขที่ใบกำกับ", "วันที่ใบกำกับ", "วันครบกำหนด", "เลขที่เช็ค", "วันที่เช็ค", "ยอดหนี้", "ยอดคงค้าง"],
        rows: outstandingList.map((it, idx) => [
          idx + 1,
          it.doc_no,
          it.doc_date_formatted,
          it.doc_due_date_formatted,
          it.cheque_no || "-",
          it.cheque_due_date_formatted || "-",
          it.doc_amount,
          it.balance_amount
        ]),
        summary: { "ยอดคงค้างรวม": outstandingTotal }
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
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-3 md:p-5 text-slate-800 dark:text-slate-100 flex flex-col justify-between">
      <div className="space-y-3 max-w-[1700px] mx-auto w-full">

        {/* ── 1. Top Header Card ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold px-2 py-0.5 bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 rounded border border-blue-300 dark:border-blue-800 shadow-sm">
                  APQ110C
                </span>
                <h1 className="text-base font-bold text-slate-900 dark:text-slate-50 tracking-tight">
                  สอบถามข้อมูลระบบเจ้าหนี้ (Inquiry A/P Information By Vendor)
                </h1>
                <Badge variant="outline" className="text-[10px] px-1.5 py-0.2 bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-semibold">
                  12 F-KEYS AS/400
                </Badge>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                สืบค้นข้อมูลหลัก, ใบสั่งซื้อ, เลขคัสซี, หนี้คงค้าง, สเตทเมนต์ และวิเคราะห์อายุหนี้ (iszdta.BIKVM1 / BIKOM3 / BIKYM1 / BIKYM3)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExecuteSearch}
              className="border-slate-300 dark:border-slate-700 text-xs h-8 flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", (loadingF1 || loadingF2 || loadingF3 || loadingF4 || loadingF5 || loadingF6 || loadingF7 || loadingF8 || loadingF9 || loadingF10 || loadingF11) && "animate-spin")} />
              <span>รีเฟรชข้อมูล</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              className="border-slate-300 dark:border-slate-700 text-xs h-8 flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>ส่งออก Excel</span>
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => router.push("/ap")}
              className="text-xs h-8 flex items-center gap-1.5 shadow-sm"
              title="จบการทำงาน / ออกสู่เมนูหลัก (F12)"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออก (F12)</span>
            </Button>
          </div>
        </div>

        {/* ── 2. Top Ribbon: 12 Function Keys Buttons ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm p-1.5">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12 gap-1">
            {fKeyTabs.map(t => {
              const isActive = activeTab === t.key
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    if (t.key === "F12") {
                      router.push("/ap")
                    } else {
                      setActiveTab(t.key)
                    }
                  }}
                  className={cn(
                    "px-2 py-1.5 text-left rounded border transition-all flex flex-col justify-between text-xs cursor-pointer select-none",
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
                  <span className="text-[11px] truncate mt-0.5 leading-tight">
                    {t.label.replace(/^F\d+\s+/, "")}
                  </span>
                  <span className={cn("text-[9px] truncate font-mono mt-0.5 opacity-80", isActive ? "text-blue-100" : "text-slate-400")}>
                    {t.desc}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* ── 3. Unified AS/400 Search Criteria Panel (แปลงมาจากกล่องควบคุมล่างขวาของ AS/400) ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-3 text-xs">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2 mb-3">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-800 dark:text-slate-200 text-xs flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-blue-600" />
                แถบเงื่อนไขการค้นหา (AS/400 Parameter Criteria Bar — Vnd/Ac/Br • Yr/Po/Car • Date • Frame)
              </span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
              กำลังดู: <strong className="text-blue-700 dark:text-blue-400 font-bold">{fKeyTabs.find(t => t.key === activeTab)?.label}</strong>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-start">

            {/* Column 1: Vnd / Ac / Br (เจ้าหนี้ / สมุดบัญชี / สาขา) */}
            <div className="space-y-2 bg-slate-50/80 dark:bg-slate-800/40 p-2.5 rounded border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <label className="font-bold text-slate-700 dark:text-slate-300 text-[11px] uppercase tracking-wide">
                  1. เจ้าหนี้ / สมุด / สาขา (Vnd/Ac/Br)
                </label>
              </div>

              {/* Vendor Input + F2 Button */}
              <div className="space-y-1">
                <span className="text-[11px] text-slate-500 font-medium">รหัสเจ้าหนี้ (Vendor Code):</span>
                <div className="flex items-center gap-1.5">
                  <Input
                    value={criteriaVendorCode}
                    onChange={(e) => {
                      setCriteriaVendorCode(e.target.value.toUpperCase())
                      setCriteriaVendorName("")
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleExecuteSearch()
                    }}
                    onFocus={(e) => e.target.select()}
                    maxLength={5}
                    placeholder="รหัส 5 หลัก"
                    className="h-8 w-24 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-900 border-slate-300"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleOpenVendorLookup}
                    className="h-8 px-2 text-xs text-blue-600 dark:text-blue-400 border-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 font-semibold gap-1 shrink-0"
                    title="ค้นหารหัสเจ้าหนี้ (F2)"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>F2 ค้นหา</span>
                  </Button>
                  {criteriaVendorCode && (
                    <button
                      type="button"
                      onClick={() => {
                        setCriteriaVendorCode("")
                        setCriteriaVendorName("")
                      }}
                      className="text-slate-400 hover:text-rose-500 p-1"
                      title="ล้างรหัสเจ้าหนี้"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Vendor Thai Name Badge */}
              <div className="min-h-[22px] flex items-center">
                {criteriaVendorName ? (
                  <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-900 truncate w-full" title={criteriaVendorName}>
                    🏷️ {criteriaVendorName}
                  </span>
                ) : (
                  <span className="text-[10px] text-slate-400 italic">
                    คลิก [F2 ค้นหา] หรือพิมพ์รหัสเจ้าหนี้
                  </span>
                )}
              </div>

              {/* Account Type & Branch */}
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200 dark:border-slate-700/60">
                <div>
                  <span className="text-[10px] text-slate-500 font-medium">สมุดบัญชี (Acct):</span>
                  <Input
                    value={criteriaAccountType}
                    onChange={(e) => setCriteriaAccountType(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") handleExecuteSearch() }}
                    onFocus={(e) => e.target.select()}
                    maxLength={4}
                    placeholder="9901"
                    className="h-7 text-xs font-mono font-bold bg-white dark:bg-slate-900 border-slate-300"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-medium">สาขา (Branch):</span>
                  <Input
                    value={criteriaBranch}
                    onChange={(e) => setCriteriaBranch(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") handleExecuteSearch() }}
                    onFocus={(e) => e.target.select()}
                    maxLength={2}
                    placeholder="00"
                    className="h-7 text-xs font-mono font-bold bg-white dark:bg-slate-900 border-slate-300"
                  />
                </div>
              </div>
            </div>

            {/* Column 2: Yr / Po / Car (ปี / ใบสั่งซื้อ / รถยนต์) */}
            <div className="space-y-2 bg-slate-50/80 dark:bg-slate-800/40 p-2.5 rounded border border-slate-200 dark:border-slate-800">
              <label className="font-bold text-slate-700 dark:text-slate-300 text-[11px] uppercase tracking-wide">
                2. ใบสั่งซื้อ / รถยนต์ (Yr/Po/Car)
              </label>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[11px] text-slate-500 font-medium">ปี (Year):</span>
                  <Input
                    value={criteriaYear}
                    onChange={(e) => setCriteriaYear(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") handleExecuteSearch() }}
                    onFocus={(e) => e.target.select()}
                    maxLength={2}
                    placeholder="26"
                    className="h-8 text-xs font-mono font-bold bg-white dark:bg-slate-900 border-slate-300 text-center"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 font-medium">เลขที่ P.O.:</span>
                  <Input
                    value={criteriaPoNo}
                    onChange={(e) => setCriteriaPoNo(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") handleExecuteSearch() }}
                    onFocus={(e) => e.target.select()}
                    maxLength={6}
                    placeholder="100001"
                    className="h-8 text-xs font-mono font-bold bg-white dark:bg-slate-900 border-slate-300"
                  />
                </div>
              </div>

              <div>
                <span className="text-[11px] text-slate-500 font-medium">ประเภทรถยนต์ (Car Flag):</span>
                <select
                  value={criteriaCarFlag}
                  onChange={(e) => setCriteriaCarFlag(e.target.value)}
                  className="w-full h-8 text-xs border border-slate-300 rounded px-2 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-medium"
                >
                  <option value="Y">Y — รถยนต์ (Vehicle / 501)</option>
                  <option value="N">N — ทั่วไป / อะไหล่ (Non-Vehicle / 502)</option>
                </select>
              </div>

              <div className="text-[10px] text-slate-500 italic pt-1">
                ใช้กรองสำหรับ F2, F3, F4, F10
              </div>
            </div>

            {/* Column 3: Frame / Serial (เลขคัสซี / ตัวถัง) */}
            <div className="space-y-2 bg-slate-50/80 dark:bg-slate-800/40 p-2.5 rounded border border-slate-200 dark:border-slate-800">
              <label className="font-bold text-slate-700 dark:text-slate-300 text-[11px] uppercase tracking-wide flex items-center gap-1.5">
                <Car className="w-3.5 h-3.5 text-indigo-600" />
                3. เลขคัสซี / ตัวถัง (Frame No.)
              </label>

              <div>
                <span className="text-[11px] text-slate-500 font-medium">เลขคัสซี / แชสซี (20 หลัก):</span>
                <Input
                  value={criteriaFrame}
                  onChange={(e) => setCriteriaFrame(e.target.value.toUpperCase())}
                  onKeyDown={(e) => { if (e.key === "Enter") handleExecuteSearch() }}
                  onFocus={(e) => e.target.select()}
                  maxLength={20}
                  placeholder="เช่น MP1GXZ77NRT000740"
                  className="h-8 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-900 border-slate-300 text-indigo-700 dark:text-indigo-400"
                />
              </div>

              {/* Sample Quick Links */}
              <div className="pt-1">
                <span className="text-[10px] text-slate-500 font-medium">ตัวอย่างในระบบ:</span>
                <div className="flex flex-wrap gap-1 mt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setCriteriaFrame("MP1GXZ77NRT000740")
                      if (activeTab !== "F4" && activeTab !== "F10") setActiveTab("F10")
                    }}
                    className="text-[10px] font-mono px-1.5 py-0.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 rounded border border-indigo-200 hover:bg-indigo-100"
                  >
                    MP1GXZ77NRT...
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCriteriaFrame("MP1TFR41GTT002660")
                      if (activeTab !== "F4" && activeTab !== "F10") setActiveTab("F10")
                    }}
                    className="text-[10px] font-mono px-1.5 py-0.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 rounded border border-indigo-200 hover:bg-indigo-100"
                  >
                    MP1TFR41GTT...
                  </button>
                </div>
              </div>
            </div>

            {/* Column 4: Date & Period + Actions */}
            <div className="space-y-2 bg-slate-50/80 dark:bg-slate-800/40 p-2.5 rounded border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 text-[11px] uppercase tracking-wide flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  4. วันที่ / งวด (Date / Period)
                </label>

                <div className="grid grid-cols-2 gap-2 mt-2">
                  <div>
                    <span className="text-[10px] text-slate-500 font-medium">วันที่ (DD/MM/YY):</span>
                    <AS400DatePicker
                      value={criteriaDate}
                      onChange={setCriteriaDate}
                      placeholder="DD/MM/YY"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 font-medium">งวด (Period วัน):</span>
                    <Input
                      value={criteriaPeriod}
                      onChange={(e) => setCriteriaPeriod(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") handleExecuteSearch() }}
                      onFocus={(e) => e.target.select()}
                      maxLength={2}
                      placeholder="30"
                      className="h-8 text-xs font-mono font-bold bg-white dark:bg-slate-900 border-slate-300 text-center"
                    />
                  </div>
                </div>
              </div>

              {/* Search Actions */}
              <div className="pt-2 flex items-center gap-2">
                <Button
                  type="button"
                  onClick={handleExecuteSearch}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs h-8 shadow-sm flex items-center justify-center gap-1.5"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>ค้นหาข้อมูล (Enter)</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setCriteriaPoNo("")
                    setCriteriaFrame("")
                    setCriteriaGeneralSearch("")
                  }}
                  className="text-xs h-8 px-2.5 border-slate-300 hover:bg-slate-100"
                  title="ล้างเลขที่เอกสารและคัสซี"
                >
                  ล้าง
                </Button>
              </div>
            </div>

          </div>

          {/* Quick F1 Search Sub-filter if on F1 */}
          {activeTab === "F1" && (
            <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
              <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs">
                กรองรายชื่อเจ้าหนี้ F1:
              </span>
              <div className="relative flex-1 max-w-md">
                <Input
                  value={criteriaGeneralSearch}
                  onChange={(e) => {
                    setCriteriaGeneralSearch(e.target.value)
                    setF1Page(1)
                  }}
                  onKeyDown={(e) => { if (e.key === "Enter") fetchF1Vendors() }}
                  placeholder="พิมพ์รหัสเจ้าหนี้, ชื่อบริษัท หรือ ที่อยู่..."
                  className="h-8 text-xs pl-7 bg-white dark:bg-slate-800 border-slate-300"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2.5" />
              </div>
              <select
                value={criteriaVendorType}
                onChange={(e) => {
                  setCriteriaVendorType(e.target.value)
                  setF1Page(1)
                }}
                className="h-8 text-xs border border-slate-300 rounded px-2 bg-white dark:bg-slate-800"
              >
                <option value="ALL">-- ทุกประเภทเจ้าหนี้ --</option>
                <option value="01">01 ผู้ผลิต / จำหน่ายหลัก</option>
                <option value="02">02 อะไหล่และอุปกรณ์</option>
                <option value="03">03 อู่ซ่อมสีและตัวถัง</option>
                <option value="04">04 บริการทั่วไป / อื่นๆ</option>
              </select>
              <Button
                type="button"
                size="sm"
                onClick={fetchF1Vendors}
                className="h-8 px-3 text-xs bg-slate-800 hover:bg-slate-900 text-white font-medium"
              >
                กรองรายชื่อ
              </Button>
            </div>
          )}
        </div>

        {/* ── 4. Main Inquiry Display Area ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm overflow-hidden flex flex-col min-h-[460px]">

          {/* ═════════════════ F1: Search Name (SCRDA01 / Image 4) ═════════════════ */}
          {activeTab === "F1" && (
            <div className="flex flex-col justify-between flex-1">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                    <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                      <TableHead className="py-1 px-2.5 w-12 text-center">#</TableHead>
                      <TableHead className="py-1 px-2 w-16 text-center">สถานะ</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">รหัสเจ้าหนี้</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[220px]">ชื่อภาษาไทย</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[200px]">ชื่อภาษาอังกฤษ</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[280px]">ที่อยู่เจ้าหนี้</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-center">รหัส ปณ.</TableHead>
                      <TableHead className="py-1 px-2 w-16 text-center">ประเภท</TableHead>
                      <TableHead className="py-1 px-2.5 w-20 text-center">ผู้ติดต่อ</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันที่เริ่ม</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-center">เลือกดู</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {loadingF1 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-40 text-center text-slate-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                          กำลังโหลดข้อมูลเจ้าหนี้การค้า...
                        </TableCell>
                      </TableRow>
                    ) : paginatedVendors.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-slate-400">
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
                            <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                              {v.vendor_code}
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
                            <TableCell className="text-center font-mono">
                              {v.zip_code || "-"}
                            </TableCell>
                            <TableCell className="text-center font-mono font-semibold">
                              {v.vendor_type || "-"}
                            </TableCell>
                            <TableCell className="text-center">
                              {v.contact_person || "-"}
                            </TableCell>
                            <TableCell className="text-center font-mono text-[11px]">
                              {v.start_date_formatted || "-"}
                            </TableCell>
                            <TableCell className="text-center">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setCriteriaVendorCode(v.vendor_code)
                                  setCriteriaVendorName(v.thai_name || v.eng_name || "")
                                  setActiveTab("F6")
                                }}
                                className="h-6 px-1.5 text-[10px] text-blue-600 hover:text-blue-700 hover:bg-blue-100 dark:hover:bg-blue-950"
                              >
                                ดูหนี้ (F6)
                              </Button>
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* F1 Pagination */}
              <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between text-xs">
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
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between bg-blue-50 dark:bg-blue-950/40 p-2.5 rounded border border-blue-200 dark:border-blue-900 text-xs">
                <div>
                  <span className="font-bold text-blue-900 dark:text-blue-300">
                    F2 — รายการใบสั่งซื้อค้างส่ง / ค้างรับ (P.O. Outstanding — SCRDA02)
                  </span>
                  <p className="text-[11px] text-blue-700 dark:text-blue-400 mt-0.5">
                    ตรวจสอบยอดสั่งซื้อคงค้างที่ยังไม่ได้รับของหรือรับไม่ครบ แยกตามเลขที่ใบสั่งซื้อและสินค้า
                  </p>
                </div>
                <Badge variant="outline" className="font-mono bg-white dark:bg-slate-900 border-blue-300 text-blue-700 font-bold">
                  {poOutstandingList.length} รายการ
                </Badge>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
                <Table>
                  <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                    <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase divide-x divide-slate-200 dark:divide-slate-700">
                      <TableHead className="py-1 px-2 w-12 text-center">#</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-center">สมุดบัญชี</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">เลขที่ P.O.</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันที่ P.O.</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">รหัสเจ้าหนี้</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[160px]">เลขคัสซี / ตัวถัง</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[160px]">รหัสสินค้า</TableHead>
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
                      poOutstandingList.map((it, idx) => (
                        <TableRow key={idx} className="h-8 hover:bg-slate-50 dark:hover:bg-slate-800/50 divide-x divide-slate-200 dark:divide-slate-800 font-mono">
                          <TableCell className="text-center text-slate-500">{idx + 1}</TableCell>
                          <TableCell className="text-center font-bold">{it.account_type}</TableCell>
                          <TableCell className="text-center font-bold text-blue-700 dark:text-blue-400">{it.po_no}</TableCell>
                          <TableCell className="text-center">{it.po_date_formatted}</TableCell>
                          <TableCell className="text-center">{it.vendor_code}</TableCell>
                          <TableCell className="text-slate-800 dark:text-slate-200 font-medium">{it.serial_no || "-"}</TableCell>
                          <TableCell className="text-slate-800 dark:text-slate-200 font-medium">{it.product_code}</TableCell>
                          <TableCell className="text-right">{it.po_qty1}</TableCell>
                          <TableCell className="text-right">{it.po_qty2}</TableCell>
                          <TableCell className="text-right font-bold text-blue-700 dark:text-blue-400">{it.balance_qty1}</TableCell>
                          <TableCell className="text-right">{it.balance_qty2}</TableCell>
                          <TableCell className="text-right font-semibold">{formatCurrency(it.unit_cost1)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* ═════════════════ F3: P.O. Statement (SCRDA03 / Image 3) ═════════════════ */}
          {activeTab === "F3" && (
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between bg-indigo-50 dark:bg-indigo-950/40 p-2.5 rounded border border-indigo-200 dark:border-indigo-900 text-xs">
                <div>
                  <span className="font-bold text-indigo-900 dark:text-indigo-300">
                    F3 — รายการเคลื่อนไหวใบสั่งซื้อ (P.O. Statement — SCRDA03)
                  </span>
                  <p className="text-[11px] text-indigo-700 dark:text-indigo-400 mt-0.5">
                    ประวัติการสั่งซื้อ ยอดรับสินค้า และยอดคงเหลือตามใบสั่งซื้อ (Document Code / PO No. / Date)
                  </p>
                </div>
                <Badge variant="outline" className="font-mono bg-white dark:bg-slate-900 border-indigo-300 text-indigo-700 font-bold">
                  {poStatementList.length} รายการ
                </Badge>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
                <Table>
                  <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                    <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase divide-x divide-slate-200 dark:divide-slate-700">
                      <TableHead className="py-1 px-2 w-12 text-center">#</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-center">สมุดบัญชี</TableHead>
                      <TableHead className="py-1 px-2 w-16 text-center">ประเภท</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">เลขที่ P.O.</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันที่</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[160px]">เลขคัสซี / ตัวถัง</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[160px]">รหัสสินค้า</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-right">จำนวนสั่ง #1</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-right">ยอดรับ #1</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-right">คงเหลือ #1</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-right">คงเหลือ #2</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {loadingF3 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                          กำลังโหลดข้อมูลสเตทเมนต์ใบสั่งซื้อ...
                        </TableCell>
                      </TableRow>
                    ) : poStatementList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                          ไม่พบประวัติรายการเคลื่อนไหวใบสั่งซื้อ
                        </TableCell>
                      </TableRow>
                    ) : (
                      poStatementList.map((it, idx) => (
                        <TableRow key={idx} className="h-8 hover:bg-slate-50 dark:hover:bg-slate-800/50 divide-x divide-slate-200 dark:divide-slate-800 font-mono">
                          <TableCell className="text-center text-slate-500">{idx + 1}</TableCell>
                          <TableCell className="text-center font-bold">{it.account_type}</TableCell>
                          <TableCell className="text-center font-bold text-indigo-700 dark:text-indigo-400">{it.doc_code}</TableCell>
                          <TableCell className="text-center font-bold">{it.doc_po_no}</TableCell>
                          <TableCell className="text-center">{it.doc_date_formatted}</TableCell>
                          <TableCell className="text-slate-800 dark:text-slate-200">{it.serial_no || "-"}</TableCell>
                          <TableCell className="text-slate-800 dark:text-slate-200">{it.product_code}</TableCell>
                          <TableCell className="text-right">{it.qty1}</TableCell>
                          <TableCell className="text-right text-emerald-600 font-medium">{it.received_qty1}</TableCell>
                          <TableCell className="text-right font-bold text-blue-700 dark:text-blue-400">{it.balance_qty1}</TableCell>
                          <TableCell className="text-right">{it.balance_qty2}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* ═════════════════ F4: PO Statement by Style / Chassis Balance (SCRDA07) ═════════════════ */}
          {activeTab === "F4" && (
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between bg-violet-50 dark:bg-violet-950/40 p-2.5 rounded border border-violet-200 dark:border-violet-900 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-violet-900 dark:text-violet-300">
                      F4 — ยอดคงเหลือ P.O. ตามเลขคัสซี/สไตล์ (P.O. Statement By Style — SCRDA07)
                    </span>
                    {criteriaFrame && (
                      <span className="font-mono font-bold px-2 py-0.5 bg-violet-200 dark:bg-violet-900 text-violet-800 dark:text-violet-200 rounded">
                        คัสซี: {criteriaFrame}
                      </span>
                    )}
                    {poChassisBalanceStyle && (
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        รุ่น/สไตล์: {poChassisBalanceStyle}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-violet-700 dark:text-violet-400 mt-0.5">
                    ตรวจสอบสถานะและยอดคงเหลือตามเลขตัวถัง/คัสซี (Chassis / Serial No.)
                  </p>
                </div>
                <Badge variant="outline" className="font-mono bg-white dark:bg-slate-900 border-violet-300 text-violet-700 font-bold">
                  {poChassisBalanceList.length} รายการ
                </Badge>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
                <Table>
                  <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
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
                    ) : poChassisBalanceList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                          {criteriaFrame ? `ไม่พบข้อมูลสำหรับเลขคัสซี ${criteriaFrame}` : "กรุณากรอกเลขคัสซี (Frame No.) ในแถบค้นหาด้านบนเพื่อดูข้อมูล"}
                        </TableCell>
                      </TableRow>
                    ) : (
                      poChassisBalanceList.map((it, idx) => (
                        <TableRow key={idx} className="h-8 hover:bg-slate-50 dark:hover:bg-slate-800/50 divide-x divide-slate-200 dark:divide-slate-800 font-mono">
                          <TableCell className="text-center text-slate-500">{idx + 1}</TableCell>
                          <TableCell className="text-center font-bold">{it.account_type}</TableCell>
                          <TableCell className="text-center font-bold text-violet-700">{it.doc_code}</TableCell>
                          <TableCell className="text-center font-bold">{it.doc_po_no}</TableCell>
                          <TableCell className="text-center">{it.doc_date_formatted}</TableCell>
                          <TableCell className="text-center">{it.vendor_code}</TableCell>
                          <TableCell className="text-slate-800 dark:text-slate-200">{it.product_code}</TableCell>
                          <TableCell className="text-right">{it.po_qty1}</TableCell>
                          <TableCell className="text-right">{it.po_qty2}</TableCell>
                          <TableCell className="text-right font-bold text-blue-700 dark:text-blue-400">{it.balance_qty1}</TableCell>
                          <TableCell className="text-right">{it.balance_qty2}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* ═════════════════ F5: A/P Fix Information (SCRN02) ═════════════════ */}
          {activeTab === "F5" && (
            <div className="p-4 max-w-4xl mx-auto w-full space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold px-2 py-0.5 bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 rounded border border-blue-200">
                    F5
                  </span>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    ข้อมูลทั่วไปและข้อมูลหลักเจ้าหนี้การค้า (A/P Fix Information — SCRN02)
                  </h3>
                </div>
                {profileData && (
                  <Badge variant="outline" className="font-mono font-bold text-xs bg-slate-100 dark:bg-slate-800">
                    รหัส: {profileData.vendor_code}
                  </Badge>
                )}
              </div>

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
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between bg-blue-50 dark:bg-blue-950/40 p-2.5 rounded border border-blue-200 dark:border-blue-900 text-xs">
                <div>
                  <span className="font-bold text-blue-900 dark:text-blue-300">
                    F6 — ยอดหนี้คงค้างชำระ (A/P Outstanding — SCRDA04)
                  </span>
                  <span className="ml-2 font-mono font-bold text-blue-700 dark:text-blue-400">
                    รหัสเจ้าหนี้: {criteriaVendorCode} {criteriaVendorName && `(${criteriaVendorName})`}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-600 dark:text-slate-400 font-medium">ยอดคงค้างรวม:</span>
                  <span className="font-mono font-bold text-sm text-red-600 dark:text-red-400 bg-white dark:bg-slate-900 px-2.5 py-0.5 rounded border border-red-200 dark:border-red-900 shadow-sm">
                    {formatCurrency(outstandingTotal)}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
                <Table>
                  <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                    <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase divide-x divide-slate-200 dark:divide-slate-700">
                      <TableHead className="py-1 px-2 w-12 text-center">#</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-center">สมุดบัญชี</TableHead>
                      <TableHead className="py-1 px-2 w-16 text-center">ประเภท</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[140px]">เลขที่เอกสาร</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันที่เอกสาร</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันครบกำหนด</TableHead>
                      <TableHead className="py-1 px-2 w-16 text-center">ธนาคาร</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">เลขที่เช็ค</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันที่เช็ค</TableHead>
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
                    ) : outstandingList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                          ไม่พบยอดหนี้คงค้างสำหรับเจ้าหนี้ {criteriaVendorCode}
                        </TableCell>
                      </TableRow>
                    ) : (
                      outstandingList.map((it, idx) => (
                        <TableRow key={idx} className="h-8 hover:bg-slate-50 dark:hover:bg-slate-800/50 divide-x divide-slate-200 dark:divide-slate-800 font-mono">
                          <TableCell className="text-center text-slate-500">{idx + 1}</TableCell>
                          <TableCell className="text-center font-bold">{it.account_type}</TableCell>
                          <TableCell className="text-center font-bold text-blue-700">{it.doc_code}</TableCell>
                          <TableCell className="font-bold text-slate-800 dark:text-slate-100">{it.doc_no}</TableCell>
                          <TableCell className="text-center">{it.doc_date_formatted}</TableCell>
                          <TableCell className="text-center font-medium text-slate-600 dark:text-slate-300">{it.doc_due_date_formatted || "-"}</TableCell>
                          <TableCell className="text-center">{it.bank_code || "-"}</TableCell>
                          <TableCell className="text-center">{it.cheque_no || "-"}</TableCell>
                          <TableCell className="text-center">{it.cheque_due_date_formatted || "-"}</TableCell>
                          <TableCell className="text-right">{formatCurrency(it.doc_amount)}</TableCell>
                          <TableCell className="text-right font-bold text-red-600 dark:text-red-400">{formatCurrency(it.balance_amount)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* ═════════════════ F7: A/P Statement (SCRDA05) ═════════════════ */}
          {activeTab === "F7" && (
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between bg-emerald-50 dark:bg-emerald-950/40 p-2.5 rounded border border-emerald-200 dark:border-emerald-900 text-xs">
                <div>
                  <span className="font-bold text-emerald-900 dark:text-emerald-300">
                    F7 — รายการเคลื่อนไหวบัญชีเจ้าหนี้ (A/P Statement Ledger — SCRDA05)
                  </span>
                  <span className="ml-2 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    รหัสเจ้าหนี้: {criteriaVendorCode} {criteriaVendorName && `(${criteriaVendorName})`}
                  </span>
                </div>
                <Badge variant="outline" className="font-mono bg-white dark:bg-slate-900 border-emerald-300 text-emerald-700 font-bold">
                  {statementList.length} รายการ
                </Badge>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
                <Table>
                  <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                    <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase divide-x divide-slate-200 dark:divide-slate-700">
                      <TableHead className="py-1 px-2 w-12 text-center">#</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-center">สมุดบัญชี</TableHead>
                      <TableHead className="py-1 px-2 w-16 text-center">ประเภท</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[140px]">เลขที่เอกสาร</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันที่เอกสาร</TableHead>
                      <TableHead className="py-1 px-2 w-16 text-center">ธนาคาร</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">เลขที่เช็ค</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">วันที่เช็ค</TableHead>
                      <TableHead className="py-1 px-2.5 w-28 text-right">ยอดเงิน Dr./Cr.</TableHead>
                      <TableHead className="py-1 px-2.5 w-28 text-right">ยอดคงเหลือ</TableHead>
                      <TableHead className="py-1 px-2.5 w-28 text-right">ยอดสะสม (Running)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {loadingF7 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600" />
                          กำลังโหลดสเตทเมนต์บัญชีเจ้าหนี้...
                        </TableCell>
                      </TableRow>
                    ) : statementList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                          ไม่พบประวัติความเคลื่อนไหวบัญชีสำหรับเจ้าหนี้ {criteriaVendorCode}
                        </TableCell>
                      </TableRow>
                    ) : (
                      statementList.map((it, idx) => (
                        <TableRow key={idx} className="h-8 hover:bg-slate-50 dark:hover:bg-slate-800/50 divide-x divide-slate-200 dark:divide-slate-800 font-mono">
                          <TableCell className="text-center text-slate-500">{idx + 1}</TableCell>
                          <TableCell className="text-center font-bold">{it.account_type}</TableCell>
                          <TableCell className="text-center font-bold text-emerald-700">{it.doc_code}</TableCell>
                          <TableCell className="font-bold text-slate-800 dark:text-slate-100">{it.doc_no}</TableCell>
                          <TableCell className="text-center">{it.doc_date_formatted}</TableCell>
                          <TableCell className="text-center">{it.bank_code || "-"}</TableCell>
                          <TableCell className="text-center">{it.cheque_no || "-"}</TableCell>
                          <TableCell className="text-center">{it.cheque_due_date_formatted || "-"}</TableCell>
                          <TableCell className={cn("text-right font-semibold", it.dr_cr_amount < 0 ? "text-rose-600" : "text-emerald-700")}>
                            {formatCurrency(it.dr_cr_amount)}
                          </TableCell>
                          <TableCell className="text-right">{formatCurrency(it.balance_amount)}</TableCell>
                          <TableCell className="text-right font-bold text-blue-700 dark:text-blue-400">{formatCurrency(it.running_balance)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* ═════════════════ F8: A/P Summary (SCRN03) ═════════════════ */}
          {activeTab === "F8" && (
            <div className="p-4 max-w-4xl mx-auto w-full space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold px-2 py-0.5 bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 rounded border border-blue-200">
                    F8
                  </span>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    สรุปยอดบัญชีเจ้าหนี้การค้า (A/P Summary by Vendor — SCRN03)
                  </h3>
                </div>
                <div className="flex items-center gap-2 font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
                  <span>รหัสเจ้าหนี้: {criteriaVendorCode}</span>
                  {criteriaVendorName && <span className="text-blue-600">({criteriaVendorName})</span>}
                </div>
              </div>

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
                      <div>สมุดบัญชี: <strong className="text-white font-mono">{criteriaAccountType}</strong></div>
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
            <div className="p-4 max-w-5xl mx-auto w-full space-y-4">
              <div className="flex flex-wrap items-center justify-between bg-slate-900 text-white p-3 rounded shadow">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold px-2 py-0.5 bg-pink-600 text-white rounded">
                    F9
                  </span>
                  <span className="font-bold text-sm tracking-wide">
                    วิเคราะห์อายุหนี้เจ้าหนี้ (Age By Vendor — SCRN04)
                  </span>
                </div>
                <div className="flex items-center gap-4 text-xs font-mono">
                  <div>รหัสเจ้าหนี้: <strong className="text-amber-300">{criteriaVendorCode}</strong> {criteriaVendorName && <span className="text-slate-300 font-sans">({criteriaVendorName})</span>}</div>
                  <div>สมุดบัญชี: <strong className="text-amber-300">{criteriaAccountType}</strong></div>
                  <div>งวด: <strong className="text-amber-300">{criteriaPeriod} วัน</strong></div>
                </div>
              </div>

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
                <div className="space-y-4">
                  {/* AS/400 Style Aging Table matching Image 2 */}
                  <div className="overflow-x-auto border-2 border-slate-300 dark:border-slate-700 rounded-lg shadow-sm">
                    <table className="w-full text-xs text-left border-collapse font-mono">
                      <thead>
                        <tr className="bg-slate-800 text-white border-b border-slate-700 text-center h-9">
                          <th className="py-1 px-3 text-left w-36 font-sans">หมวดรายการ</th>
                          <th className="py-1 px-2 w-28 font-sans">ช่วงอายุ (วัน)</th>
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
                          <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-300">1 - 30</td>
                          <td className="py-1.5 px-3 text-right text-slate-800 dark:text-slate-200 font-semibold">{formatCurrency(agingData.receipt_voucher.not_yet_due[0])}</td>
                          <td className="py-1.5 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.receipt_voucher.over_due[0])}</td>
                        </tr>
                        <tr className="hover:bg-slate-50/80">
                          <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-300">31 - 60</td>
                          <td className="py-1.5 px-3 text-right text-slate-800 dark:text-slate-200 font-semibold">{formatCurrency(agingData.receipt_voucher.not_yet_due[1])}</td>
                          <td className="py-1.5 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.receipt_voucher.over_due[1])}</td>
                        </tr>
                        <tr className="hover:bg-slate-50/80">
                          <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-300">61 - 90</td>
                          <td className="py-1.5 px-3 text-right text-slate-800 dark:text-slate-200 font-semibold">{formatCurrency(agingData.receipt_voucher.not_yet_due[2])}</td>
                          <td className="py-1.5 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.receipt_voucher.over_due[2])}</td>
                        </tr>
                        <tr className="hover:bg-slate-50/80">
                          <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-300">Over 91</td>
                          <td className="py-1.5 px-3 text-right text-slate-800 dark:text-slate-200 font-semibold">{formatCurrency(agingData.receipt_voucher.not_yet_due[3])}</td>
                          <td className="py-1.5 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.receipt_voucher.over_due[3])}</td>
                        </tr>
                        <tr className="bg-amber-50 dark:bg-amber-950/30 font-bold border-b-2 border-slate-300 dark:border-slate-700">
                          <td className="py-2 px-2 text-center font-sans text-slate-800 dark:text-slate-200">*** รวม (Total) ***</td>
                          <td className="py-2 px-3 text-right text-emerald-700 dark:text-emerald-400">{formatCurrency(agingData.receipt_voucher.total_not_yet_due)}</td>
                          <td className="py-2 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.receipt_voucher.total_over_due)}</td>
                        </tr>

                        {/* Cheque Rows */}
                        <tr className="bg-slate-50 dark:bg-slate-900/60 font-medium">
                          <td rowSpan={5} className="py-2 px-3 align-top font-bold text-slate-900 dark:text-slate-100 font-sans border-r border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/80">
                            เช็คจ่าย<br />(Cheque)
                          </td>
                          <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-300">1 - 30</td>
                          <td className="py-1.5 px-3 text-right text-slate-800 dark:text-slate-200 font-semibold">{formatCurrency(agingData.cheque.not_yet_due[0])}</td>
                          <td className="py-1.5 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.cheque.over_due[0])}</td>
                        </tr>
                        <tr className="hover:bg-slate-50/80">
                          <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-300">31 - 60</td>
                          <td className="py-1.5 px-3 text-right text-slate-800 dark:text-slate-200 font-semibold">{formatCurrency(agingData.cheque.not_yet_due[1])}</td>
                          <td className="py-1.5 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.cheque.over_due[1])}</td>
                        </tr>
                        <tr className="hover:bg-slate-50/80">
                          <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-300">61 - 90</td>
                          <td className="py-1.5 px-3 text-right text-slate-800 dark:text-slate-200 font-semibold">{formatCurrency(agingData.cheque.not_yet_due[2])}</td>
                          <td className="py-1.5 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.cheque.over_due[2])}</td>
                        </tr>
                        <tr className="hover:bg-slate-50/80">
                          <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-300">Over 91</td>
                          <td className="py-1.5 px-3 text-right text-slate-800 dark:text-slate-200 font-semibold">{formatCurrency(agingData.cheque.not_yet_due[3])}</td>
                          <td className="py-1.5 px-3 text-right text-red-600 dark:text-red-400 font-bold">{formatCurrency(agingData.cheque.over_due[3])}</td>
                        </tr>
                        <tr className="bg-amber-50 dark:bg-amber-950/30 font-bold">
                          <td className="py-2 px-2 text-center font-sans text-slate-800 dark:text-slate-200">*** รวม (Total) ***</td>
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
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between bg-pink-50 dark:bg-pink-950/40 p-2.5 rounded border border-pink-200 dark:border-pink-900 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-pink-900 dark:text-pink-300">
                      F10 — ยอดเงินและต้นทุนตาม P.O./เลขคัสซี (P.O. By Serial Amount — SCRDA08)
                    </span>
                    {criteriaFrame && (
                      <span className="font-mono font-bold px-2 py-0.5 bg-pink-200 dark:bg-pink-900 text-pink-800 dark:text-pink-200 rounded">
                        คัสซี: {criteriaFrame}
                      </span>
                    )}
                    {poChassisAmountStyle && (
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        รุ่น/สไตล์: {poChassisAmountStyle}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-pink-700 dark:text-pink-400 mt-0.5">
                    ตรวจสอบราคาต้นทุน (Unit Cost), ยอดเงินสั่งซื้อ (Amount) และยอดคงเหลือตามเลขตัวถัง/คัสซี
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-600 dark:text-slate-400 font-medium">ยอดเงินรวม:</span>
                  <span className="font-mono font-bold text-sm text-pink-700 dark:text-pink-300 bg-white dark:bg-slate-900 px-2.5 py-0.5 rounded border border-pink-200 dark:border-pink-900 shadow-sm">
                    {formatCurrency(poChassisTotalAmount)}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
                <Table>
                  <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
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
                    ) : poChassisAmountList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                          {criteriaFrame ? `ไม่พบข้อมูลสำหรับเลขคัสซี ${criteriaFrame}` : "กรุณากรอกเลขคัสซี (Frame No.) ในแถบค้นหาด้านบนเพื่อดูข้อมูล"}
                        </TableCell>
                      </TableRow>
                    ) : (
                      poChassisAmountList.map((it, idx) => (
                        <TableRow key={idx} className="h-8 hover:bg-slate-50 dark:hover:bg-slate-800/50 divide-x divide-slate-200 dark:divide-slate-800 font-mono">
                          <TableCell className="text-center text-slate-500">{idx + 1}</TableCell>
                          <TableCell className="text-center font-bold text-pink-700">{it.doc_code}</TableCell>
                          <TableCell className="text-center font-bold">{it.doc_po_no}</TableCell>
                          <TableCell className="text-center">{it.doc_date_formatted}</TableCell>
                          <TableCell className="font-sans text-slate-800 dark:text-slate-100 font-medium">{it.product_name}</TableCell>
                          <TableCell className="text-right">{it.po_qty1}</TableCell>
                          <TableCell className="text-right">{it.po_qty2}</TableCell>
                          <TableCell className="text-right">{formatCurrency(it.unit_cost)}</TableCell>
                          <TableCell className="text-right font-bold text-slate-900 dark:text-slate-50">{formatCurrency(it.amount)}</TableCell>
                          <TableCell className="text-right font-bold text-blue-700 dark:text-blue-400">{it.balance_qty1}</TableCell>
                          <TableCell className="text-right">{it.balance_qty2}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* ═════════════════ F11: Cheques by Due Date (SCRDA06) ═════════════════ */}
          {activeTab === "F11" && (
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between bg-teal-50 dark:bg-teal-950/40 p-2.5 rounded border border-teal-200 dark:border-teal-900 text-xs">
                <div>
                  <span className="font-bold text-teal-900 dark:text-teal-300">
                    F11 — รายการเช็คตามวันครบกำหนด (Cheques by Due Date — SCRDA06)
                  </span>
                  <p className="text-[11px] text-teal-700 dark:text-teal-400 mt-0.5">
                    ตรวจสอบรายการเช็ครอจ่ายและเช็คจ่ายแล้วตามช่วงวันที่ครบกำหนด (Due Date / Bank / Cheque No.)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-600 dark:text-slate-400 font-medium">ยอดเงินเช็ครวม:</span>
                  <span className="font-mono font-bold text-sm text-teal-700 dark:text-teal-300 bg-white dark:bg-slate-900 px-2.5 py-0.5 rounded border border-teal-200 dark:border-teal-900 shadow-sm">
                    {formatCurrency(chequesTotalAmount)}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
                <Table>
                  <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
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
                    ) : chequesList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                          ไม่พบรายการเช็คตามเงื่อนไขที่ระบุ
                        </TableCell>
                      </TableRow>
                    ) : (
                      chequesList.map((it, idx) => (
                        <TableRow key={idx} className="h-8 hover:bg-slate-50 dark:hover:bg-slate-800/50 divide-x divide-slate-200 dark:divide-slate-800 font-mono">
                          <TableCell className="text-center text-slate-500">{idx + 1}</TableCell>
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
                      ))
                    )}
                  </TableBody>
                </Table>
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

        {/* ── 5. Bottom Pinned Status & Key Shortcuts Bar ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-2 flex flex-wrap items-center justify-between text-xs gap-2">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-500 text-[11px]">เจ้าหนี้ที่เลือก:</span>
            <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
              {criteriaVendorCode || "-"}
            </span>
            {criteriaVendorName && (
              <span className="text-slate-700 dark:text-slate-300 font-semibold truncate max-w-xs">
                — {criteriaVendorName}
              </span>
            )}
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="font-semibold text-slate-500 text-[11px]">คัสซี:</span>
            <span className="font-mono font-bold text-indigo-700 dark:text-indigo-400">
              {criteriaFrame || "-"}
            </span>
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
              [F1] รายชื่อ | [F2] ค้างรับ | [F3] สเตทเมนต์ | [F4] คัสซี | [F5] ทั่วไป | [F6] หนี้ค้าง | [F7] เคลื่อนไหว | [F8] สรุป | [F9] อายุหนี้ | [F10] เงินคัสซี | [F11] เช็ค | [F12] จบงาน
            </span>
          </div>
        </div>

      </div>

      {/* ── 6. Vendor Search Modal Dialog (เหมือน APM260) ── */}
      <Dialog open={isLookupOpen} onOpenChange={setIsLookupOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900">
          <DialogHeader className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
            <div className="flex items-center justify-between">
              <div>
                <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Search className="w-4 h-4 text-blue-600" />
                  ค้นหารหัสผู้จำหน่าย / เจ้าหนี้การค้า (Vendor Search Modal — F2 / F4)
                </DialogTitle>
                <DialogDescription className="text-[11px] text-slate-500 mt-0.5">
                  พิมพ์รหัสเจ้าหนี้, ชื่อภาษาไทย, ชื่อภาษาอังกฤษ หรือ ที่อยู่ เพื่อค้นหาด่วน
                </DialogDescription>
              </div>
            </div>
            {/* Live Search Input */}
            <div className="relative mt-3">
              <Input
                autoFocus
                value={lookupQuery}
                onChange={(e) => {
                  setLookupQuery(e.target.value)
                  setHighlightedIndex(0)
                }}
                placeholder="พิมพ์ค้นหา เช่น 30001, ตรีเพชร, 01..."
                className="h-9 text-xs pl-8 bg-white dark:bg-slate-800 border-slate-300 font-medium"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
            </div>
          </DialogHeader>

          {/* Modal Results Table */}
          <div className="flex-1 overflow-auto p-4 max-h-[55vh]">
            <Table>
              <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 sticky top-0 z-10">
                <TableRow className="h-8 text-[11px] font-semibold divide-x divide-slate-200 dark:divide-slate-700">
                  <TableHead className="w-12 text-center">#</TableHead>
                  <TableHead className="w-16 text-center">สถานะ</TableHead>
                  <TableHead className="w-24 text-center">รหัสเจ้าหนี้</TableHead>
                  <TableHead className="min-w-[200px]">ชื่อภาษาไทย</TableHead>
                  <TableHead className="min-w-[180px]">ชื่อภาษาอังกฤษ</TableHead>
                  <TableHead className="min-w-[220px]">ที่อยู่</TableHead>
                  <TableHead className="w-16 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                {loadingLookup ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-40 text-center text-slate-400">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                      กำลังโหลดข้อมูลเจ้าหนี้...
                    </TableCell>
                  </TableRow>
                ) : filteredLookupList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-32 text-center text-slate-400">
                      ไม่พบข้อมูลเจ้าหนี้ที่ตรงกับคำค้นหา &quot;{lookupQuery}&quot;
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredLookupList.slice(0, 100).map((v, idx) => {
                    const isHighlighted = idx === highlightedIndex
                    return (
                      <TableRow
                        key={v.vendor_code}
                        onClick={() => handleSelectVendor(v)}
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        className={cn(
                          "h-9 cursor-pointer transition-colors divide-x divide-slate-200 dark:divide-slate-800",
                          isHighlighted
                            ? "bg-blue-100/70 dark:bg-blue-950/80 font-semibold"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        )}
                      >
                        <TableCell className="text-center font-mono text-[11px] text-slate-500">
                          {idx + 1}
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
                        <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                          {v.vendor_code}
                        </TableCell>
                        <TableCell className="text-slate-800 dark:text-slate-100">
                          {v.thai_name || "-"}
                        </TableCell>
                        <TableCell className="text-slate-600 dark:text-slate-300">
                          {v.eng_name || "-"}
                        </TableCell>
                        <TableCell className="text-slate-600 dark:text-slate-400 truncate max-w-[220px]">
                          {v.full_address || "-"}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            type="button"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleSelectVendor(v)
                            }}
                            className="h-6 px-2 text-[10px] bg-blue-600 hover:bg-blue-700 text-white"
                          >
                            เลือก
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Modal Footer */}
          <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between text-xs">
            <span className="text-slate-500 text-[11px]">
              พบ {filteredLookupList.length} รายการ (แสดงสูงสุด 100 รายการ) • กด ↑ ↓ และ Enter เพื่อเลือก
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsLookupOpen(false)}
              className="text-xs h-7"
            >
              ปิดหน้าต่าง (Esc)
            </Button>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  )
}
