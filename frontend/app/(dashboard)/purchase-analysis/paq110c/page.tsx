"use client"

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react"
import { useRouter } from "next/navigation"
import {
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Building2,
  Package,
  Calendar,
  Car,
  Trophy,
  BarChart3,
  Layers,
  LogOut,
  ArrowLeft,
  X,
  Receipt,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"
const PAGE_SIZE = 10

interface LookupOption {
  code: string
  name: string
  company_code?: string
  branch_code?: string
}

// ── 14 Function Keys from AS/400 PAQ110S.src ──
type FKeyType =
  | "F1"   // SFL01: Search Vendor Name (ค้นหาชื่อเจ้าหนี้)
  | "F2"   // SFL02: Search Product Name (ค้นหาชื่อสินค้า)
  | "F3"   // SFL03: Received By Date (ใบรับตามวันที่)
  | "F4"   // SFL04: Receipt By Engine/Date (รับตามคัสซี/วันที่)
  | "F5"   // SFL05: Receipt By Vendor (รับตามเจ้าหนี้ เดือนนี้/สะสม YTD)
  | "F6"   // SFL06: Receipt By Product (รับตามสินค้า เดือนนี้/สะสม YTD)
  | "F7"   // SFL07: Receipt By Engine (รับตามคัสซี เดือนนี้/สะสม YTD)
  | "F8"   // SFL08: Summary By Vendor (สรุปยอดเจ้าหนี้ 12 เดือน ปีนี้/ปีก่อน)
  | "F9"   // SFL09: Summary By Product (สรุปยอดสินค้า 12 เดือน ปีนี้/ปีก่อน)
  | "F10"  // SFL10: Top Ranking By Vendor (จัดอันดับเจ้าหนี้)
  | "F11"  // SFL11: Top Ranking By Product (จัดอันดับสินค้า)
  | "F13"  // SFL13: Top Ranking By Engine (จัดอันดับคัสซี)
  | "F14"  // SFL14: All Receipt By Engine (ประวัติรับคัสซีทั้งหมด)

interface VendorLookupItem {
  status: string
  vendor_code: string
  vendor_name: string
  eng_name: string
  address: string
  full_address: string
  vendor_type: string
  contact_person: string
  receipt_count: number
  total_amount: number
}

interface ProductLookupItem {
  status: string
  item_class: string
  item_code: string
  item_name: string
  conv_qty: number
  unit1: string
  unit2: string
}

interface ChassisLookupItem {
  frame_no: string
  engine_no: string
  item_code: string
  item_name: string
  color_code: string
  vendor_code: string
  vendor_name: string
  receipt_date_formatted: string
}

export default function PAQ110CPage() {
  const router = useRouter()

  // ── 1. Active F-Key Tab & Drill-down History (Starts null like APQ110C in Image 1) ──
  const [activeTab, setActiveTab] = useState<FKeyType | null>(null)
  const [previousTab, setPreviousTab] = useState<FKeyType | null>(null)
  const isBackNavigatingRef = useRef(false)

  // ── 2. Lookup Options from BIKCDE ──
  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
    { code: "77", name: "บ.ระยองอีซูซุ บอดี้แอนด์เพ้นท์" },
    { code: "01", name: "บริษัท ระยองอีซูซุเซลส์ จำกัด" },
  ])
  const [branches, setBranches] = useState<LookupOption[]>([
    { code: "00", name: "สำนักงานใหญ่", company_code: "99" },
    { code: "01", name: "สาขาปลวกแดง", company_code: "99" },
    { code: "02", name: "ศูนย์บริการซ่อมสี", company_code: "99" },
  ])
  const [departments, setDepartments] = useState<LookupOption[]>([
    { code: "00", name: "ส่วนกลาง" },
    { code: "01", name: "รถยนต์" },
    { code: "03", name: "บริการรถเล็ก" },
    { code: "11", name: "ฝ่ายขาย" },
    { code: "19", name: "ฝ่ายขายรถใหญ่" },
  ])
  const [docTypes, setDocTypes] = useState<LookupOption[]>([
    { code: "611", name: "เอกสารการรับสินค้า (รถยนต์)" },
    { code: "612", name: "เอกสารการรับสินค้า (สั่งผลิต)" },
    { code: "613", name: "เอกสารใบรับของแถม" },
    { code: "614", name: "เอกสารใบรับสินค้าอื่นๆ" },
    { code: "251", name: "ลดหนี้-ปรับราคาซื้อ" },
    { code: "253", name: "ลดหนี้-ส่งคืนสินค้าผู้ขาย" },
    { code: "254", name: "ลดหนี้-ยกเลิกใบรับสินค้า" },
  ])

  // ── 3. Filter Criteria States (SCRN01 / SCRCFM Parameters + Image 2 Layout) ──
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterDept, setFilterDept] = useState("ALL")
  const [filterDocCode, setFilterDocCode] = useState("ALL")
  const [filterDateFrom, setFilterDateFrom] = useState("01/01/26")
  const [filterDateTo, setFilterDateTo] = useState("29/10/26")
  const [criteriaMonthYear, setCriteriaMonthYear] = useState("01/26")
  const [filterDocNo, setFilterDocNo] = useState("")

  // 3 Driver Lookups (VNO#, PRD#, SER#)
  const [criteriaVendorCode, setCriteriaVendorCode] = useState("")
  const [criteriaVendorName, setCriteriaVendorName] = useState("")
  const [criteriaProductCode, setCriteriaProductCode] = useState("")
  const [criteriaProductName, setCriteriaProductName] = useState("")
  const [criteriaFrame, setCriteriaFrame] = useState("")

  const lastSearchedVendorRef = useRef<string>("")
  const lastSearchedProductRef = useRef<string>("")
  const lastSearchedFrameRef = useRef<string>("")

  // ── 4. Data & Pagination States ──
  const [loading, setLoading] = useState(false)
  const [items, setItems] = useState<any[]>([])
  const [summaryMeta, setSummaryMeta] = useState<Record<string, any>>({})
  const [page, setPage] = useState(1)

  // ── 5. Lookup Modal States (F1 Vendor, F2 Product, F4 Chassis, Receipt Detail) ──
  const [isVendorModalOpen, setIsVendorModalOpen] = useState(false)
  const [vendorLookupQuery, setVendorLookupQuery] = useState("")
  const [vendorLookupList, setVendorLookupList] = useState<VendorLookupItem[]>([])
  const [loadingVendorLookup, setLoadingVendorLookup] = useState(false)

  const [isProductModalOpen, setIsProductModalOpen] = useState(false)
  const [productLookupQuery, setProductLookupQuery] = useState("")
  const [productLookupList, setProductLookupList] = useState<ProductLookupItem[]>([])
  const [loadingProductLookup, setLoadingProductLookup] = useState(false)

  const [isChassisModalOpen, setIsChassisModalOpen] = useState(false)
  const [chassisLookupQuery, setChassisLookupQuery] = useState("")
  const [chassisLookupList, setChassisLookupList] = useState<ChassisLookupItem[]>([])
  const [loadingChassisLookup, setLoadingChassisLookup] = useState(false)

  const [selectedReceiptDoc, setSelectedReceiptDoc] = useState<any | null>(null)
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false)

  // Filter branches by selected company
  const filteredBranches = useMemo(() => {
    if (!filterCompany || filterCompany === "ALL") return branches
    const matched = branches.filter(b => !b.company_code || b.company_code === filterCompany)
    return matched.length > 0 ? matched : branches
  }, [branches, filterCompany])

  // Load initial lookups from BIKCDE
  useEffect(() => {
    const loadLookups = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/v1/rec/paq110/lookups`)
        if (res.ok) {
          const data = await res.json()
          if (data.companies?.length) setCompanies(data.companies)
          if (data.branches?.length) setBranches(data.branches)
          if (data.departments?.length) setDepartments(data.departments)
          if (data.doc_types?.length) setDocTypes(data.doc_types)
        }
      } catch (e) {
        console.error("Failed to load PAQ110 lookups", e)
      }
    }
    loadLookups()
  }, [])

  // ── 6. Main Data Fetcher ──
  const fetchInquiryData = useCallback(
    async (
      overrideTab?: FKeyType | null,
      overrides?: {
        vendorCode?: string
        productCode?: string
        frameNo?: string
        docNo?: string
      }
    ) => {
      const targetTab = overrideTab !== undefined ? overrideTab : activeTab
      if (!targetTab) return
      setLoading(true)
      try {
        const q = new URLSearchParams()
        q.set("tab", targetTab)
        if (filterCompany && filterCompany !== "ALL") q.set("company_code", filterCompany)
        if (filterBranch && filterBranch !== "ALL") q.set("branch_code", filterBranch)
        if (filterDept && filterDept !== "ALL") q.set("dept_code", filterDept)
        if (filterDocCode && filterDocCode !== "ALL") q.set("doc_code", filterDocCode)
        if (filterDateFrom.trim()) q.set("from_date", filterDateFrom.trim())
        if (filterDateTo.trim()) q.set("to_date", filterDateTo.trim())
        if (criteriaMonthYear.trim()) q.set("month_year", criteriaMonthYear.trim())

        const vCode = overrides?.vendorCode !== undefined ? overrides.vendorCode : criteriaVendorCode
        const pCode = overrides?.productCode !== undefined ? overrides.productCode : criteriaProductCode
        const fNo = overrides?.frameNo !== undefined ? overrides.frameNo : criteriaFrame
        const dNo = overrides?.docNo !== undefined ? overrides.docNo : filterDocNo

        if (vCode.trim()) q.set("vendor_code", vCode.trim())
        if (pCode.trim()) q.set("product_code", pCode.trim())
        if (fNo.trim()) q.set("frame_no", fNo.trim())
        if (dNo.trim()) q.set("doc_no", dNo.trim())
        q.set("limit", "1000")

        const res = await fetch(`${API_BASE}/api/v1/rec/paq110?${q.toString()}`)
        if (res.ok) {
          const data = await res.json()
          setItems(data.items || [])
          setSummaryMeta(data)
          setPage(1)
        }
      } catch (err) {
        console.error("Failed to load PAQ110 inquiry data", err)
      } finally {
        setLoading(false)
      }
    },
    [
      activeTab,
      filterCompany,
      filterBranch,
      filterDept,
      filterDocCode,
      filterDateFrom,
      filterDateTo,
      criteriaMonthYear,
      criteriaVendorCode,
      criteriaProductCode,
      criteriaFrame,
      filterDocNo,
    ]
  )

  useEffect(() => {
    if (!activeTab) return
    if (isBackNavigatingRef.current) {
      isBackNavigatingRef.current = false
      return
    }
    const isCompleteOrEmptyDate = (val: string) => {
      const trimmed = val.trim()
      if (!trimmed) return true
      return /^\d{2}\/\d{2}\/\d{2,4}$/.test(trimmed) || /^\d{6,8}$/.test(trimmed)
    }
    const isCompleteOrEmptyMonthYear = (val: string) => {
      const trimmed = val.trim()
      if (!trimmed) return true
      return /^\d{2}\/\d{2}$/.test(trimmed) || /^\d{4}$/.test(trimmed)
    }
    if (
      !isCompleteOrEmptyDate(filterDateFrom) ||
      !isCompleteOrEmptyDate(filterDateTo) ||
      !isCompleteOrEmptyMonthYear(criteriaMonthYear)
    ) {
      return
    }
    fetchInquiryData(activeTab)
  }, [
    activeTab,
    filterCompany,
    filterBranch,
    filterDept,
    filterDocCode,
    filterDateFrom,
    filterDateTo,
    criteriaMonthYear,
  ])

  const handleExecuteSearch = () => {
    if (!activeTab) {
      const autoTab: FKeyType = criteriaVendorCode.trim()
        ? "F5"
        : criteriaProductCode.trim()
        ? "F6"
        : criteriaFrame.trim()
        ? "F4"
        : "F3"
      isBackNavigatingRef.current = true
      setActiveTab(autoTab)
      fetchInquiryData(autoTab)
      return
    }
    fetchInquiryData(activeTab)
  }

  const handleClearCriteria = () => {
    setFilterCompany("99")
    setFilterBranch("00")
    setFilterDept("ALL")
    setFilterDocCode("ALL")
    setFilterDateFrom("01/01/26")
    setFilterDateTo("29/10/26")
    setCriteriaMonthYear("01/26")
    setFilterDocNo("")
    setCriteriaVendorCode("")
    setCriteriaVendorName("")
    setCriteriaProductCode("")
    setCriteriaProductName("")
    setCriteriaFrame("")
    lastSearchedVendorRef.current = ""
    lastSearchedProductRef.current = ""
    lastSearchedFrameRef.current = ""
    setPreviousTab(null)
    setActiveTab(null)
    setItems([])
    setSummaryMeta({})
    setPage(1)
  }

  // ── 7. Drill-down Helpers (Interactive Table Links like Image 2) ──
  const handleDrillDownVendor = (vendorCode: string, vendorName?: string, targetFKey: FKeyType = "F5") => {
    if (!vendorCode) return
    setPreviousTab(activeTab)
    setCriteriaVendorCode(vendorCode)
    if (vendorName) setCriteriaVendorName(vendorName)
    isBackNavigatingRef.current = true
    setActiveTab(targetFKey)
    fetchInquiryData(targetFKey, { vendorCode })
  }

  const handleDrillDownProduct = (itemCode: string, itemName?: string, targetFKey: FKeyType = "F6") => {
    if (!itemCode) return
    setPreviousTab(activeTab)
    setCriteriaProductCode(itemCode)
    if (itemName) setCriteriaProductName(itemName)
    isBackNavigatingRef.current = true
    setActiveTab(targetFKey)
    fetchInquiryData(targetFKey, { productCode: itemCode })
  }

  const handleDrillDownChassis = (frameNo: string, targetFKey: FKeyType = "F4") => {
    if (!frameNo) return
    setPreviousTab(activeTab)
    setCriteriaFrame(frameNo)
    isBackNavigatingRef.current = true
    setActiveTab(targetFKey)
    fetchInquiryData(targetFKey, { frameNo })
  }

  const handleBackToPreviousTab = () => {
    if (!previousTab) return
    const prev = previousTab
    setPreviousTab(null)
    isBackNavigatingRef.current = true
    setActiveTab(prev)
    fetchInquiryData(prev)
  }

  const handleOpenReceiptDetail = (row: any) => {
    setSelectedReceiptDoc(row)
    setIsReceiptModalOpen(true)
  }

  // ── 8. Lookup Modal Handlers (F1 Vendor, F2 Product, F4 Chassis) ──
  const handleOpenVendorModal = async (qOverride?: string) => {
    setIsVendorModalOpen(true)
    const q = qOverride !== undefined ? qOverride : ""
    setVendorLookupQuery(q)
    setLoadingVendorLookup(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/rec/paq110?tab=F1&search=${encodeURIComponent(q)}&limit=200`)
      if (res.ok) {
        const data = await res.json()
        setVendorLookupList(data.items || [])
      }
    } catch (e) {
      console.error("Failed to load vendor lookup", e)
    } finally {
      setLoadingVendorLookup(false)
    }
  }

  const handleSelectVendorFromModal = (v: VendorLookupItem) => {
    setCriteriaVendorCode(v.vendor_code)
    setCriteriaVendorName(v.vendor_name)
    lastSearchedVendorRef.current = v.vendor_code.trim().toUpperCase()
    setIsVendorModalOpen(false)
    if (activeTab) {
      fetchInquiryData(activeTab, { vendorCode: v.vendor_code })
    }
  }

  const handleLookupVendorByCode = async (code: string, executeSearch = true) => {
    const cleanCode = code.trim().toUpperCase()
    if (!cleanCode) {
      setCriteriaVendorName("")
      if (executeSearch && activeTab) {
        fetchInquiryData(activeTab, { vendorCode: "" })
      }
      return
    }
    try {
      const res = await fetch(`${API_BASE}/api/v1/rec/paq110?tab=F1&search=${encodeURIComponent(cleanCode)}&limit=5`)
      if (res.ok) {
        const data = await res.json()
        const exact = (data.items || []).find(
          (v: VendorLookupItem) => v.vendor_code.toUpperCase() === cleanCode
        ) || data.items?.[0]
        if (exact) {
          setCriteriaVendorCode(exact.vendor_code)
          setCriteriaVendorName(exact.vendor_name || "")
        } else {
          setCriteriaVendorName("")
        }
      }
    } catch (e) {
      console.error("Vendor code lookup failed", e)
    }
    if (executeSearch) {
      const targetTab = activeTab || "F3"
      if (!activeTab) setActiveTab(targetTab)
      fetchInquiryData(targetTab, { vendorCode: cleanCode })
    }
  }

  const handleOpenProductModal = async (qOverride?: string) => {
    setIsProductModalOpen(true)
    const q = qOverride !== undefined ? qOverride : ""
    setProductLookupQuery(q)
    setLoadingProductLookup(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/rec/paq110?tab=F2&search=${encodeURIComponent(q)}&limit=200`)
      if (res.ok) {
        const data = await res.json()
        setProductLookupList(data.items || [])
      }
    } catch (e) {
      console.error("Failed to load product lookup", e)
    } finally {
      setLoadingProductLookup(false)
    }
  }

  const handleSelectProductFromModal = (p: ProductLookupItem) => {
    setCriteriaProductCode(p.item_code)
    setCriteriaProductName(p.item_name)
    lastSearchedProductRef.current = p.item_code.trim().toUpperCase()
    setIsProductModalOpen(false)
    if (activeTab) {
      fetchInquiryData(activeTab, { productCode: p.item_code })
    }
  }

  const handleLookupProductByCode = async (code: string, executeSearch = true) => {
    const cleanCode = code.trim().toUpperCase()
    if (!cleanCode) {
      setCriteriaProductName("")
      if (executeSearch && activeTab) {
        fetchInquiryData(activeTab, { productCode: "" })
      }
      return
    }
    try {
      const res = await fetch(`${API_BASE}/api/v1/rec/paq110?tab=F2&search=${encodeURIComponent(cleanCode)}&limit=5`)
      if (res.ok) {
        const data = await res.json()
        const exact = (data.items || []).find(
          (p: ProductLookupItem) => p.item_code.toUpperCase() === cleanCode
        ) || data.items?.[0]
        if (exact) {
          setCriteriaProductCode(exact.item_code)
          setCriteriaProductName(exact.item_name || "")
        } else {
          setCriteriaProductName("")
        }
      }
    } catch (e) {
      console.error("Product code lookup failed", e)
    }
    if (executeSearch) {
      const targetTab = activeTab || "F3"
      if (!activeTab) setActiveTab(targetTab)
      fetchInquiryData(targetTab, { productCode: cleanCode })
    }
  }

  const handleOpenChassisModal = async (qOverride?: string) => {
    setIsChassisModalOpen(true)
    const q = qOverride !== undefined ? qOverride : ""
    setChassisLookupQuery(q)
    setLoadingChassisLookup(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/rec/paq110?tab=CHASSIS_LOOKUP&search=${encodeURIComponent(q)}&limit=200`)
      if (res.ok) {
        const data = await res.json()
        setChassisLookupList(data.items || [])
      }
    } catch (e) {
      console.error("Failed to load chassis lookup", e)
    } finally {
      setLoadingChassisLookup(false)
    }
  }

  const handleSelectChassisFromModal = (c: ChassisLookupItem) => {
    setCriteriaFrame(c.frame_no)
    lastSearchedFrameRef.current = c.frame_no.trim().toUpperCase()
    setIsChassisModalOpen(false)
    if (activeTab) {
      fetchInquiryData(activeTab, { frameNo: c.frame_no })
    }
  }

  // ── Auto-search on typing complete (450ms debounce) for Vendor, Product, and Chassis ──
  useEffect(() => {
    if (!activeTab) return
    const clean = criteriaProductCode.trim().toUpperCase()
    if (clean === lastSearchedProductRef.current) return
    const timer = setTimeout(() => {
      lastSearchedProductRef.current = clean
      handleLookupProductByCode(clean, true)
    }, 450)
    return () => clearTimeout(timer)
  }, [criteriaProductCode, activeTab])

  useEffect(() => {
    if (!activeTab) return
    const clean = criteriaVendorCode.trim().toUpperCase()
    if (clean === lastSearchedVendorRef.current) return
    const timer = setTimeout(() => {
      lastSearchedVendorRef.current = clean
      handleLookupVendorByCode(clean, true)
    }, 450)
    return () => clearTimeout(timer)
  }, [criteriaVendorCode, activeTab])

  useEffect(() => {
    if (!activeTab) return
    const clean = criteriaFrame.trim().toUpperCase()
    if (clean === lastSearchedFrameRef.current) return
    const timer = setTimeout(() => {
      lastSearchedFrameRef.current = clean
      fetchInquiryData(activeTab, { frameNo: clean })
    }, 450)
    return () => clearTimeout(timer)
  }, [criteriaFrame, activeTab])

  // ── 9. Global Keyboard Shortcuts (F1 - F14) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isVendorModalOpen || isProductModalOpen || isChassisModalOpen || isReceiptModalOpen) {
        return
      }
      if (e.key === "F1" && e.shiftKey) {
        e.preventDefault()
        setActiveTab("F13")
      } else if (e.key === "F2" && e.shiftKey) {
        e.preventDefault()
        setActiveTab("F14")
      } else if (e.key === "F1") {
        e.preventDefault()
        handleOpenVendorModal()
      } else if (e.key === "F2") {
        e.preventDefault()
        handleOpenProductModal()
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
        if (previousTab) {
          handleBackToPreviousTab()
        } else {
          router.push("/purchase-analysis")
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    isVendorModalOpen,
    isProductModalOpen,
    isChassisModalOpen,
    isReceiptModalOpen,
    previousTab,
    router,
  ])

  // ── 10. Enrich F3/F4 Items with Primary-Key Grouping & Cumulative Total on Last Row of Group ──
  const enrichedItems = useMemo(() => {
    if (activeTab !== "F3" && activeTab !== "F4") return items
    // F3: Group by Product (Item Code within Vendor) so cumulative total sums at last row of each product
    // F4: Group by Chassis / Frame No.
    const getGroupKey = (row: any) =>
      activeTab === "F4"
        ? String(row.frame_no || "").trim()
        : `${String(row.vendor_code || "").trim()}__${String(row.item_code || "").trim()}`

    const groupCostMap: Record<string, number> = {}
    const groupQty1Map: Record<string, number> = {}
    const groupCountMap: Record<string, number> = {}
    for (const it of items) {
      const gKey = getGroupKey(it)
      groupCostMap[gKey] = (groupCostMap[gKey] || 0) + Number(it.cost_amount || 0)
      groupQty1Map[gKey] = (groupQty1Map[gKey] || 0) + Number(it.qty1 || 0)
      groupCountMap[gKey] = (groupCountMap[gKey] || 0) + 1
    }
    let groupIdx = 0
    return items.map((it, idx) => {
      const gKey = getGroupKey(it)
      const prevKey = idx > 0 ? getGroupKey(items[idx - 1]) : null
      const nextKey = idx < items.length - 1 ? getGroupKey(items[idx + 1]) : null
      const isFirstOfGroup = idx === 0 || gKey !== prevKey
      const isLastOfGroup = idx === items.length - 1 || gKey !== nextKey
      if (idx > 0 && isFirstOfGroup) {
        groupIdx += 1
      }
      return {
        ...it,
        is_first_of_date: isFirstOfGroup,
        is_last_of_date: isLastOfGroup,
        date_group_index: groupIdx,
        daily_cost_amount: groupCostMap[gKey] || 0,
        daily_qty1: groupQty1Map[gKey] || 0,
        daily_count: groupCountMap[gKey] || 0,
      }
    })
  }, [items, activeTab])

  // ── Pagination Slice (Rule 12: PAGE_SIZE = 10, except F8/F9 which show all 12 months) ──
  const effectivePageSize = activeTab === "F8" || activeTab === "F9" ? 12 : PAGE_SIZE
  const totalPages = Math.max(1, Math.ceil(enrichedItems.length / effectivePageSize))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * effectivePageSize
    return enrichedItems.slice(start, start + effectivePageSize)
  }, [enrichedItems, page, effectivePageSize])

  // ── 11. Excel Export ──
  const handleExportExcel = () => {
    let headers: string[] = []
    let rows: (string | number | null | undefined)[][] = []
    let title = `สอบถามข้อมูลระบบวิเคราะห์การรับสินค้า (${activeTab})`

    if (activeTab === "F3") {
      title = "รายการรับสินค้าตามเจ้าหนี้และสินค้า (F3)"
      headers = ["#", "รหัสเจ้าหนี้", "ชื่อเจ้าหนี้การค้า", "รหัสสินค้า", "ชื่อสินค้า", "วันที่รับ", "ประเภทการรับ", "เลขที่ใบรับ", "เลขคัสซี / ตัวถัง", "สี", "จำนวนรับ #1", "จำนวนรับ #2", "มูลค่าต้นทุน (บาท)", "ยอดสะสมสินค้า (บาท)"]
      rows = enrichedItems.map((r, i) => [
        i + 1,
        r.is_first_of_date ? r.vendor_code : "",
        r.is_first_of_date ? r.vendor_name : "",
        r.item_code,
        r.item_name,
        r.doc_date_formatted || "-",
        r.doc_type_label || r.doc_code,
        r.doc_no_formatted || r.doc_no,
        r.frame_no || "-",
        r.color_name || r.color_code || "-",
        r.qty1 || 0,
        r.qty2 || 0,
        r.cost_amount || 0,
        r.is_last_of_date ? r.daily_cost_amount || 0 : "",
      ])
    } else if (activeTab === "F4") {
      title = "รายการรับตามคัสซีและวันที่ (F4)"
      headers = ["#", "เลขคัสซี / ตัวถัง", "วันที่รับ", "ประเภทการรับ", "เลขที่ใบรับ", "รหัสเจ้าหนี้", "ชื่อเจ้าหนี้การค้า", "รหัสสินค้า - ชื่อสินค้า", "สี", "จำนวนรับ #1", "จำนวนรับ #2", "มูลค่าต้นทุน (บาท)", "ยอดสะสม (บาท)"]
      rows = enrichedItems.map((r, i) => [
        i + 1,
        r.is_first_of_date ? r.frame_no || "-" : "",
        r.doc_date_formatted || "-",
        r.doc_type_label || r.doc_code,
        r.doc_no_formatted || r.doc_no,
        r.vendor_code,
        r.vendor_name,
        `${r.item_code} - ${r.item_name}`,
        r.color_name || r.color_code || "-",
        r.qty1 || 0,
        r.qty2 || 0,
        r.cost_amount || 0,
        r.is_last_of_date ? r.daily_cost_amount || 0 : "",
      ])
    } else if (activeTab === "F5" || activeTab === "F6" || activeTab === "F7") {
      title = `ยอดรับสินค้ารายเดือนและสะสม YTD (${activeTab} - งวด ${criteriaMonthYear})`
      if (activeTab === "F5") {
        headers = ["#", "เจ้าหนี้การค้า", "รหัสสินค้า", "รายละเอียดสินค้า", "หมวด", "สี", "เดือนนี้ #1", "เดือนนี้ #2", "มูลค่าเดือนนี้ (บาท)", "มูลค่าสะสม YTD (บาท)"]
        rows = items.map((r, i) => [
          i + 1,
          `${r.vendor_code || ""} ${r.vendor_name || ""}`.trim() || "-",
          r.item_code,
          r.item_name,
          r.item_class || "-",
          r.color_name || r.color_code || "-",
          r.mtd_qty1 || 0,
          r.mtd_qty2 || 0,
          r.mtd_amount || 0,
          r.ytd_amount || 0,
        ])
      } else if (activeTab === "F7") {
        headers = ["#", "เลขคัสซี / เครื่องยนต์", "รหัสสินค้า", "รายละเอียดสินค้า", "หมวด", "สี", "เดือนนี้ #1", "เดือนนี้ #2", "มูลค่าเดือนนี้ (บาท)", "มูลค่าสะสม YTD (บาท)"]
        rows = items.map((r, i) => [
          i + 1,
          r.frame_no || "-",
          r.item_code,
          r.item_name,
          r.item_class || "-",
          r.color_name || r.color_code || "-",
          r.mtd_qty1 || 0,
          r.mtd_qty2 || 0,
          r.mtd_amount || 0,
          r.ytd_amount || 0,
        ])
      } else {
        headers = ["#", "รหัสสินค้า", "รายละเอียดสินค้า", "หมวด", "สี", "เดือนนี้ #1", "เดือนนี้ #2", "มูลค่าเดือนนี้ (บาท)", "มูลค่าสะสม YTD (บาท)"]
        rows = items.map((r, i) => [
          i + 1,
          r.item_code,
          r.item_name,
          r.item_class || "-",
          r.color_name || r.color_code || "-",
          r.mtd_qty1 || 0,
          r.mtd_qty2 || 0,
          r.mtd_amount || 0,
          r.ytd_amount || 0,
        ])
      }
    } else if (activeTab === "F8" || activeTab === "F9") {
      title = activeTab === "F8" ? "สรุปยอดรับตามเจ้าหนี้ 12 เดือน (F8)" : "สรุปยอดรับตามสินค้า 12 เดือน (F9)"
      headers = ["งวดเดือน", "ชื่อเดือน", "ปีนี้ จำนวน #1", "ปีนี้ จำนวน #2", "ปีนี้ มูลค่าต้นทุน", "ปีก่อน จำนวน #1", "ปีก่อน จำนวน #2", "ปีก่อน มูลค่าต้นทุน"]
      rows = items.map(r => [
        r.month_no,
        r.month_name,
        r.cur_qty1 || 0,
        r.cur_qty2 || 0,
        r.cur_cost || 0,
        r.last_qty1 || 0,
        r.last_qty2 || 0,
        r.last_cost || 0,
      ])
    } else if (activeTab === "F10" || activeTab === "F11" || activeTab === "F13") {
      title = `จัดอันดับยอดรับสูงสุด (${activeTab} - งวด ${criteriaMonthYear})`
      headers = ["อันดับปีนี้", "รหัส", "ชื่อเจ้าหนี้ / สินค้า / คัสซี", "ยอดเดือนนี้ (ปีนี้)", "ยอดสะสม YTD (ปีนี้)", "อันดับปีก่อน", "ยอดเดือนนี้ (ปีก่อน)", "ยอดสะสม YTD (ปีก่อน)"]
      rows = items.map(r => [
        r.cur_rank,
        r.vendor_code || r.item_code || r.frame_no,
        r.vendor_name || r.item_name || r.engine_no,
        r.cur_month_amount || 0,
        r.cur_ytd_amount || 0,
        r.last_rank || "-",
        r.last_month_amount || 0,
        r.last_ytd_amount || 0,
      ])
    } else {
      headers = ["#", "เลขคัสซี / ตัวถัง", "งวดเดือน", "รหัสสินค้า", "ชื่อสินค้า", "หมวด", "สี", "หมายเลขเครื่อง", "จำนวน #1", "จำนวน #2", "มูลค่าต้นทุน (บาท)"]
      rows = items.map((r, i) => [
        i + 1,
        r.frame_no || "-",
        r.month_year || "-",
        r.item_code || "-",
        r.item_name || "-",
        r.item_class || "-",
        r.color_name || r.color_code || "-",
        r.engine_no || "-",
        r.qty1 || 0,
        r.qty2 || 0,
        r.cost_amount || 0,
      ])
    }

    exportReportToExcel({
      reportCode: `PAQ110C_${activeTab}`,
      reportTitle: title,
      params: {
        "บริษัท": filterCompany,
        "สาขา": filterBranch,
        "งวดเดือน/ปี": criteriaMonthYear,
        "เจ้าหนี้": criteriaVendorCode || "ทั้งหมด",
        "สินค้า": criteriaProductCode || "ทั้งหมด",
        "เลขคัสซี": criteriaFrame || "ทั้งหมด",
      },
      headers,
      rows,
      summary: {
        "จำนวนรายการทั้งหมด": `${items.length} รายการ`,
      },
    })
  }

  // ── 12. All 12 Inquiry F-Key Cards in 2 Uniform Rows (Matching Image 1 & Image 2) ──
  const primaryFKeyTabs: { key: FKeyType; label: string; desc: string; as400Title: string }[] = [
    { key: "F3", label: "ใบรับตามวันที่", desc: "Rec.By Date", as400Title: "F3 - Received By Date" },
    { key: "F4", label: "รับตามคัสซี/วันที่", desc: "By Engine/Date", as400Title: "F4 - Receipt By Engine/Date" },
    { key: "F5", label: "รับตามเจ้าหนี้", desc: "Rec.By Vendor", as400Title: "F5 - Receipt By Vendor" },
    { key: "F6", label: "รับตามรหัสสินค้า", desc: "By Item No.", as400Title: "F6 - Receipt By Product" },
    { key: "F7", label: "รับตามเลขคัสซี", desc: "By Engine No.", as400Title: "F7 - Receipt By Engine" },
    { key: "F8", label: "สรุปยอดเจ้าหนี้", desc: "Sum By Vend.", as400Title: "F8 - Summary By Vendor" },
  ]

  const secondaryFKeyTabs: { key: FKeyType; label: string; desc: string; as400Title: string }[] = [
    { key: "F9", label: "สรุปยอดสินค้า", desc: "Sum By Item", as400Title: "F9 - Summary By Product" },
    { key: "F10", label: "จัดอันดับเจ้าหนี้", desc: "Rank/Vend.", as400Title: "F10 - Top Ranking By Vendor" },
    { key: "F11", label: "จัดอันดับสินค้า", desc: "Rank/Item", as400Title: "F11 - Top Ranking By Product" },
    { key: "F13", label: "จัดอันดับคัสซี", desc: "Rank/Frame", as400Title: "F13 - Top Ranking By Engine" },
    { key: "F14", label: "ประวัติรับคัสซี", desc: "Rec/Frame", as400Title: "F14 - All Receipt By Engine" },
  ]

  const currentTabConfig = useMemo(() => {
    return [...primaryFKeyTabs, ...secondaryFKeyTabs].find((t) => t.key === activeTab) || null
  }, [activeTab])

  const renderDocTypeBadge = (docCode: string, label?: string) => {
    const code = (docCode || "").trim()
    let badgeClass = "bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/40 dark:text-blue-400"
    let text = label || "รับรถยนต์"
    if (code === "611") {
      text = "รับรถยนต์"
      badgeClass = "bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/40 dark:text-blue-400"
    } else if (code === "612") {
      text = "สั่งผลิต"
      badgeClass = "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-400"
    } else if (code === "613") {
      text = "ของแถม"
      badgeClass = "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400"
    } else if (code === "614") {
      text = "อื่นๆ"
      badgeClass = "bg-purple-50 text-purple-700 border-purple-300 dark:bg-purple-950/40 dark:text-purple-400"
    } else if (["251", "252", "253", "254"].includes(code)) {
      text = "ลดหนี้/ส่งคืน"
      badgeClass = "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400"
    }
    return (
      <span className={cn("font-semibold px-2 py-0.5 rounded text-[11px] border whitespace-nowrap", badgeClass)}>
        {text}
      </span>
    )
  }

  return (
    <div className="h-full flex flex-col overflow-hidden text-slate-800 dark:text-slate-100 min-h-0">
      <div className="space-y-1.5 w-full flex-1 flex flex-col min-h-0 overflow-hidden">

        {/* ── 1. Top Header Card (Exact Image 2 Style) ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 rounded border border-blue-300 dark:border-blue-800 shadow-sm">
              PAQ110C
            </span>
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-50 tracking-tight">
              สอบถามข้อมูลระบบวิเคราะห์การรับสินค้า (Inquiry Receipt Analysis Information)
            </h1>
            <Badge
              variant="outline"
              className="text-[10px] px-1.5 py-0 bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-semibold"
            >
              14 F-KEYS AS/400
            </Badge>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExecuteSearch}
              className="border-slate-300 dark:border-slate-700 text-xs h-7 px-2.5 flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className={cn("w-3 h-3", loading && "animate-spin")} />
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
              variant={previousTab ? "outline" : "destructive"}
              size="sm"
              onClick={() => {
                if (previousTab) {
                  handleBackToPreviousTab()
                } else {
                  router.push("/purchase-analysis")
                }
              }}
              className={cn(
                "text-xs h-7 px-2.5 flex items-center gap-1 shadow-sm cursor-pointer",
                previousTab
                  ? "border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                  : ""
              )}
              title={previousTab ? `กลับหน้า ${previousTab}` : "จบการทำงาน / ออกสู่เมนูหลัก (F12)"}
            >
              {previousTab ? <ArrowLeft className="w-3 h-3" /> : <LogOut className="w-3 h-3" />}
              <span>{previousTab ? `กลับหน้า ${previousTab}` : "ออก (F12)"}</span>
            </Button>
          </div>
        </div>

        {/* ── 2. Top Ribbon: Interactive Function Keys Cards (Image 1 & Image 2 Style) ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm p-1.5 space-y-1.5 shrink-0">
          {/* Row 1: F3 - F8 Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
            {primaryFKeyTabs.map((t) => {
              const isActive = activeTab === t.key
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setPreviousTab(null)
                    setActiveTab(t.key)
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
                    <span className={cn("text-[10px] font-mono", isActive ? "text-blue-100" : "text-slate-400")}>
                      {t.desc}
                    </span>
                  </div>
                  <span className="text-[11px] truncate mt-0.5 leading-tight font-medium">
                    {t.label}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Row 2: F9 - F14 Cards (5 Cards) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
            {secondaryFKeyTabs.map((t) => {
              const isActive = activeTab === t.key
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setPreviousTab(null)
                    setActiveTab(t.key)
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
                    <span className={cn("text-[10px] font-mono", isActive ? "text-blue-100" : "text-slate-400")}>
                      {t.desc}
                    </span>
                  </div>
                  <span className="text-[11px] truncate mt-0.5 leading-tight font-medium">
                    {t.label}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* ── 3. Filter Criteria Panel (Exact 3-Row Image 2 Layout) ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-3 py-1.5 text-xs space-y-1.5 shrink-0">
          {/* Row 1: บริษัท (CMP#), สาขา (BRN#), แผนก, ประเภทเอกสาร */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
            <div className="lg:col-span-3 flex items-center gap-2 min-w-0">
              <span className="w-14 font-medium text-slate-600 dark:text-slate-300 text-right shrink-0 text-xs">บริษัท</span>
              <select
                value={filterCompany}
                onChange={(e) => setFilterCompany(e.target.value)}
                className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 h-7 truncate"
              >
                <option value="ALL">ทุกบริษัท (ALL)</option>
                {companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3 flex items-center gap-2 min-w-0">
              <span className="w-12 font-medium text-slate-600 dark:text-slate-300 text-right shrink-0 text-xs">สาขา</span>
              <select
                value={filterBranch}
                onChange={(e) => setFilterBranch(e.target.value)}
                className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 h-7 truncate"
              >
                <option value="ALL">ทุกสาขา (ALL)</option>
                {filteredBranches.map((b) => (
                  <option key={`${b.company_code || ""}-${b.code}`} value={b.code}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2 flex items-center gap-2 min-w-0">
              <span className="w-12 font-medium text-slate-600 dark:text-slate-300 text-right shrink-0 text-xs">แผนก</span>
              <select
                value={filterDept}
                onChange={(e) => setFilterDept(e.target.value)}
                className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 h-7 truncate"
              >
                <option value="ALL">ทุกแผนก (ALL)</option>
                {departments.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code} {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-4 flex items-center gap-2 min-w-0">
              <span className="w-20 font-medium text-slate-600 dark:text-slate-300 text-right shrink-0 text-xs">ประเภทเอกสาร</span>
              <select
                value={filterDocCode}
                onChange={(e) => setFilterDocCode(e.target.value)}
                className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 h-7 truncate"
              >
                <option value="ALL">ทั้งหมด (611 - 614, 251 - 254)</option>
                {docTypes.map((dt) => (
                  <option key={dt.code} value={dt.code}>
                    {dt.code} {dt.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 2: ช่วงระหว่างวันที่ (DTE#), งวดเดือน/ปี (MTH#), เลขที่เอกสาร + ปุ่มค้นหา/ล้าง */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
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

            <div className="flex items-center gap-1.5 shrink-0 pl-3 border-l border-slate-200 dark:border-slate-800">
              <span
                className="font-medium text-slate-600 dark:text-slate-300 text-right shrink-0 text-xs"
                title="งวดเดือน/ปี (MM/YY) ตามฟิลด์ MTH# ใน AS/400 สำหรับ F5 - F13"
              >
                งวดเดือน/ปี (MM/YY):
              </span>
              <div className="w-20 shrink-0">
                <Input
                  value={criteriaMonthYear}
                  onChange={(e) => setCriteriaMonthYear(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleExecuteSearch()
                  }}
                  onFocus={(e) => e.target.select()}
                  maxLength={5}
                  className="h-7 text-xs font-mono font-bold text-center bg-white dark:bg-slate-900 border-slate-300"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 flex-1 min-w-[220px]">
              <span className="font-medium text-slate-600 dark:text-slate-300 text-right shrink-0 text-xs">
                เลขที่เอกสาร
              </span>
              <div className="relative flex-1 min-w-[120px]">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  value={filterDocNo}
                  onChange={(e) => setFilterDocNo(e.target.value)}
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

          {/* Row 3: 1. ผู้จำหน่าย / เจ้าหนี้ (F1) | 2. รหัสสินค้า (F2) | 3. เลขคัสซี / ตัวถัง (F4) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            {/* ส่วนที่ 1: ผู้จำหน่าย / เจ้าหนี้ (VNO#) */}
            <div className="lg:col-span-5 flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label className="font-semibold text-slate-700 dark:text-slate-300 text-xs">
                  ผู้จำหน่าย / เจ้าหนี้
                </label>
                <button
                  type="button"
                  onClick={() => handleOpenVendorModal()}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:text-blue-800 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                  title="คลิกเพื่อค้นหาผู้จำหน่าย (F1)"
                >
                  <Search className="w-3 h-3" />
                  <span>ค้นหาผู้ขาย (F1)</span>
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <Input
                  value={criteriaVendorCode}
                  onChange={(e) => {
                    const val = e.target.value.toUpperCase()
                    setCriteriaVendorCode(val)
                    if (!val.trim()) {
                      setCriteriaVendorName("")
                      if (lastSearchedVendorRef.current !== "") {
                        lastSearchedVendorRef.current = ""
                        fetchInquiryData(activeTab, { vendorCode: "" })
                      }
                    }
                  }}
                  onBlur={() => {
                    const clean = criteriaVendorCode.trim().toUpperCase()
                    if (clean !== lastSearchedVendorRef.current) {
                      lastSearchedVendorRef.current = clean
                      handleLookupVendorByCode(clean, true)
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      const clean = criteriaVendorCode.trim().toUpperCase()
                      lastSearchedVendorRef.current = clean
                      handleLookupVendorByCode(clean, true)
                    }
                  }}
                  onFocus={(e) => e.target.select()}
                  maxLength={5}
                  className="text-xs h-7 w-24 shrink-0 font-mono font-bold bg-white dark:bg-slate-900 border-slate-300 text-blue-700 dark:text-blue-400"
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
                      lastSearchedVendorRef.current = ""
                      fetchInquiryData(activeTab, { vendorCode: "" })
                    }}
                    className="text-slate-400 hover:text-rose-600 p-1 shrink-0"
                    title="ล้างผู้จำหน่าย"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* ส่วนที่ 2: รหัสสินค้า (PRD#) */}
            <div className="lg:col-span-4 flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label className="font-semibold text-slate-700 dark:text-slate-300 text-xs">
                  รหัสสินค้า (Item Code)
                </label>
                <button
                  type="button"
                  onClick={() => handleOpenProductModal()}
                  className="text-[11px] text-emerald-700 dark:text-emerald-400 hover:text-emerald-900 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                  title="คลิกเพื่อค้นหาสินค้า (F2)"
                >
                  <Search className="w-3 h-3" />
                  <span>ค้นหาสินค้า (F2)</span>
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <Input
                  value={criteriaProductCode}
                  onChange={(e) => {
                    const val = e.target.value.toUpperCase()
                    setCriteriaProductCode(val)
                    if (!val.trim()) {
                      setCriteriaProductName("")
                      if (lastSearchedProductRef.current !== "") {
                        lastSearchedProductRef.current = ""
                        fetchInquiryData(activeTab, { productCode: "" })
                      }
                    }
                  }}
                  onBlur={() => {
                    const clean = criteriaProductCode.trim().toUpperCase()
                    if (clean !== lastSearchedProductRef.current) {
                      lastSearchedProductRef.current = clean
                      handleLookupProductByCode(clean, true)
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      const clean = criteriaProductCode.trim().toUpperCase()
                      lastSearchedProductRef.current = clean
                      handleLookupProductByCode(clean, true)
                    }
                  }}
                  onFocus={(e) => e.target.select()}
                  maxLength={20}
                  className="text-xs h-7 w-28 shrink-0 font-mono font-bold bg-white dark:bg-slate-900 border-slate-300 text-emerald-700 dark:text-emerald-400"
                />
                <Input
                  value={criteriaProductName}
                  disabled
                  className="text-xs h-7 flex-1 bg-slate-50 dark:bg-slate-800/80 border-slate-300 text-slate-900 dark:text-slate-100 font-medium [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
                {criteriaProductCode && (
                  <button
                    type="button"
                    onClick={() => {
                      setCriteriaProductCode("")
                      setCriteriaProductName("")
                      lastSearchedProductRef.current = ""
                      fetchInquiryData(activeTab, { productCode: "" })
                    }}
                    className="text-slate-400 hover:text-rose-600 p-1 shrink-0"
                    title="ล้างรหัสสินค้า"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* ส่วนที่ 3: เลขคัสซี / ตัวถัง (SER# / Frame No.) */}
            <div className="lg:col-span-3 flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label className="font-semibold text-slate-700 dark:text-slate-300 text-xs">
                  เลขคัสซี / ตัวถัง (Frame No.)
                </label>
                <button
                  type="button"
                  onClick={() => handleOpenChassisModal()}
                  className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                  title="คลิกเพื่อค้นหาคัสซี (F4)"
                >
                  <Search className="w-3 h-3" />
                  <span>ค้นหาคัสซี (F4)</span>
                </button>
              </div>
              <div className="relative w-full">
                <Input
                  value={criteriaFrame}
                  onChange={(e) => {
                    const val = e.target.value.toUpperCase()
                    setCriteriaFrame(val)
                    if (!val.trim() && lastSearchedFrameRef.current !== "") {
                      lastSearchedFrameRef.current = ""
                      fetchInquiryData(activeTab, { frameNo: "" })
                    }
                  }}
                  onBlur={() => {
                    const clean = criteriaFrame.trim().toUpperCase()
                    if (clean !== lastSearchedFrameRef.current) {
                      lastSearchedFrameRef.current = clean
                      fetchInquiryData(activeTab, { frameNo: clean })
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      const clean = criteriaFrame.trim().toUpperCase()
                      lastSearchedFrameRef.current = clean
                      fetchInquiryData(activeTab, { frameNo: clean })
                    }
                  }}
                  onFocus={(e) => e.target.select()}
                  maxLength={20}
                  className="h-7 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-900 border-slate-300 text-indigo-700 dark:text-indigo-400 w-full pr-7"
                />
                {criteriaFrame && (
                  <button
                    type="button"
                    onClick={() => {
                      setCriteriaFrame("")
                      lastSearchedFrameRef.current = ""
                      fetchInquiryData(activeTab, { frameNo: "" })
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-600"
                    title="ล้างเลขคัสซี"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ── 4. Main Inquiry Display Area ── */}
        <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm overflow-hidden flex flex-col">
          {!activeTab ? (
            /* ── Initial Empty State before selecting F-Key (Exact Image 1 Style) ── */
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-slate-400 dark:text-slate-600 select-none">
              <Layers className="w-12 h-12 mb-3 stroke-[1.5] text-slate-300 dark:text-slate-700" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                กรุณาเลือกฟังก์ชันสอบถาม (F3 – F14) จากแถบด้านบน
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                หรือระบุเงื่อนไขผู้จำหน่าย / สินค้า / เลขคัสซี แล้วกดเลือกเมนูสอบถามที่ต้องการ
              </p>
            </div>
          ) : (
            <>
              {/* ── AS/400 Subfile Control Header Bar (CTL03-CTL14 Style from Image 2) ── */}
              <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 font-medium">Company</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {filterCompany === "ALL" ? "ALL" : filterCompany}
                    </span>
                    {filterCompany !== "ALL" && (
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {companies.find((c) => c.code === filterCompany)?.name || "บ.ระยองอีซูซุเซลส์ จก."}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 font-medium">Branch</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {filterBranch === "ALL" ? "ALL" : filterBranch}
                    </span>
                    {filterBranch !== "ALL" && (
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {filteredBranches.find((b) => b.code === filterBranch)?.name || "สำนักงานใหญ่"}
                      </span>
                    )}
                  </div>
                  {(activeTab === "F5" || activeTab === "F8" || criteriaVendorCode) && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-500 font-medium">Vendor</span>
                      <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                        {criteriaVendorCode || summaryMeta.vendor_code || "ALL"}
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {criteriaVendorName || summaryMeta.vendor_name || "ทุกเจ้าหนี้การค้า"}
                      </span>
                    </div>
                  )}
                  {(activeTab === "F6" || activeTab === "F9" || criteriaProductCode) && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-500 font-medium">Item No</span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {criteriaProductCode || summaryMeta.product_code || "ALL"}
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {criteriaProductName || summaryMeta.product_name || "ทุกสินค้า"}
                      </span>
                    </div>
                  )}
                  {(activeTab === "F4" || activeTab === "F7" || activeTab === "F13" || activeTab === "F14" || criteriaFrame) && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-500 font-medium">Frame No.</span>
                      <span className="font-mono font-bold text-indigo-700 dark:text-indigo-400">
                        {criteriaFrame || "ALL"}
                      </span>
                    </div>
                  )}
                  {activeTab !== "F3" && activeTab !== "F1" && activeTab !== "F2" && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-500 font-medium">
                        {activeTab === "F8" || activeTab === "F9" ? "Year" : "Month"}
                      </span>
                      <span className="font-mono font-bold px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300">
                        {criteriaMonthYear || "01/26"}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700">
                    {currentTabConfig?.as400Title || activeTab} ({currentTabConfig?.label})
                  </span>
                  {previousTab && (
                    <button
                      type="button"
                      onClick={handleBackToPreviousTab}
                      className="text-xs font-semibold text-blue-700 hover:text-blue-900 flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>ย้อนกลับหน้า {previousTab}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* ── Scrollable Table Region (Modern Web Guidance: tabIndex=0 + role="region") ── */}
              <div
                tabIndex={0}
                role="region"
                aria-label={`ตารางข้อมูลสอบถามวิเคราะห์การรับสินค้า ${activeTab}`}
                className="overflow-x-auto overflow-y-auto flex-1 min-h-0 focus:outline-none"
              >
            {/* ═════════════════ F3 & F4: Received By Date / By Engine & Date (SFL03 / SFL04) ═════════════════ */}
            {(activeTab === "F3" || activeTab === "F4") && (
              <Table containerClassName="overflow-visible" className="w-full">
                <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-sm">
                  <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase divide-x divide-slate-200 dark:divide-slate-700">
                    <TableHead className="py-1 px-1.5 w-10 text-center">#</TableHead>
                    {activeTab === "F4" ? (
                      <>
                        <TableHead className="py-1 px-2 w-[150px]">เลขคัสซี / ตัวถัง</TableHead>
                        <TableHead className="py-1 px-1.5 w-[75px] text-center">วันที่รับ</TableHead>
                        <TableHead className="py-1 px-1.5 w-[70px] text-center">ประเภทการรับ</TableHead>
                        <TableHead className="py-1 px-1.5 w-[75px] text-center">เลขที่ใบรับ</TableHead>
                        <TableHead className="py-1 px-1.5 w-20 text-center">รหัสเจ้าหนี้</TableHead>
                        <TableHead className="py-1 px-2 min-w-[170px]">รหัสสินค้า - ชื่อสินค้า</TableHead>
                      </>
                    ) : (
                      <>
                        <TableHead className="py-1 px-1.5 w-20 text-center">รหัสเจ้าหนี้</TableHead>
                        <TableHead className="py-1 px-2 min-w-[170px] max-w-[200px]">รหัสสินค้า - ชื่อสินค้า</TableHead>
                        <TableHead className="py-1 px-1.5 w-[75px] text-center">วันที่รับ</TableHead>
                        <TableHead className="py-1 px-1.5 w-[70px] text-center">ประเภทการรับ</TableHead>
                        <TableHead className="py-1 px-1.5 w-[75px] text-center">เลขที่ใบรับ</TableHead>
                        <TableHead className="py-1 px-2 w-[150px]">เลขคัสซี / ตัวถัง</TableHead>
                      </>
                    )}
                    <TableHead className="py-1 px-1 w-12 text-center">สี</TableHead>
                    <TableHead className="py-1 px-1.5 w-16 text-right">จำนวนรับ #1</TableHead>
                    <TableHead className="py-1 px-1.5 w-16 text-right">จำนวนรับ #2</TableHead>
                    <TableHead className="py-1 px-2 w-[110px] text-right">มูลค่าต้นทุน</TableHead>
                    <TableHead className="py-1 px-2 w-[120px] text-right bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-300">
                      ยอดสะสม
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={12} className="h-36 text-center text-slate-400">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                        กำลังดึงข้อมูลใบรับสินค้าจาก AS/400 (BIKMP3)...
                      </TableCell>
                    </TableRow>
                  ) : paginatedItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={12} className="h-32 text-center text-slate-400">
                        ไม่พบข้อมูลรายการรับสินค้าตามเงื่อนไขที่ระบุ
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedItems.map((it, idx) => {
                      const globalIdx = (page - 1) * effectivePageSize + idx + 1
                      const isFirstInGroup = Boolean(it.is_first_of_date)
                      const isLastInGroup = Boolean(it.is_last_of_date)
                      const isFirstOfVendor = idx === 0 || it.vendor_code !== paginatedItems[idx - 1]?.vendor_code
                      const showGroupHeaderText = activeTab === "F4" ? (isFirstInGroup || idx === 0) : isFirstOfVendor
                      const isOddGroup = (it.date_group_index || 0) % 2 === 1
                      const groupBgClass = isOddGroup
                        ? "bg-rose-50/70 dark:bg-rose-950/30"
                        : "bg-white dark:bg-slate-900"

                      return (
                        <TableRow
                          key={`${it.doc_code}-${it.doc_no}-${it.seq_no || ""}-${idx}`}
                          onDoubleClick={() => handleOpenReceiptDetail(it)}
                          title="ดับเบิลคลิกเพื่อดูรายละเอียดใบรับสินค้า"
                          className={cn(
                            "h-8 divide-x divide-slate-200 dark:divide-slate-800 font-mono transition-colors hover:bg-rose-100/60 dark:hover:bg-rose-900/30 cursor-pointer select-none",
                            groupBgClass,
                            isFirstInGroup && idx > 0 && "border-t-2 border-slate-300 dark:border-slate-600"
                          )}
                        >
                          <TableCell className="text-center text-slate-500 font-sans">{globalIdx}</TableCell>
                          {activeTab === "F4" ? (
                            <>
                              <TableCell className="text-slate-800 dark:text-slate-200 font-medium">
                                {showGroupHeaderText && it.frame_no ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleDrillDownChassis(it.frame_no, "F14")
                                    }}
                                    className="text-indigo-700 dark:text-indigo-400 hover:underline font-semibold cursor-pointer"
                                    title="คลิกดูประวัติรับคัสซีนี้ทั้งหมด (F14)"
                                  >
                                    {it.frame_no}
                                  </button>
                                ) : showGroupHeaderText ? (
                                  "-"
                                ) : (
                                  ""
                                )}
                              </TableCell>
                              <TableCell className="text-center font-bold text-slate-900 dark:text-slate-100">
                                {it.doc_date_formatted || "-"}
                              </TableCell>
                              <TableCell className="text-center font-sans">
                                {renderDocTypeBadge(it.doc_code, it.doc_type_label)}
                              </TableCell>
                              <TableCell className="text-center font-bold text-blue-700 dark:text-blue-400">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleOpenReceiptDetail(it)
                                  }}
                                  className="underline hover:text-blue-900 dark:hover:text-blue-300 cursor-pointer"
                                  title="คลิกเพื่อดูรายละเอียดใบรับสินค้า"
                                >
                                  {it.doc_no_formatted || String(it.doc_no || "").padStart(6, "0")}
                                </button>
                              </TableCell>
                              <TableCell className="text-center">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleDrillDownVendor(it.vendor_code, it.vendor_name, "F5")
                                  }}
                                  className="font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                                  title={`คลิกดูยอดรับสะสมเจ้าหนี้ ${it.vendor_code} (${it.vendor_name}) ในหน้า F5`}
                                >
                                  {it.vendor_code}
                                </button>
                              </TableCell>
                              <TableCell className="text-slate-800 dark:text-slate-200 font-medium whitespace-nowrap font-sans">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleDrillDownProduct(it.item_code, it.item_name, "F6")
                                  }}
                                  className="hover:underline text-left cursor-pointer"
                                  title="คลิกดูยอดรับตามรหัสสินค้านี้ (F6)"
                                >
                                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{it.item_code}</span>
                                  {it.item_name && it.item_name !== it.item_code ? ` — ${it.item_name}` : ""}
                                </button>
                              </TableCell>
                            </>
                          ) : (
                            <>
                              <TableCell className="text-center font-bold font-mono">
                                {showGroupHeaderText ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleDrillDownVendor(it.vendor_code, it.vendor_name, "F5")
                                    }}
                                    className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                                    title={`เจ้าหนี้: ${it.vendor_code} — ${it.vendor_name || ""} (คลิกดูยอดรับสะสมในหน้า F5)`}
                                  >
                                    {it.vendor_code}
                                  </button>
                                ) : (
                                  ""
                                )}
                              </TableCell>
                              <TableCell className="text-slate-800 dark:text-slate-200 font-medium font-sans truncate max-w-[200px]" title={`${it.item_code} - ${it.item_name || ""}`}>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleDrillDownProduct(it.item_code, it.item_name, "F6")
                                  }}
                                  className="hover:underline text-left cursor-pointer truncate max-w-full block"
                                  title={`คลิกดูยอดรับตามรหัสสินค้านี้ (F6): ${it.item_code} - ${it.item_name || ""}`}
                                >
                                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100 mr-1">{it.item_code}</span>
                                  {it.item_name && it.item_name !== it.item_code ? (
                                    <span className="text-slate-600 dark:text-slate-300"> — {it.item_name}</span>
                                  ) : (
                                    ""
                                  )}
                                </button>
                              </TableCell>
                              <TableCell className="text-center font-medium text-slate-800 dark:text-slate-200">
                                {it.doc_date_formatted || "-"}
                              </TableCell>
                              <TableCell className="text-center font-sans">
                                {renderDocTypeBadge(it.doc_code, it.doc_type_label)}
                              </TableCell>
                              <TableCell className="text-center font-bold text-blue-700 dark:text-blue-400 font-mono">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleOpenReceiptDetail(it)
                                  }}
                                  className="underline hover:text-blue-900 dark:hover:text-blue-300 cursor-pointer"
                                  title="คลิกเพื่อดูรายละเอียดใบรับสินค้า"
                                >
                                  {it.doc_no_formatted || String(it.doc_no || "").padStart(6, "0")}
                                </button>
                              </TableCell>
                              <TableCell className="text-slate-800 dark:text-slate-200 font-medium font-mono text-[11px] truncate max-w-[150px]">
                                {it.frame_no ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleDrillDownChassis(it.frame_no, "F14")
                                    }}
                                    className="text-indigo-700 dark:text-indigo-400 hover:underline font-semibold cursor-pointer"
                                    title="คลิกดูประวัติรับคัสซีนี้ทั้งหมด (F14)"
                                  >
                                    {it.frame_no}
                                  </button>
                                ) : (
                                  "-"
                                )}
                              </TableCell>
                            </>
                          )}
                          <TableCell className="text-center text-slate-600">{it.color_code || "-"}</TableCell>
                          <TableCell className="text-right font-bold text-slate-800">
                            {it.qty1 ? it.qty1.toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="text-right text-slate-600">
                            {it.qty2 ? it.qty2.toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="text-right font-bold text-slate-900 dark:text-slate-50">
                            {formatCurrency(it.cost_amount)}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-bold",
                              isLastInGroup
                                ? "text-emerald-700 dark:text-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30"
                                : "text-slate-400"
                            )}
                            title={
                              isLastInGroup
                                ? activeTab === "F4"
                                  ? `ยอดรวมคัสซี ${it.frame_no} (${it.daily_count || 1} รายการ)`
                                  : `ยอดรวมสินค้า ${it.item_code} (${it.daily_count || 1} รายการ)`
                                : undefined
                            }
                          >
                            {isLastInGroup ? formatCurrency(it.daily_cost_amount) : ""}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
                {items.length > 0 && (
                  <TableFooter className="sticky bottom-0 z-20 shadow-md">
                    <TableRow className="divide-x divide-slate-200 dark:divide-slate-700 bg-slate-100 dark:bg-slate-800 font-mono font-bold text-xs">
                      <TableCell colSpan={8} className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right pr-4 font-sans text-slate-700 dark:text-slate-300">
                        รวม (Total):
                      </TableCell>
                      <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-blue-700">
                        {Number(summaryMeta.total_qty1 || 0).toLocaleString()}
                      </TableCell>
                      <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-slate-600">
                        {Number(summaryMeta.total_qty2 || 0) > 0 ? Number(summaryMeta.total_qty2).toLocaleString() : ""}
                      </TableCell>
                      <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-rose-700 dark:text-rose-400">
                        {formatCurrency(summaryMeta.total_cost_amount || 0)}
                      </TableCell>
                      <TableCell className="sticky bottom-0 z-20 bg-emerald-50 dark:bg-emerald-950/70 border-t-2 border-slate-300 dark:border-slate-700 text-right text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(summaryMeta.total_cost_amount || 0)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                )}
              </Table>
            )}

            {/* ═════════════════ F5, F6, F7: Monthly & Cumulative YTD Receipt (SFL05 / SFL06 / SFL07) ═════════════════ */}
            {(activeTab === "F5" || activeTab === "F6" || activeTab === "F7") && (
              <Table containerClassName="overflow-visible">
                <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-sm">
                  <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase divide-x divide-slate-200 dark:divide-slate-700">
                    <TableHead className="py-1 px-2 w-12 text-center">#</TableHead>
                    {activeTab === "F5" && <TableHead className="py-1 px-2.5 w-48">เจ้าหนี้การค้า</TableHead>}
                    {activeTab === "F7" && <TableHead className="py-1 px-2.5 w-44">เลขคัสซี / ตัวถัง</TableHead>}
                    <TableHead className="py-1 px-2.5 w-28">รหัสสินค้า</TableHead>
                    <TableHead className="py-1 px-2.5 min-w-[200px]">รายละเอียดสินค้า</TableHead>
                    <TableHead className="py-1 px-2 w-14 text-center">หมวด</TableHead>
                    <TableHead className="py-1 px-2 w-16 text-center">สี</TableHead>
                    <TableHead className="py-1 px-2 w-24 text-right bg-blue-50/60 dark:bg-blue-950/30">
                      เดือนนี้ #1 ({criteriaMonthYear})
                    </TableHead>
                    <TableHead className="py-1 px-2 w-20 text-right bg-blue-50/60 dark:bg-blue-950/30">
                      เดือนนี้ #2
                    </TableHead>
                    <TableHead className="py-1 px-2.5 w-36 text-right bg-blue-50/60 dark:bg-blue-950/30">
                      มูลค่าเดือนนี้ (บาท)
                    </TableHead>
                    <TableHead className="py-1 px-2.5 w-36 text-right bg-emerald-50/60 dark:bg-emerald-950/30">
                      สะสมทั้งปี YTD (บาท)
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={10} className="h-36 text-center text-slate-400">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                        กำลังคำนวณยอดรับงวดปัจจุบันและยอดสะสม YTD...
                      </TableCell>
                    </TableRow>
                  ) : paginatedItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10} className="h-32 text-center text-slate-400">
                        ไม่พบข้อมูลยอดรับสินค้าตามเงื่อนไข
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedItems.map((it, idx) => {
                      const globalIdx = (page - 1) * effectivePageSize + idx + 1
                      const isOdd = idx % 2 === 1
                      return (
                        <TableRow
                          key={`${it.vendor_code || ""}-${it.frame_no || ""}-${it.item_code}-${it.color_code}-${idx}`}
                          onDoubleClick={() => {
                            if (activeTab === "F5" && it.vendor_code) {
                              handleDrillDownVendor(it.vendor_code, it.vendor_name, "F8")
                            } else if (it.item_code) {
                              handleDrillDownProduct(it.item_code, it.item_name, "F9")
                            }
                          }}
                          title="ดับเบิลคลิกเพื่อดูตารางสรุปเปรียบเทียบ 12 เดือน (F8 / F9)"
                          className={cn(
                            "h-8 divide-x divide-slate-200 dark:divide-slate-800 font-mono transition-colors hover:bg-rose-100/60 cursor-pointer",
                            isOdd ? "bg-rose-50/50 dark:bg-rose-950/20" : "bg-white dark:bg-slate-900"
                          )}
                        >
                          <TableCell className="text-center text-slate-500 font-sans">{globalIdx}</TableCell>
                          {activeTab === "F5" && (
                            <TableCell className="font-sans truncate max-w-[200px]" title={`${it.vendor_code} ${it.vendor_name}`}>
                              <button
                                type="button"
                                onClick={() => handleDrillDownVendor(it.vendor_code, it.vendor_name, "F8")}
                                className="text-left hover:underline cursor-pointer"
                              >
                                <span className="font-mono font-bold text-blue-700 mr-1.5">{it.vendor_code}</span>
                                <span className="text-slate-700">{it.vendor_name}</span>
                              </button>
                            </TableCell>
                          )}
                          {activeTab === "F7" && (
                            <TableCell className="font-bold text-indigo-700">
                              <button
                                type="button"
                                onClick={() => handleDrillDownChassis(it.frame_no, "F4")}
                                className="hover:underline cursor-pointer"
                              >
                                {it.frame_no}
                              </button>
                            </TableCell>
                          )}
                          <TableCell className="font-bold text-blue-700">
                            <button
                              type="button"
                              onClick={() => handleDrillDownProduct(it.item_code, it.item_name, "F9")}
                              className="underline hover:text-blue-900 cursor-pointer"
                              title="คลิกดูสรุป 12 เดือนของสินค้านี้ (F9)"
                            >
                              {it.item_code}
                            </button>
                          </TableCell>
                          <TableCell className="font-sans font-medium text-slate-800 truncate max-w-[220px]">
                            {it.item_name}
                          </TableCell>
                          <TableCell className="text-center text-slate-600">{it.item_class || "-"}</TableCell>
                          <TableCell className="text-center text-slate-600">{it.color_code || "-"}</TableCell>
                          <TableCell className="text-right font-bold text-blue-700">
                            {it.mtd_qty1 ? Number(it.mtd_qty1).toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="text-right text-slate-600">
                            {it.mtd_qty2 ? Number(it.mtd_qty2).toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="text-right font-semibold text-slate-900">
                            {formatCurrency(it.mtd_amount)}
                          </TableCell>
                          <TableCell className="text-right font-bold text-rose-700">
                            {formatCurrency(it.ytd_amount)}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
                {items.length > 0 && (
                  <TableFooter className="sticky bottom-0 z-20 shadow-md">
                    <TableRow className="divide-x divide-slate-200 dark:divide-slate-700 bg-slate-100 dark:bg-slate-800 font-mono font-bold text-xs">
                      <TableCell
                        colSpan={activeTab === "F5" || activeTab === "F7" ? 6 : 5}
                        className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right pr-4 font-sans text-slate-700 dark:text-slate-300"
                      >
                        {activeTab === "F5" ? "รวมเจ้าหนี้ (Total/Vendor):" : activeTab === "F6" ? "รวมสินค้า (Total/Material):" : "รวมคัสซี (Total/Engine):"}
                      </TableCell>
                      <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-blue-700">
                        {Number(summaryMeta.total_mtd_qty1 || 0).toLocaleString()}
                      </TableCell>
                      <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-slate-600">
                        {Number(summaryMeta.total_mtd_qty2 || 0) > 0 ? Number(summaryMeta.total_mtd_qty2).toLocaleString() : ""}
                      </TableCell>
                      <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-slate-900 dark:text-slate-100">
                        {formatCurrency(summaryMeta.total_mtd_amount || 0)}
                      </TableCell>
                      <TableCell className="sticky bottom-0 z-20 bg-emerald-50 dark:bg-emerald-950/70 border-t-2 border-slate-300 dark:border-slate-700 text-right text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(summaryMeta.total_ytd_amount || 0)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                )}
              </Table>
            )}

            {/* ═════════════════ F8 & F9: 12-Month Summary Comparison Current Year vs Last Year (SFL08 / SFL09) ═════════════════ */}
            {(activeTab === "F8" || activeTab === "F9") && (
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 shadow-sm">
                  <TableRow className="h-7 text-[11px] text-slate-700 font-bold divide-x divide-slate-200 bg-slate-200/70">
                    <TableHead rowSpan={2} className="w-16 text-center">งวดที่</TableHead>
                    <TableHead rowSpan={2} className="w-36">เดือน (Month)</TableHead>
                    <TableHead colSpan={3} className="text-center bg-blue-100/80 text-blue-900">
                      ปีปัจจุบัน (Current Year {summaryMeta.current_year || "2026"})
                    </TableHead>
                    <TableHead colSpan={3} className="text-center bg-amber-100/70 text-amber-900">
                      ปีก่อนหน้า (Last Year {summaryMeta.last_year || "2025"})
                    </TableHead>
                  </TableRow>
                  <TableRow className="h-7 text-[11px] text-slate-700 font-semibold divide-x divide-slate-200">
                    <TableHead className="text-right bg-blue-50/70">จำนวน #1 (Qty#1)</TableHead>
                    <TableHead className="text-right bg-blue-50/70">จำนวน #2 (Qty#2)</TableHead>
                    <TableHead className="text-right bg-blue-50/70">มูลค่าต้นทุน (Cost Amount)</TableHead>
                    <TableHead className="text-right bg-amber-50/50">จำนวน #1 (Qty#1)</TableHead>
                    <TableHead className="text-right bg-amber-50/50">จำนวน #2 (Qty#2)</TableHead>
                    <TableHead className="text-right bg-amber-50/50">มูลค่าต้นทุน (Cost Amount)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs divide-y divide-slate-200">
                  {items.map((mRow, idx) => {
                    const hasValue = (mRow.cur_cost || 0) !== 0 || (mRow.last_cost || 0) !== 0
                    return (
                      <TableRow
                        key={mRow.month_no || idx}
                        className={cn(
                          "h-8 divide-x divide-slate-200 font-mono",
                          hasValue ? "bg-rose-50/60 font-semibold" : "bg-white text-slate-500"
                        )}
                      >
                        <TableCell className="text-center">{mRow.month_no}</TableCell>
                        <TableCell className="font-sans font-semibold text-slate-800">{mRow.month_name}</TableCell>
                        <TableCell className="text-right text-blue-700">
                          {mRow.cur_qty1 ? Number(mRow.cur_qty1).toLocaleString() : "0"}
                        </TableCell>
                        <TableCell className="text-right">
                          {mRow.cur_qty2 ? Number(mRow.cur_qty2).toLocaleString() : "0"}
                        </TableCell>
                        <TableCell className="text-right font-bold text-rose-700">
                          {formatCurrency(mRow.cur_cost || 0)}
                        </TableCell>
                        <TableCell className="text-right">
                          {mRow.last_qty1 ? Number(mRow.last_qty1).toLocaleString() : "0"}
                        </TableCell>
                        <TableCell className="text-right">
                          {mRow.last_qty2 ? Number(mRow.last_qty2).toLocaleString() : "0"}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(mRow.last_cost || 0)}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
                <TableFooter className="sticky bottom-0 bg-slate-100 border-t-2 border-slate-300 font-mono font-bold text-xs">
                  <TableRow className="divide-x divide-slate-200">
                    <TableCell colSpan={2} className="text-right pr-4 font-sans text-slate-800">
                      รวม (Total):
                    </TableCell>
                    <TableCell className="text-right text-blue-700">
                      {Number(summaryMeta.tot_cur_qty1 || 0).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right">
                      {Number(summaryMeta.tot_cur_qty2 || 0).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right text-rose-700">
                      {formatCurrency(summaryMeta.tot_cur_cost || 0)}
                    </TableCell>
                    <TableCell className="text-right">
                      {Number(summaryMeta.tot_last_qty1 || 0).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right">
                      {Number(summaryMeta.tot_last_qty2 || 0).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(summaryMeta.tot_last_cost || 0)}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            )}

            {/* ═════════════════ F10, F11, F13: Top Ranking By Vendor / Product / Engine (SFL10 / SFL11 / SFL13) ═════════════════ */}
            {(activeTab === "F10" || activeTab === "F11" || activeTab === "F13") && (
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 shadow-sm">
                  <TableRow className="h-8 text-[11px] text-slate-700 font-semibold uppercase divide-x divide-slate-200">
                    <TableHead className="py-1 px-2 w-16 text-center">อันดับ</TableHead>
                    <TableHead className="py-1 px-2.5 w-36">
                      {activeTab === "F10" ? "รหัสเจ้าหนี้" : activeTab === "F11" ? "รหัสสินค้า" : "เลขคัสซี / ตัวถัง"}
                    </TableHead>
                    <TableHead className="py-1 px-2.5 min-w-[220px]">
                      {activeTab === "F10" ? "ชื่อเจ้าหนี้การค้า" : activeTab === "F11" ? "ชื่อสินค้า" : "รุ่นสินค้า / ผู้ขาย"}
                    </TableHead>
                    {activeTab === "F11" && <TableHead className="py-1 px-2 w-16 text-center">สี</TableHead>}
                    <TableHead className="py-1 px-2 w-20 text-right">จำนวนรับ</TableHead>
                    <TableHead className="py-1 px-2.5 w-36 text-right bg-blue-50/60">
                      ยอดเดือนนี้ ({criteriaMonthYear})
                    </TableHead>
                    <TableHead className="py-1 px-2.5 w-36 text-right bg-emerald-50/60">
                      ยอดสะสม YTD (ปีนี้)
                    </TableHead>
                    {activeTab !== "F11" && (
                      <>
                        <TableHead className="py-1 px-2 w-16 text-center bg-amber-50/50">อันดับปีก่อน</TableHead>
                        <TableHead className="py-1 px-2.5 w-32 text-right bg-amber-50/50">สะสม YTD (ปีก่อน)</TableHead>
                      </>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs divide-y divide-slate-200">
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={9} className="h-36 text-center text-slate-400">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                        กำลังจัดอันดับยอดรับสูงสุด...
                      </TableCell>
                    </TableRow>
                  ) : paginatedItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="h-32 text-center text-slate-400">
                        ไม่พบข้อมูลการจัดอันดับตามเงื่อนไข
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedItems.map((it, idx) => {
                      const rank = it.cur_rank || (page - 1) * effectivePageSize + idx + 1
                      const isTop3 = rank <= 3
                      return (
                        <TableRow
                          key={idx}
                          className={cn(
                            "h-8 divide-x divide-slate-200 font-mono transition-colors hover:bg-rose-100/60 cursor-pointer",
                            idx % 2 === 1 ? "bg-rose-50/50" : "bg-white"
                          )}
                        >
                          <TableCell className="text-center font-bold">
                            <span
                              className={cn(
                                "inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[11px]",
                                isTop3
                                  ? "bg-amber-100 text-amber-800 border border-amber-300 font-bold"
                                  : "text-slate-600"
                              )}
                            >
                              #{rank}
                            </span>
                          </TableCell>
                          <TableCell className="font-bold text-blue-700">
                            {activeTab === "F10" ? (
                              <button
                                type="button"
                                onClick={() => handleDrillDownVendor(it.vendor_code, it.vendor_name, "F5")}
                                className="underline hover:text-blue-900 cursor-pointer"
                              >
                                {it.vendor_code}
                              </button>
                            ) : activeTab === "F11" ? (
                              <button
                                type="button"
                                onClick={() => handleDrillDownProduct(it.item_code, it.item_name, "F6")}
                                className="underline hover:text-blue-900 cursor-pointer"
                              >
                                {it.item_code}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleDrillDownChassis(it.frame_no, "F4")}
                                className="underline hover:text-indigo-900 text-indigo-700 cursor-pointer"
                              >
                                {it.frame_no}
                              </button>
                            )}
                          </TableCell>
                          <TableCell className="font-sans font-medium text-slate-800 truncate max-w-[260px]">
                            {activeTab === "F10"
                              ? it.vendor_name
                              : activeTab === "F11"
                              ? it.item_name
                              : `${it.item_code} — ${it.item_name} (${it.vendor_name})`}
                          </TableCell>
                          {activeTab === "F11" && (
                            <TableCell className="text-center text-slate-600">{it.color_code || "-"}</TableCell>
                          )}
                          <TableCell className="text-right font-semibold">
                            {Number(it.cur_qty1 || 1).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-semibold text-slate-900">
                            {formatCurrency(it.cur_month_amount || 0)}
                          </TableCell>
                          <TableCell className="text-right font-bold text-rose-700">
                            {formatCurrency(it.cur_ytd_amount || 0)}
                          </TableCell>
                          {activeTab !== "F11" && (
                            <>
                              <TableCell className="text-center text-slate-500">
                                {it.last_rank > 0 ? `#${it.last_rank}` : "-"}
                              </TableCell>
                              <TableCell className="text-right text-slate-600">
                                {formatCurrency(it.last_ytd_amount || 0)}
                              </TableCell>
                            </>
                          )}
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
                {items.length > 0 && (
                  <TableFooter className="sticky bottom-0 bg-slate-100 border-t-2 border-slate-300 font-mono font-bold text-xs">
                    <TableRow className="divide-x divide-slate-200">
                      <TableCell colSpan={activeTab === "F11" ? 5 : 4} className="text-right pr-4 font-sans text-slate-700">
                        รวม (Total):
                      </TableCell>
                      <TableCell className="text-right text-slate-900">
                        {formatCurrency(summaryMeta.tot_cur_month || 0)}
                      </TableCell>
                      <TableCell className="text-right text-rose-700">
                        {formatCurrency(summaryMeta.tot_cur_ytd || 0)}
                      </TableCell>
                      {activeTab !== "F11" && (
                        <>
                          <TableCell />
                          <TableCell className="text-right text-slate-600">
                            {formatCurrency(summaryMeta.tot_last_ytd || 0)}
                          </TableCell>
                        </>
                      )}
                    </TableRow>
                  </TableFooter>
                )}
              </Table>
            )}

            {/* ═════════════════ F14: All Receipt By Engine (SFL14) ═════════════════ */}
            {activeTab === "F14" && (
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-slate-100 border-b border-slate-300 shadow-sm">
                  <TableRow className="h-8 text-[11px] text-slate-700 font-semibold uppercase divide-x divide-slate-200">
                    <TableHead className="py-1 px-2 w-12 text-center">#</TableHead>
                    <TableHead className="py-1 px-2.5 w-44">เลขคัสซี / ตัวถัง</TableHead>
                    <TableHead className="py-1 px-2 w-20 text-center">งวดเดือน</TableHead>
                    <TableHead className="py-1 px-2.5 w-28">รหัสสินค้า</TableHead>
                    <TableHead className="py-1 px-2.5 min-w-[180px]">ชื่อสินค้า</TableHead>
                    <TableHead className="py-1 px-2 w-14 text-center">หมวด</TableHead>
                    <TableHead className="py-1 px-2 w-24 text-center">สี (Color)</TableHead>
                    <TableHead className="py-1 px-2.5 w-28">หมายเลขเครื่อง</TableHead>
                    <TableHead className="py-1 px-2 w-20 text-right">จำนวน #1</TableHead>
                    <TableHead className="py-1 px-2 w-20 text-right">จำนวน #2</TableHead>
                    <TableHead className="py-1 px-2.5 w-36 text-right">มูลค่าสุทธิ (บาท)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs divide-y divide-slate-200">
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={11} className="h-36 text-center text-slate-400">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                        กำลังดึงประวัติการรับตามเลขคัสซีทั้งหมด...
                      </TableCell>
                    </TableRow>
                  ) : paginatedItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                        ไม่พบข้อมูลประวัติการรับตามเลขคัสซี
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedItems.map((it, idx) => {
                      const globalIdx = (page - 1) * effectivePageSize + idx + 1
                      return (
                        <TableRow
                          key={idx}
                          className={cn(
                            "h-8 divide-x divide-slate-200 font-mono transition-colors hover:bg-rose-100/60",
                            idx % 2 === 1 ? "bg-rose-50/50" : "bg-white"
                          )}
                        >
                          <TableCell className="text-center text-slate-500 font-sans">{globalIdx}</TableCell>
                          <TableCell className="font-bold text-indigo-700">
                            <button
                              type="button"
                              onClick={() => handleDrillDownChassis(it.frame_no, "F4")}
                              className="underline hover:text-indigo-900 cursor-pointer"
                            >
                              {it.frame_no}
                            </button>
                          </TableCell>
                          <TableCell className="text-center font-semibold">{it.month_year}</TableCell>
                          <TableCell className="font-bold text-blue-700">{it.item_code}</TableCell>
                          <TableCell className="font-sans text-slate-800">{it.item_name}</TableCell>
                          <TableCell className="text-center text-slate-600">{it.item_class}</TableCell>
                          <TableCell className="text-center font-sans text-slate-700">
                            {it.color_name || it.color_code || "-"}
                          </TableCell>
                          <TableCell className="text-slate-700">{it.engine_no || "-"}</TableCell>
                          <TableCell className="text-right font-bold">{it.qty1}</TableCell>
                          <TableCell className="text-right">{it.qty2 || ""}</TableCell>
                          <TableCell className="text-right font-bold text-rose-700">
                            {formatCurrency(it.cost_amount)}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
                {items.length > 0 && (
                  <TableFooter className="sticky bottom-0 bg-slate-100 border-t-2 border-slate-300 font-mono font-bold text-xs">
                    <TableRow className="divide-x divide-slate-200">
                      <TableCell colSpan={8} className="text-right pr-4 font-sans text-slate-700">
                        รวม (Total/Engine):
                      </TableCell>
                      <TableCell className="text-right text-blue-700">
                        {Number(summaryMeta.total_qty1 || 0).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right">
                        {Number(summaryMeta.total_qty2 || 0) > 0 ? Number(summaryMeta.total_qty2).toLocaleString() : ""}
                      </TableCell>
                      <TableCell className="text-right text-rose-700">
                        {formatCurrency(summaryMeta.total_cost_amount || 0)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                )}
              </Table>
            )}

            {/* ═════════════════ F1 & F2: Vendor Directory / Product Directory (SFL01 / SFL02) ═════════════════ */}
            {(activeTab === "F1" || activeTab === "F2") && (
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-slate-100 border-b border-slate-300 shadow-sm">
                  <TableRow className="h-8 text-[11px] text-slate-700 font-semibold uppercase divide-x divide-slate-200">
                    <TableHead className="py-1 px-2 w-12 text-center">#</TableHead>
                    <TableHead className="py-1 px-2 w-20 text-center">สถานะ</TableHead>
                    <TableHead className="py-1 px-2.5 w-28 text-center">
                      {activeTab === "F1" ? "รหัสเจ้าหนี้" : "รหัสสินค้า"}
                    </TableHead>
                    <TableHead className="py-1 px-2.5 min-w-[240px]">
                      {activeTab === "F1" ? "ชื่อเจ้าหนี้ภาษาไทย" : "ชื่อสินค้าภาษาไทย"}
                    </TableHead>
                    <TableHead className="py-1 px-2.5 min-w-[200px]">
                      {activeTab === "F1" ? "ที่อยู่เจ้าหนี้" : "หมวด / ตัวคูณหน่วย"}
                    </TableHead>
                    <TableHead className="py-1 px-2 w-28 text-center">
                      {activeTab === "F1" ? "ประเภท / ผู้ติดต่อ" : "หน่วยนับ #1 / #2"}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs divide-y divide-slate-200">
                  {paginatedItems.map((it, idx) => {
                    const globalIdx = (page - 1) * effectivePageSize + idx + 1
                    return (
                      <TableRow
                        key={idx}
                        onClick={() => {
                          if (activeTab === "F1") {
                            handleDrillDownVendor(it.vendor_code, it.vendor_name, "F5")
                          } else {
                            handleDrillDownProduct(it.item_code, it.item_name, "F6")
                          }
                        }}
                        className="h-8 divide-x divide-slate-200 hover:bg-blue-50/70 cursor-pointer"
                      >
                        <TableCell className="text-center font-mono text-slate-500">{globalIdx}</TableCell>
                        <TableCell className="text-center">
                          <span className="bg-emerald-50 text-emerald-700 border-emerald-300 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                            ปกติ
                          </span>
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-blue-700 underline">
                          {activeTab === "F1" ? it.vendor_code : it.item_code}
                        </TableCell>
                        <TableCell className="font-medium text-slate-800">
                          {activeTab === "F1" ? it.vendor_name : it.item_name}
                        </TableCell>
                        <TableCell className="text-slate-600 truncate max-w-[280px]">
                          {activeTab === "F1" ? it.address || "-" : `หมวด ${it.item_class || "-"} (ตัวคูณ ${it.conv_qty || 1})`}
                        </TableCell>
                        <TableCell className="text-center font-mono">
                          {activeTab === "F1"
                            ? `${it.vendor_type || "-"} / ${it.contact_person || "-"}`
                            : `${it.unit1 || "-"} / ${it.unit2 || "-"}`}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </div>

          {/* ── 5. Bottom Pagination Bar (Exact Image 2 Style) ── */}
          <div className="px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
            <span className="text-slate-500">
              แสดง {items.length > 0 ? (page - 1) * effectivePageSize + 1 : 0} ถึง{" "}
              {Math.min(page * effectivePageSize, items.length)} จากทั้งหมด {items.length} รายการ (แสดงหน้าละ{" "}
              {effectivePageSize} แถว)
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-7 text-xs border-slate-300"
              >
                <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                ก่อนหน้า
              </Button>
              <span className="px-2 font-mono text-slate-700 dark:text-slate-300 font-semibold">
                หน้า {page} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-7 text-xs border-slate-300"
              >
                ถัดไป
                <ChevronRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </div>
          </div>
            </>
          )}
        </div>
      </div>

      {/* ── Modal F1: ค้นหาผู้แทนจำหน่าย / เจ้าหนี้ (SFL01 - BIKVM1) ── */}
      <Dialog open={isVendorModalOpen} onOpenChange={setIsVendorModalOpen}>
        <DialogContent className="max-w-2xl bg-white dark:bg-slate-900 border border-slate-300 text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Building2 className="w-5 h-5 text-blue-600" />
              <span>F1 — ค้นหาข้อมูลผู้แทนจำหน่าย / เจ้าหนี้ (BIKVM1)</span>
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3 text-xs my-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  autoFocus
                  value={vendorLookupQuery}
                  onChange={(e) => setVendorLookupQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleOpenVendorModal(vendorLookupQuery)
                  }}
                  className="pl-8 text-xs h-8 bg-white"
                />
              </div>
              <Button
                size="sm"
                onClick={() => handleOpenVendorModal(vendorLookupQuery)}
                className="h-8 text-xs bg-blue-600 text-white px-3"
              >
                ค้นหา
              </Button>
            </div>

            <div className="border border-slate-200 rounded max-h-72 overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-100 text-[11px] sticky top-0 z-10">
                  <TableRow>
                    <TableHead className="w-24 text-center">รหัสเจ้าหนี้</TableHead>
                    <TableHead>ชื่อผู้แทนจำหน่าย</TableHead>
                    <TableHead className="w-28 text-right">มูลค่ารับสะสม</TableHead>
                    <TableHead className="w-20 text-center">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingVendorLookup ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-slate-500">
                        กำลังค้นหา...
                      </TableCell>
                    </TableRow>
                  ) : vendorLookupList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-slate-500">
                        ไม่พบข้อมูลผู้แทนจำหน่าย
                      </TableCell>
                    </TableRow>
                  ) : (
                    vendorLookupList.map((v) => (
                      <TableRow
                        key={v.vendor_code}
                        onDoubleClick={() => handleSelectVendorFromModal(v)}
                        className="cursor-pointer hover:bg-blue-50/70"
                      >
                        <TableCell className="text-center font-mono font-bold text-red-700">
                          {v.vendor_code}
                        </TableCell>
                        <TableCell className="font-medium">{v.vendor_name}</TableCell>
                        <TableCell className="text-right font-mono">
                          {v.total_amount > 0 ? formatCurrency(v.total_amount) : "-"}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            onClick={() => handleSelectVendorFromModal(v)}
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
            <Button variant="outline" size="sm" onClick={() => setIsVendorModalOpen(false)} className="text-xs">
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Modal F2: ค้นหารหัสและชื่อสินค้า (SFL02 - BIKPM1) ── */}
      <Dialog open={isProductModalOpen} onOpenChange={setIsProductModalOpen}>
        <DialogContent className="max-w-2xl bg-white dark:bg-slate-900 border border-slate-300 text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Package className="w-5 h-5 text-emerald-600" />
              <span>F2 — ค้นหาข้อมูลรหัสและชื่อสินค้า (BIKPM1)</span>
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3 text-xs my-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  autoFocus
                  value={productLookupQuery}
                  onChange={(e) => setProductLookupQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleOpenProductModal(productLookupQuery)
                  }}
                  className="pl-8 text-xs h-8 bg-white"
                />
              </div>
              <Button
                size="sm"
                onClick={() => handleOpenProductModal(productLookupQuery)}
                className="h-8 text-xs bg-emerald-700 hover:bg-emerald-800 text-white px-3"
              >
                ค้นหา
              </Button>
            </div>

            <div className="border border-slate-200 rounded max-h-72 overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-100 text-[11px] sticky top-0 z-10">
                  <TableRow>
                    <TableHead className="w-32">รหัสสินค้า</TableHead>
                    <TableHead>ชื่อสินค้า</TableHead>
                    <TableHead className="w-16 text-center">หมวด</TableHead>
                    <TableHead className="w-24 text-center">หน่วยนับ</TableHead>
                    <TableHead className="w-20 text-center">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingProductLookup ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-6 text-slate-500">
                        กำลังค้นหา...
                      </TableCell>
                    </TableRow>
                  ) : productLookupList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-6 text-slate-500">
                        ไม่พบข้อมูลสินค้า
                      </TableCell>
                    </TableRow>
                  ) : (
                    productLookupList.map((p) => (
                      <TableRow
                        key={p.item_code}
                        onDoubleClick={() => handleSelectProductFromModal(p)}
                        className="cursor-pointer hover:bg-emerald-50/70"
                      >
                        <TableCell className="font-mono font-bold text-emerald-700">{p.item_code}</TableCell>
                        <TableCell className="font-medium">{p.item_name}</TableCell>
                        <TableCell className="text-center font-mono">{p.item_class || "-"}</TableCell>
                        <TableCell className="text-center">{p.unit1}</TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            onClick={() => handleSelectProductFromModal(p)}
                            className="h-6 text-[10px] px-2 bg-emerald-700 text-white"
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
            <Button variant="outline" size="sm" onClick={() => setIsProductModalOpen(false)} className="text-xs">
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Modal F4: ค้นหาเลขคัสซี / ตัวถัง (BIKSTY / BIKMP3) ── */}
      <Dialog open={isChassisModalOpen} onOpenChange={setIsChassisModalOpen}>
        <DialogContent className="max-w-2xl bg-white dark:bg-slate-900 border border-slate-300 text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Car className="w-5 h-5 text-indigo-600" />
              <span>ค้นหาข้อมูลเลขคัสซี / ตัวถัง (BIKSTY / BIKMP3)</span>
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
                    if (e.key === "Enter") handleOpenChassisModal(chassisLookupQuery)
                  }}
                  className="pl-8 text-xs h-8 bg-white"
                />
              </div>
              <Button
                size="sm"
                onClick={() => handleOpenChassisModal(chassisLookupQuery)}
                className="h-8 text-xs bg-indigo-700 hover:bg-indigo-800 text-white px-3"
              >
                ค้นหา
              </Button>
            </div>

            <div className="border border-slate-200 rounded max-h-72 overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-100 text-[11px] sticky top-0 z-10">
                  <TableRow>
                    <TableHead className="w-44">เลขคัสซี / ตัวถัง</TableHead>
                    <TableHead className="w-28 text-center">เลขเครื่อง</TableHead>
                    <TableHead>รุ่นสินค้า / เจ้าหนี้</TableHead>
                    <TableHead className="w-20 text-center">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingChassisLookup ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-slate-500">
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
                        key={c.frame_no}
                        onDoubleClick={() => handleSelectChassisFromModal(c)}
                        className="cursor-pointer hover:bg-indigo-50/70"
                      >
                        <TableCell className="font-mono font-bold text-indigo-700">{c.frame_no}</TableCell>
                        <TableCell className="text-center font-mono">{c.engine_no}</TableCell>
                        <TableCell className="font-medium">
                          {c.item_code} — {c.item_name}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            onClick={() => handleSelectChassisFromModal(c)}
                            className="h-6 text-[10px] px-2 bg-indigo-700 text-white"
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
            <Button variant="outline" size="sm" onClick={() => setIsChassisModalOpen(false)} className="text-xs">
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Modal: รายละเอียดใบรับสินค้า (Receipt Voucher Detail) ── */}
      <Dialog open={isReceiptModalOpen} onOpenChange={setIsReceiptModalOpen}>
        <DialogContent className="max-w-xl bg-white dark:bg-slate-900 border border-slate-300 text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Receipt className="w-5 h-5 text-blue-600" />
              <span>
                รายละเอียดใบรับสินค้า เลขที่ {selectedReceiptDoc?.doc_code}/
                {selectedReceiptDoc?.doc_no_formatted || selectedReceiptDoc?.doc_no}
              </span>
            </DialogTitle>
          </DialogHeader>
          {selectedReceiptDoc && (
            <div className="grid grid-cols-2 gap-2.5 text-xs bg-slate-50 p-3 rounded border border-slate-200">
              <div>
                <span className="text-slate-500">ประเภทเอกสาร:</span>{" "}
                <strong className="text-slate-900">
                  {selectedReceiptDoc.doc_code} — {selectedReceiptDoc.doc_type_label}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">วันที่รับสินค้า:</span>{" "}
                <strong className="font-mono text-slate-900">{selectedReceiptDoc.doc_date_formatted}</strong>
              </div>
              <div className="col-span-2">
                <span className="text-slate-500">ผู้จำหน่าย / เจ้าหนี้:</span>{" "}
                <strong className="font-mono text-red-700">{selectedReceiptDoc.vendor_code}</strong> —{" "}
                <strong className="text-slate-900">{selectedReceiptDoc.vendor_name}</strong>
              </div>
              <div className="col-span-2">
                <span className="text-slate-500">รหัสสินค้า:</span>{" "}
                <strong className="font-mono text-blue-700">{selectedReceiptDoc.item_code}</strong> —{" "}
                <strong className="text-slate-900">{selectedReceiptDoc.item_name}</strong>
              </div>
              <div>
                <span className="text-slate-500">เลขคัสซี / ตัวถัง:</span>{" "}
                <strong className="font-mono text-indigo-700">{selectedReceiptDoc.frame_no || "-"}</strong>
              </div>
              <div>
                <span className="text-slate-500">สี / คลังสินค้า:</span>{" "}
                <strong className="font-mono">
                  {selectedReceiptDoc.color_name || selectedReceiptDoc.color_code || "-"} /{" "}
                  {selectedReceiptDoc.warehouse || "01"}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">ใบกำกับภาษีอ้างอิง:</span>{" "}
                <strong className="font-mono">{selectedReceiptDoc.invoice_ref || "-"}</strong>
              </div>
              <div>
                <span className="text-slate-500">จำนวนรับ:</span>{" "}
                <strong className="font-mono text-blue-700">
                  {selectedReceiptDoc.qty1} {selectedReceiptDoc.unit1 || "หน่วย"}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">มูลค่าต้นทุน (ก่อนภาษี):</span>{" "}
                <strong className="font-mono text-slate-900">
                  {formatCurrency(selectedReceiptDoc.cost_amount)} บาท
                </strong>
              </div>
              <div>
                <span className="text-slate-500">มูลค่ารวมสุทธิ:</span>{" "}
                <strong className="font-mono text-rose-700">
                  {formatCurrency(selectedReceiptDoc.total_amount || selectedReceiptDoc.cost_amount)} บาท
                </strong>
              </div>
            </div>
          )}
          <DialogFooter className="flex items-center justify-between sm:justify-between">
            <div className="flex items-center gap-1.5">
              {selectedReceiptDoc?.vendor_code && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setIsReceiptModalOpen(false)
                    handleDrillDownVendor(selectedReceiptDoc.vendor_code, selectedReceiptDoc.vendor_name, "F5")
                  }}
                  className="text-xs h-7 text-blue-700 border-blue-200 hover:bg-blue-50"
                >
                  ดูยอดเจ้าหนี้รายนี้ (F5)
                </Button>
              )}
              {selectedReceiptDoc?.frame_no && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setIsReceiptModalOpen(false)
                    handleDrillDownChassis(selectedReceiptDoc.frame_no, "F14")
                  }}
                  className="text-xs h-7 text-indigo-700 border-indigo-200 hover:bg-indigo-50"
                >
                  ดูประวัติคัสซีนี้ (F14)
                </Button>
              )}
            </div>
            <Button variant="outline" size="sm" onClick={() => setIsReceiptModalOpen(false)} className="text-xs h-7">
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
