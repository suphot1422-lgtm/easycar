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
  BookOpen,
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
import { AS400DatePicker, parseAS400Date } from "@/components/ui/as400-date-picker"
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

interface NavSnapshot {
  tab: FKeyType
  page: number
  criteriaVendorCode: string
  criteriaVendorName: string
  criteriaProductCode: string
  criteriaProductName: string
  criteriaFrame: string
  criteriaMonthYear: string
  filterDocNo: string
  filterCompany: string
  filterBranch: string
  filterDept: string
  filterDocCode: string
  filterDateFrom: string
  filterDateTo: string
  items: any[]
  summaryMeta: Record<string, any>
  selectedRowKey?: string
}

export default function PAQ110CPage() {
  const router = useRouter()
  const [highlightedRowKey, setHighlightedRowKey] = useState<string | null>(null)

  // ── 1. Active F-Key Tab & Multi-Level Drill-down History Stack ──
  const [activeTab, setActiveTab] = useState<FKeyType | null>(null)
  const [navHistory, setNavHistory] = useState<NavSnapshot[]>([])
  const previousTab: FKeyType | null =
    navHistory.length > 0 ? navHistory[navHistory.length - 1].tab : null
  const isBackNavigatingRef = useRef(false)
  const preservedPageRef = useRef<number | null>(null)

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
    { code: "231", name: "เพิ่มหนี้-ปรับราคาซื้อ" },
    { code: "232", name: "เพิ่มหนี้-เจ้าหนี้การค้า" },
    { code: "251", name: "ลดหนี้-ปรับราคาซื้อ" },
    { code: "253", name: "ลดหนี้-ส่งคืนสินค้าผู้ขาย" },
    { code: "254", name: "ลดหนี้-ยกเลิกใบรับสินค้า" },
  ])

  // ── 3. Filter Criteria States (SCRN01 / SCRCFM Parameters + Image 2 Layout) ──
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
  const [criteriaMonthYear, setCriteriaMonthYear] = useState(() => {
    const today = new Date()
    const m = String(today.getMonth() + 1).padStart(2, "0")
    const y = String(today.getFullYear()).slice(-2)
    return `${m}/${y}`
  })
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
  const lastSearchedDocNoRef = useRef<string>("")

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

  // ── Executive Analytics Chart Modal State ──
  const [isChartModalOpen, setIsChartModalOpen] = useState(false)
  const [chartMetric, setChartMetric] = useState<"amount" | "qty">("amount")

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
        monthYear?: string
        companyCode?: string
        branchCode?: string
        deptCode?: string
        docCode?: string
        dateFrom?: string
        dateTo?: string
      },
      targetPage?: number
    ) => {
      const targetTab = overrideTab !== undefined ? overrideTab : activeTab
      if (!targetTab) return
      const pageToUse =
        typeof targetPage === "number"
          ? targetPage
          : preservedPageRef.current !== null
            ? preservedPageRef.current
            : 1
      preservedPageRef.current = null
      setLoading(true)
      try {
        const q = new URLSearchParams()
        q.set("tab", targetTab)
        const cmp = overrides?.companyCode !== undefined ? overrides.companyCode : filterCompany
        const brn = overrides?.branchCode !== undefined ? overrides.branchCode : filterBranch
        const dep = overrides?.deptCode !== undefined ? overrides.deptCode : filterDept
        const dcd = overrides?.docCode !== undefined ? overrides.docCode : filterDocCode
        const dFrom = overrides?.dateFrom !== undefined ? overrides.dateFrom : filterDateFrom
        const dTo = overrides?.dateTo !== undefined ? overrides.dateTo : filterDateTo

        if (cmp && cmp !== "ALL") q.set("company_code", cmp)
        if (brn && brn !== "ALL") q.set("branch_code", brn)
        if (dep && dep !== "ALL") q.set("dept_code", dep)
        if (dcd && dcd !== "ALL") q.set("doc_code", dcd)
        if (dFrom.trim()) q.set("from_date", dFrom.trim())
        if (dTo.trim()) q.set("to_date", dTo.trim())

        const my = overrides?.monthYear !== undefined ? overrides.monthYear : criteriaMonthYear
        if (my.trim()) q.set("month_year", my.trim())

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
          const fetchedItems = data.items || []
          setItems(fetchedItems)
          setSummaryMeta(data)
          const effectiveSize = targetTab === "F8" || targetTab === "F9" ? 12 : PAGE_SIZE
          const maxPage = Math.max(1, Math.ceil(fetchedItems.length / effectiveSize))
          setPage(Math.min(Math.max(1, pageToUse), maxPage))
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
    const today = new Date()
    const d = String(today.getDate()).padStart(2, "0")
    const m = String(today.getMonth() + 1).padStart(2, "0")
    const y = String(today.getFullYear()).slice(-2)
    setFilterCompany("99")
    setFilterBranch("00")
    setFilterDept("ALL")
    setFilterDocCode("ALL")
    setFilterDateFrom(`01/${m}/${y}`)
    setFilterDateTo(`${d}/${m}/${y}`)
    setCriteriaMonthYear(`${m}/${y}`)
    setFilterDocNo("")
    setCriteriaVendorCode("")
    setCriteriaVendorName("")
    setCriteriaProductCode("")
    setCriteriaProductName("")
    setCriteriaFrame("")
    lastSearchedVendorRef.current = ""
    lastSearchedProductRef.current = ""
    lastSearchedFrameRef.current = ""
    setNavHistory([])
    setHighlightedRowKey(null)
    setActiveTab(null)
    setItems([])
    setSummaryMeta({})
    setPage(1)
  }

  // ── 7. Multi-Level Navigation Snapshot & Drill-down Helpers ──
  const pushCurrentSnapshot = (selectedRowKey?: string) => {
    if (!activeTab) return
    const snapshot: NavSnapshot = {
      tab: activeTab,
      page,
      criteriaVendorCode,
      criteriaVendorName,
      criteriaProductCode,
      criteriaProductName,
      criteriaFrame,
      criteriaMonthYear,
      filterDocNo,
      filterCompany,
      filterBranch,
      filterDept,
      filterDocCode,
      filterDateFrom,
      filterDateTo,
      items,
      summaryMeta,
      selectedRowKey,
    }
    setNavHistory((prev) => [...prev, snapshot])
    setHighlightedRowKey(null)
  }

  const handleDrillDownVendor = (vendorCode: string, vendorName?: string, targetFKey: FKeyType = "F5") => {
    if (!vendorCode) return
    const cleanCode = vendorCode.trim().toUpperCase()
    pushCurrentSnapshot(`V:${cleanCode}`)
    setCriteriaVendorCode(cleanCode)
    setCriteriaProductCode("")
    setCriteriaProductName("")
    setCriteriaFrame("")
    lastSearchedVendorRef.current = cleanCode
    lastSearchedProductRef.current = ""
    lastSearchedFrameRef.current = ""
    if (vendorName && vendorName.trim()) {
      setCriteriaVendorName(vendorName.trim())
    } else {
      handleLookupVendorByCode(cleanCode, false)
    }
    isBackNavigatingRef.current = true
    setActiveTab(targetFKey)
    fetchInquiryData(targetFKey, { vendorCode: cleanCode, productCode: "", frameNo: "" }, 1)
  }

  const handleDrillDownProduct = (
    itemCode: string,
    itemName?: string,
    explicitTargetFKey?: FKeyType,
    rowVendorCode?: string,
    rowVendorName?: string,
    rowFrameNo?: string
  ) => {
    if (!itemCode) return
    const cleanCode = itemCode.trim().toUpperCase()
    pushCurrentSnapshot(`P:${(rowVendorCode || "").trim().toUpperCase()}|${cleanCode}|${(rowFrameNo || "").trim().toUpperCase()}`)

    // Preserve existing Vendor filter (or use row vendor when drilling down from F5 Receipt By Vendor)
    const keepVendorCode =
      criteriaVendorCode.trim().toUpperCase() ||
      (activeTab === "F5" && rowVendorCode ? rowVendorCode.trim().toUpperCase() : "")
    const keepVendorName = criteriaVendorCode.trim()
      ? criteriaVendorName
      : activeTab === "F5" && rowVendorName
        ? rowVendorName.trim()
        : ""
    // Preserve existing Frame filter when drilling down from F7 (Receipt By Engine)
    const keepFrameNo =
      activeTab === "F7"
        ? criteriaFrame.trim().toUpperCase() || (rowFrameNo ? rowFrameNo.trim().toUpperCase() : "")
        : ""

    setCriteriaProductCode(cleanCode)
    setCriteriaVendorCode(keepVendorCode)
    setCriteriaVendorName(keepVendorName)
    setCriteriaFrame(keepFrameNo)
    lastSearchedProductRef.current = cleanCode
    lastSearchedVendorRef.current = keepVendorCode
    lastSearchedFrameRef.current = keepFrameNo

    if (itemName && itemName.trim() && itemName.trim() !== cleanCode) {
      setCriteriaProductName(itemName.trim())
    } else {
      handleLookupProductByCode(cleanCode, false)
    }
    if (keepVendorCode && !keepVendorName) {
      handleLookupVendorByCode(keepVendorCode, false)
    }

    // Dynamic drilldown flow:
    // If from F7 -> go to F4 (Receipt by Engine/Date)
    // If from F5 or F6 -> go to F3 (Receipt by Date)
    // If from F11 -> go to F6 (Receipt by Product)
    const effectiveTarget: FKeyType =
      explicitTargetFKey ||
      (activeTab === "F7" ? "F4" : activeTab === "F5" || activeTab === "F6" ? "F3" : "F6")
    // คงช่วงวันที่เดิมที่ผู้ใช้อยู่ (ห้ามแอบขยายช่วงวันที่เป็นต้นปี)
    isBackNavigatingRef.current = true
    setActiveTab(effectiveTarget)
    fetchInquiryData(
      effectiveTarget,
      { productCode: cleanCode, vendorCode: keepVendorCode, frameNo: keepFrameNo, dateFrom: filterDateFrom },
      1
    )
  }

  const handleDrillDownChassis = (frameNo: string, targetFKey: FKeyType = "F4") => {
    if (!frameNo) return
    const cleanFrame = frameNo.trim().toUpperCase()
    pushCurrentSnapshot(`F:${cleanFrame}`)
    const keepVendorCode = criteriaVendorCode.trim().toUpperCase()
    const keepProductCode = criteriaProductCode.trim().toUpperCase()
    // คงช่วงวันที่เดิมที่ผู้ใช้อยู่ (ห้ามแอบขยายช่วงวันที่เป็นต้นปี)
    setCriteriaFrame(cleanFrame)
    lastSearchedFrameRef.current = cleanFrame
    isBackNavigatingRef.current = true
    setActiveTab(targetFKey)
    fetchInquiryData(
      targetFKey,
      { frameNo: cleanFrame, vendorCode: keepVendorCode, productCode: keepProductCode, dateFrom: filterDateFrom },
      1
    )
  }

  const computeDateRangeForMonthYear = (mmStr: string, yyStr: string) => {
    const cleanMM = mmStr.padStart(2, "0")
    const cleanYY = yyStr.padStart(2, "0")
    const today = new Date()
    const curMM = String(today.getMonth() + 1).padStart(2, "0")
    const curYY = String(today.getFullYear()).slice(-2)
    const curDD = String(today.getDate()).padStart(2, "0")
    const dateFrom = `01/${cleanMM}/${cleanYY}`
    let endDay = curDD
    if (cleanMM !== curMM || cleanYY !== curYY) {
      const fullYear = 2000 + (parseInt(cleanYY, 10) || 26)
      const monthNum = parseInt(cleanMM, 10) || 1
      const lastDay = new Date(fullYear, monthNum, 0).getDate()
      endDay = String(lastDay).padStart(2, "0")
    }
    const dateTo = `${endDay}/${cleanMM}/${cleanYY}`
    return { dateFrom, dateTo }
  }

  const handleDateFromChange = (newVal: string) => {
    setFilterDateFrom(newVal)
    const parsedFrom = parseAS400Date(newVal)
    if (parsedFrom) {
      const mm = String(parsedFrom.month).padStart(2, "0")
      const yy = parsedFrom.yy
      setCriteriaMonthYear(`${mm}/${yy}`)
      const parsedTo = parseAS400Date(filterDateTo)
      if (
        parsedTo &&
        new Date(parsedFrom.year, parsedFrom.month - 1, parsedFrom.day).getTime() >
          new Date(parsedTo.year, parsedTo.month - 1, parsedTo.day).getTime()
      ) {
        const lastDay = new Date(parsedFrom.year, parsedFrom.month, 0).getDate()
        setFilterDateTo(`${String(lastDay).padStart(2, "0")}/${mm}/${yy}`)
      }
    }
    if (!activeTab) setActiveTab("F3")
  }

  const handleDateToChange = (newVal: string) => {
    setFilterDateTo(newVal)
    const parsedTo = parseAS400Date(newVal)
    if (parsedTo) {
      const mm = String(parsedTo.month).padStart(2, "0")
      const yy = parsedTo.yy
      const parsedFrom = parseAS400Date(filterDateFrom)
      if (
        parsedFrom &&
        new Date(parsedTo.year, parsedTo.month - 1, parsedTo.day).getTime() <
          new Date(parsedFrom.year, parsedFrom.month - 1, parsedFrom.day).getTime()
      ) {
        setFilterDateFrom(`01/${mm}/${yy}`)
        setCriteriaMonthYear(`${mm}/${yy}`)
      }
    }
    if (!activeTab) setActiveTab("F3")
  }

  const handleMonthYearSelectChange = (newMM: string, newYY: string) => {
    const cleanMM = newMM.padStart(2, "0")
    const cleanYY = newYY.padStart(2, "0")
    const nextMY = `${cleanMM}/${cleanYY}`
    const { dateFrom, dateTo } = computeDateRangeForMonthYear(cleanMM, cleanYY)
    setCriteriaMonthYear(nextMY)
    setFilterDateFrom(dateFrom)
    setFilterDateTo(dateTo)
    if (!activeTab) setActiveTab("F3")
  }

  const handleDrillDownMonth = (monthNo: string | number, explicitTargetTab?: FKeyType) => {
    const mm = String(monthNo).padStart(2, "0")
    let yy = String(new Date().getFullYear()).slice(-2)
    if (criteriaMonthYear && criteriaMonthYear.includes("/")) {
      yy = criteriaMonthYear.split("/")[1]
    } else if (summaryMeta.current_year) {
      yy = String(summaryMeta.current_year).slice(-2)
    }
    const targetMY = `${mm}/${yy}`
    const { dateFrom: drillDateFrom, dateTo: drillDateTo } = computeDateRangeForMonthYear(mm, yy)
    const targetTab: FKeyType = explicitTargetTab || (activeTab === "F9" ? "F11" : "F10")
    pushCurrentSnapshot()
    setCriteriaMonthYear(targetMY)
    setFilterDateFrom(drillDateFrom)
    setFilterDateTo(drillDateTo)
    isBackNavigatingRef.current = true
    setActiveTab(targetTab)
    fetchInquiryData(
      targetTab,
      {
        monthYear: targetMY,
        dateFrom: drillDateFrom,
        dateTo: drillDateTo,
        vendorCode: criteriaVendorCode,
        productCode: criteriaProductCode,
      },
      1
    )
  }

  const handleBackToPreviousTab = useCallback(
    (targetHistoryIdx?: number) => {
      if (navHistory.length === 0) return
      const idx = typeof targetHistoryIdx === "number" ? targetHistoryIdx : navHistory.length - 1
      const snapshot = navHistory[idx]
      if (!snapshot) return

      setNavHistory((prev) => prev.slice(0, idx))
      isBackNavigatingRef.current = true
      preservedPageRef.current = snapshot.page

      lastSearchedVendorRef.current = snapshot.criteriaVendorCode.trim().toUpperCase()
      lastSearchedProductRef.current = snapshot.criteriaProductCode.trim().toUpperCase()
      lastSearchedFrameRef.current = snapshot.criteriaFrame.trim().toUpperCase()

      setCriteriaVendorCode(snapshot.criteriaVendorCode)
      setCriteriaVendorName(snapshot.criteriaVendorName)
      setCriteriaProductCode(snapshot.criteriaProductCode)
      setCriteriaProductName(snapshot.criteriaProductName)
      setCriteriaFrame(snapshot.criteriaFrame)
      setCriteriaMonthYear(snapshot.criteriaMonthYear)
      setFilterDocNo(snapshot.filterDocNo)
      setFilterCompany(snapshot.filterCompany)
      setFilterBranch(snapshot.filterBranch)
      setFilterDept(snapshot.filterDept)
      setFilterDocCode(snapshot.filterDocCode)
      setFilterDateFrom(snapshot.filterDateFrom)
      setFilterDateTo(snapshot.filterDateTo)

      if (snapshot.items && snapshot.items.length > 0) {
        setItems(snapshot.items)
        setSummaryMeta(snapshot.summaryMeta || {})
      }
      setPage(snapshot.page)
      setActiveTab(snapshot.tab)
      setHighlightedRowKey(snapshot.selectedRowKey || null)

      fetchInquiryData(
        snapshot.tab,
        {
          vendorCode: snapshot.criteriaVendorCode,
          productCode: snapshot.criteriaProductCode,
          frameNo: snapshot.criteriaFrame,
          docNo: snapshot.filterDocNo,
          monthYear: snapshot.criteriaMonthYear,
          companyCode: snapshot.filterCompany,
          branchCode: snapshot.filterBranch,
          deptCode: snapshot.filterDept,
          docCode: snapshot.filterDocCode,
          dateFrom: snapshot.filterDateFrom,
          dateTo: snapshot.filterDateTo,
        },
        snapshot.page
      )
    },
    [navHistory, fetchInquiryData]
  )

  const handleSelectRibbonTab = useCallback(
    (targetKey: FKeyType) => {
      // If user clicks a tab that exists in the drill-down history stack, pop back and restore its state & page!
      const histIdx = navHistory.map((h) => h.tab).lastIndexOf(targetKey)
      if (histIdx !== -1) {
        handleBackToPreviousTab(histIdx)
        return
      }
      // If user had drilled down (mutating filters) and now switches to a brand-new tab, restore base filters from root snapshot
      if (navHistory.length > 0) {
        const root = navHistory[0]
        lastSearchedVendorRef.current = root.criteriaVendorCode.trim().toUpperCase()
        lastSearchedProductRef.current = root.criteriaProductCode.trim().toUpperCase()
        lastSearchedFrameRef.current = root.criteriaFrame.trim().toUpperCase()
        setCriteriaVendorCode(root.criteriaVendorCode)
        setCriteriaVendorName(root.criteriaVendorName)
        setCriteriaProductCode(root.criteriaProductCode)
        setCriteriaProductName(root.criteriaProductName)
        setCriteriaFrame(root.criteriaFrame)
        setCriteriaMonthYear(root.criteriaMonthYear)
        setFilterDocNo(root.filterDocNo)
        setFilterDateFrom(root.filterDateFrom)
        setFilterDateTo(root.filterDateTo)
        setNavHistory([])
        isBackNavigatingRef.current = true
        setActiveTab(targetKey)
        fetchInquiryData(
          targetKey,
          {
            vendorCode: root.criteriaVendorCode,
            productCode: root.criteriaProductCode,
            frameNo: root.criteriaFrame,
            docNo: root.filterDocNo,
            monthYear: root.criteriaMonthYear,
            dateFrom: root.filterDateFrom,
            dateTo: root.filterDateTo,
          },
          1
        )
        return
      }
      setNavHistory([])
      setActiveTab(targetKey)
    },
    [navHistory, handleBackToPreviousTab, fetchInquiryData]
  )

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
    const targetTab = activeTab || "F3"
    if (!activeTab) setActiveTab(targetTab)
    fetchInquiryData(targetTab, { vendorCode: v.vendor_code })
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
        )
        if (exact) {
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
    const targetTab = activeTab || "F3"
    if (!activeTab) setActiveTab(targetTab)
    fetchInquiryData(targetTab, { productCode: p.item_code })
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
        )
        if (exact) {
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
    const targetTab = activeTab || "F4"
    if (!activeTab) setActiveTab(targetTab)
    fetchInquiryData(targetTab, { frameNo: c.frame_no })
  }

  // ── Live Search (1st character, 150ms debounce) for Vendor / Product / Chassis Modals ──
  useEffect(() => {
    if (!isVendorModalOpen) return
    let active = true
    const timer = setTimeout(async () => {
      setLoadingVendorLookup(true)
      try {
        const res = await fetch(`${API_BASE}/api/v1/rec/paq110?tab=F1&search=${encodeURIComponent(vendorLookupQuery)}&limit=200`)
        if (res.ok && active) {
          const data = await res.json()
          setVendorLookupList(data.items || [])
        }
      } catch {
        // ignore
      } finally {
        if (active) setLoadingVendorLookup(false)
      }
    }, 150)
    return () => { active = false; clearTimeout(timer) }
  }, [isVendorModalOpen, vendorLookupQuery])

  useEffect(() => {
    if (!isProductModalOpen) return
    let active = true
    const timer = setTimeout(async () => {
      setLoadingProductLookup(true)
      try {
        const res = await fetch(`${API_BASE}/api/v1/rec/paq110?tab=F2&search=${encodeURIComponent(productLookupQuery)}&limit=200`)
        if (res.ok && active) {
          const data = await res.json()
          setProductLookupList(data.items || [])
        }
      } catch {
        // ignore
      } finally {
        if (active) setLoadingProductLookup(false)
      }
    }, 150)
    return () => { active = false; clearTimeout(timer) }
  }, [isProductModalOpen, productLookupQuery])

  useEffect(() => {
    if (!isChassisModalOpen) return
    let active = true
    const timer = setTimeout(async () => {
      setLoadingChassisLookup(true)
      try {
        const res = await fetch(`${API_BASE}/api/v1/rec/paq110?tab=CHASSIS_LOOKUP&search=${encodeURIComponent(chassisLookupQuery)}&limit=200`)
        if (res.ok && active) {
          const data = await res.json()
          setChassisLookupList(data.items || [])
        }
      } catch {
        // ignore
      } finally {
        if (active) setLoadingChassisLookup(false)
      }
    }, 150)
    return () => { active = false; clearTimeout(timer) }
  }, [isChassisModalOpen, chassisLookupQuery])

  // ── Auto-search on 1st character (180ms debounce) for Vendor, Product, Chassis, and DocNo ──
  useEffect(() => {
    const clean = criteriaProductCode.trim().toUpperCase()
    if (clean === lastSearchedProductRef.current) return
    const timer = setTimeout(() => {
      lastSearchedProductRef.current = clean
      handleLookupProductByCode(clean, true)
    }, 180)
    return () => clearTimeout(timer)
  }, [criteriaProductCode, activeTab])

  useEffect(() => {
    const clean = criteriaVendorCode.trim().toUpperCase()
    if (clean === lastSearchedVendorRef.current) return
    const timer = setTimeout(() => {
      lastSearchedVendorRef.current = clean
      handleLookupVendorByCode(clean, true)
    }, 180)
    return () => clearTimeout(timer)
  }, [criteriaVendorCode, activeTab])

  useEffect(() => {
    const clean = criteriaFrame.trim().toUpperCase()
    if (clean === lastSearchedFrameRef.current) return
    const timer = setTimeout(() => {
      lastSearchedFrameRef.current = clean
      const targetTab = activeTab || "F4"
      if (!activeTab && clean) setActiveTab("F4")
      if (activeTab || clean) {
        fetchInquiryData(targetTab, { frameNo: clean })
      }
    }, 180)
    return () => clearTimeout(timer)
  }, [criteriaFrame, activeTab])

  useEffect(() => {
    const clean = filterDocNo.trim()
    if (clean === lastSearchedDocNoRef.current) return
    const timer = setTimeout(() => {
      lastSearchedDocNoRef.current = clean
      const targetTab = activeTab || "F3"
      if (!activeTab && clean) {
        setActiveTab("F3")
      } else if (activeTab) {
        fetchInquiryData(targetTab, { docNo: clean }, 1)
      }
    }, 350)
    return () => clearTimeout(timer)
  }, [filterDocNo, activeTab, fetchInquiryData])

  // ── 9. Global Keyboard Shortcuts (F1 - F14) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isVendorModalOpen || isProductModalOpen || isChassisModalOpen || isReceiptModalOpen || isChartModalOpen) {
        return
      }
      if (e.key === "F1" && e.shiftKey) {
        e.preventDefault()
        handleSelectRibbonTab("F13")
      } else if (e.key === "F2" && e.shiftKey) {
        e.preventDefault()
        handleSelectRibbonTab("F14")
      } else if (e.key === "F1") {
        e.preventDefault()
        handleOpenVendorModal()
      } else if (e.key === "F2") {
        e.preventDefault()
        handleOpenProductModal()
      } else if (e.key === "F3") {
        e.preventDefault()
        handleSelectRibbonTab("F3")
      } else if (e.key === "F4") {
        e.preventDefault()
        handleSelectRibbonTab("F4")
      } else if (e.key === "F5") {
        e.preventDefault()
        handleSelectRibbonTab("F5")
      } else if (e.key === "F6") {
        e.preventDefault()
        handleSelectRibbonTab("F6")
      } else if (e.key === "F7") {
        e.preventDefault()
        handleSelectRibbonTab("F7")
      } else if (e.key === "F8") {
        e.preventDefault()
        handleSelectRibbonTab("F8")
      } else if (e.key === "F9") {
        e.preventDefault()
        handleSelectRibbonTab("F9")
      } else if (e.key === "F10") {
        e.preventDefault()
        handleSelectRibbonTab("F10")
      } else if (e.key === "F11") {
        e.preventDefault()
        handleSelectRibbonTab("F11")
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
    isChartModalOpen,
    previousTab,
    handleSelectRibbonTab,
    handleBackToPreviousTab,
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
      headers = ["#", "รหัสเจ้าหนี้", "ชื่อเจ้าหนี้การค้า", "รหัสสินค้า", "ชื่อสินค้า", "วันที่รับ", "ประเภทการรับ", "เลขที่ใบรับ", "เลขคัสซี / ตัวถัง", "สี", "จำนวนรับ #1", "จำนวนรับ #2", "มูลค่าต้นทุน", "จำนวนคืน #1", "จำนวนคืน #2", "มูลค่าการคืน", "สุทธิ"]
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
        r.rec_qty1 || 0,
        r.rec_qty2 || 0,
        r.rec_cost || 0,
        r.ret_qty1 || 0,
        r.ret_qty2 || 0,
        r.ret_cost || 0,
        r.net_cost ?? r.cost_amount ?? 0,
      ])
    } else if (activeTab === "F4") {
      title = "รายการรับตามคัสซีและวันที่ (F4)"
      headers = ["#", "เลขคัสซี / ตัวถัง", "วันที่รับ", "ประเภทการรับ", "เลขที่ใบรับ", "รหัสเจ้าหนี้", "ชื่อเจ้าหนี้การค้า", "รหัสสินค้า - ชื่อสินค้า", "สี", "จำนวนรับ #1", "จำนวนรับ #2", "มูลค่าต้นทุน", "จำนวนคืน #1", "จำนวนคืน #2", "มูลค่าการคืน", "สุทธิ"]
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
        r.rec_qty1 || 0,
        r.rec_qty2 || 0,
        r.rec_cost || 0,
        r.ret_qty1 || 0,
        r.ret_qty2 || 0,
        r.ret_cost || 0,
        r.net_cost ?? r.cost_amount ?? 0,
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
        headers = ["#", "รหัสสินค้า", "รหัสเจ้าหนี้", "ชื่อเจ้าหนี้การค้า", "รายละเอียดสินค้า", "หมวด", "สี", "เดือนนี้ #1", "เดือนนี้ #2", "มูลค่าเดือนนี้ (บาท)", "มูลค่าสะสม YTD (บาท)"]
        rows = items.map((r, i) => [
          i + 1,
          r.item_code,
          r.vendor_code || "-",
          r.vendor_name || "-",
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

  // ── 12. All 10 Inquiry F-Key Cards in 2 Uniform Rows (5 Cards Each Row) ──
  const primaryFKeyTabs: { key: FKeyType; label: string; desc: string; as400Title: string }[] = [
    { key: "F3", label: "ใบรับตามวันที่", desc: "Rec.By Date", as400Title: "F3 - Received By Date" },
    { key: "F4", label: "รับตามคัสซี/วันที่", desc: "By Engine/Date", as400Title: "F4 - Receipt By Engine/Date" },
    { key: "F5", label: "รับตามเจ้าหนี้", desc: "Rec.By Vendor", as400Title: "F5 - Receipt By Vendor" },
    { key: "F6", label: "รับตามรหัสสินค้า", desc: "By Item No.", as400Title: "F6 - Receipt By Product" },
    { key: "F7", label: "รับตามเลขคัสซี", desc: "By Engine No.", as400Title: "F7 - Receipt By Engine" },
  ]

  const secondaryFKeyTabs: { key: FKeyType; label: string; desc: string; as400Title: string }[] = [
    { key: "F10", label: "จัดอันดับเจ้าหนี้", desc: "Rank/Vend.", as400Title: "F10 - Top Ranking By Vendor" },
    { key: "F11", label: "จัดอันดับสินค้า", desc: "Rank/Item", as400Title: "F11 - Top Ranking By Product" },
    { key: "F8", label: "สรุปยอดเจ้าหนี้", desc: "Sum By Vend.", as400Title: "F8 - Summary By Vendor" },
    { key: "F9", label: "สรุปยอดสินค้า", desc: "Sum By Item", as400Title: "F9 - Summary By Product" },
    { key: "F14", label: "สรุปยอดคัสซี", desc: "Rec/Frame", as400Title: "F14 - All Receipt By Engine" },
  ]

  const currentTabConfig = useMemo(() => {
    return [...primaryFKeyTabs, ...secondaryFKeyTabs].find((t) => t.key === activeTab) || null
  }, [activeTab])

  // ── Executive Analytics Chart Data Computation (Supports F3 - F14) ──
  const executiveChartData = useMemo(() => {
    const palette = [
      "#2563eb", // blue-600
      "#4f46e5", // indigo-600
      "#059669", // emerald-600
      "#d97706", // amber-600
      "#e11d48", // rose-600
      "#64748b", // slate-500
    ]

    if (!activeTab || items.length === 0) {
      return {
        mode: "EMPTY" as const,
        chartTitle: "กราฟวิเคราะห์สำหรับผู้บริหาร",
        donutTitle: "สัดส่วนการรับสินค้า",
        kpis: [] as { label: string; value: string; sub: string; accent: string }[],
        monthlyBars: [] as {
          monthNo: number
          label: string
          curVal: number
          lastVal: number
        }[],
        rankBars: [] as {
          rank: number
          code: string
          name: string
          primaryVal: number
          secondaryVal: number
          sharePct: number
          primaryLabel: string
          secondaryLabel: string
        }[],
        donutSegments: [] as {
          label: string
          value: number
          pct: number
          color: string
        }[],
        maxVal: 1,
        totalPrimary: 0,
      }
    }

    const isQty = chartMetric === "qty"
    const fmtVal = (v: number) =>
      isQty ? `${v.toLocaleString("en-US")} หน่วย` : `${formatCurrency(v)} บาท`

    // ── MODE 1: F8 / F9 (12-Month YoY Comparison) ──
    if (activeTab === "F8" || activeTab === "F9") {
      const monthlyBars = items.map((r, i) => ({
        monthNo: Number(r.month_no || i + 1),
        label: String(r.month_name || `เดือน ${i + 1}`).replace("คม", "").replace("ยน", ""),
        curVal: Number(isQty ? r.cur_qty1 || 0 : r.cur_cost || 0),
        lastVal: Number(isQty ? r.last_qty1 || 0 : r.last_cost || 0),
      }))
      const totalCur = monthlyBars.reduce((s, m) => s + m.curVal, 0)
      const totalLast = monthlyBars.reduce((s, m) => s + m.lastVal, 0)
      const yoyPct =
        totalLast > 0 ? ((totalCur - totalLast) / totalLast) * 100 : totalCur > 0 ? 100 : 0
      const peakMonth = [...monthlyBars].sort((a, b) => b.curVal - a.curVal)[0]
      const maxVal = Math.max(
        1,
        ...monthlyBars.map((m) => Math.max(m.curVal, m.lastVal))
      )

      // Quarterly Donut Breakdown (Q1 - Q4 of Current Year)
      const qTotals = [
        {
          label: "ไตรมาส 1 (ม.ค.–มี.ค.)",
          value: monthlyBars.slice(0, 3).reduce((s, m) => s + m.curVal, 0),
        },
        {
          label: "ไตรมาส 2 (เม.ย.–มิ.ย.)",
          value: monthlyBars.slice(3, 6).reduce((s, m) => s + m.curVal, 0),
        },
        {
          label: "ไตรมาส 3 (ก.ค.–ก.ย.)",
          value: monthlyBars.slice(6, 9).reduce((s, m) => s + m.curVal, 0),
        },
        {
          label: "ไตรมาส 4 (ต.ค.–ธ.ค.)",
          value: monthlyBars.slice(9, 12).reduce((s, m) => s + m.curVal, 0),
        },
      ]
      const donutSegments = qTotals.map((q, idx) => ({
        label: q.label,
        value: q.value,
        pct: totalCur > 0 ? (q.value / totalCur) * 100 : 0,
        color: palette[idx % palette.length],
      }))

      return {
        mode: "YOY_12M" as const,
        chartTitle:
          activeTab === "F8"
            ? "กราฟเปรียบเทียบยอดรับตามเจ้าหนี้ 12 เดือน (ปีนี้ vs ปีก่อน)"
            : "กราฟเปรียบเทียบยอดรับตามสินค้า 12 เดือน (ปีนี้ vs ปีก่อน)",
        donutTitle: "สัดส่วนยอดรับปีนี้แยกตามไตรมาส (Q1–Q4)",
        kpis: [
          {
            label: "ยอดรับรวมปีนี้ (Current Year)",
            value: fmtVal(totalCur),
            sub: "สะสมทั้ง 12 งวดเดือน",
            accent: "text-blue-700 bg-blue-50 border-blue-200",
          },
          {
            label: "ยอดรับรวมปีก่อน (Last Year)",
            value: fmtVal(totalLast),
            sub: "ฐานเปรียบเทียบปีก่อน",
            accent: "text-slate-700 bg-slate-50 border-slate-200",
          },
          {
            label: "อัตราเติบโต (YoY Growth)",
            value: `${yoyPct >= 0 ? "+" : ""}${yoyPct.toFixed(1)}%`,
            sub: yoyPct >= 0 ? "เพิ่มขึ้นจากปีก่อน" : "ลดลงจากปีก่อน",
            accent:
              yoyPct >= 0
                ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                : "text-rose-700 bg-rose-50 border-rose-200",
          },
          {
            label: "เดือนที่รับสูงสุด (Peak Month)",
            value: peakMonth && peakMonth.curVal > 0 ? peakMonth.label : "-",
            sub: peakMonth ? fmtVal(peakMonth.curVal) : "-",
            accent: "text-indigo-700 bg-indigo-50 border-indigo-200",
          },
        ],
        monthlyBars,
        rankBars: [],
        donutSegments,
        maxVal,
        totalPrimary: totalCur,
      }
    }

    // ── MODE 2: F10 / F11 / F13 (Top Ranking Leaderboard: Current YTD vs Last YTD) ──
    if (activeTab === "F10" || activeTab === "F11" || activeTab === "F13") {
      const mapped = items.map((r, i) => {
        const code = String(r.vendor_code || r.item_code || r.frame_no || `#${i + 1}`)
        const name = String(r.vendor_name || r.item_name || r.engine_no || code)
        const primaryVal = Number(
          isQty
            ? r.cur_ytd_qty1 ?? r.cur_month_qty1 ?? r.cur_ytd_amount ?? 0
            : r.cur_ytd_amount ?? 0
        )
        const secondaryVal = Number(
          isQty
            ? r.last_ytd_qty1 ?? r.cur_month_qty1 ?? r.last_ytd_amount ?? 0
            : r.last_ytd_amount ?? r.cur_month_amount ?? 0
        )
        return {
          rank: Number(r.cur_rank || i + 1),
          code,
          name,
          primaryVal,
          secondaryVal,
          mtdVal: Number(r.cur_month_amount || 0),
        }
      })
      const totalPrimary = mapped.reduce((s, r) => s + r.primaryVal, 0)
      const totalSecondary = mapped.reduce((s, r) => s + r.secondaryVal, 0)
      const totalMtd = mapped.reduce((s, r) => s + r.mtdVal, 0)
      const top10 = mapped.slice(0, 10).map((r) => ({
        rank: r.rank,
        code: r.code,
        name: r.name,
        primaryVal: r.primaryVal,
        secondaryVal: r.secondaryVal,
        sharePct: totalPrimary > 0 ? (r.primaryVal / totalPrimary) * 100 : 0,
        primaryLabel: "สะสมปีนี้ (YTD)",
        secondaryLabel: "สะสมปีก่อน",
      }))
      const maxVal = Math.max(
        1,
        ...top10.map((r) => Math.max(r.primaryVal, r.secondaryVal))
      )

      const top5 = mapped.slice(0, 5)
      const othersVal = mapped.slice(5).reduce((s, r) => s + r.primaryVal, 0)
      const donutSegments = [
        ...top5.map((r, idx) => ({
          label: `${r.code} ${r.name}`.slice(0, 26),
          value: r.primaryVal,
          pct: totalPrimary > 0 ? (r.primaryVal / totalPrimary) * 100 : 0,
          color: palette[idx % palette.length],
        })),
        ...(othersVal > 0
          ? [
            {
              label: "อื่นๆ รวมกัน (Others)",
              value: othersVal,
              pct: totalPrimary > 0 ? (othersVal / totalPrimary) * 100 : 0,
              color: palette[5],
            },
          ]
          : []),
      ]

      const top1 = top10[0]
      const yoyPct =
        totalSecondary > 0
          ? ((totalPrimary - totalSecondary) / totalSecondary) * 100
          : 0

      return {
        mode: "RANKING" as const,
        chartTitle:
          activeTab === "F10"
            ? "กราฟจัดอันดับเจ้าหนี้สูงสุด Top 10 (เทียบยอดสะสมปีนี้ vs ปีก่อน)"
            : activeTab === "F11"
              ? "กราฟจัดอันดับสินค้าสูงสุด Top 10 (เทียบยอดสะสมปีนี้ vs ปีก่อน)"
              : "กราฟจัดอันดับคัสซีสูงสุด Top 10 (เทียบยอดสะสมปีนี้ vs ปีก่อน)",
        donutTitle: "สัดส่วนการพึ่งพิง 5 อันดับแรก (Top 5 Concentration)",
        kpis: [
          {
            label: "ยอดสะสมรวมปีนี้ (Total YTD)",
            value: fmtVal(totalPrimary),
            sub: `จากทั้งหมด ${items.length} อันดับ`,
            accent: "text-blue-700 bg-blue-50 border-blue-200",
          },
          {
            label: "ยอดรับงวดเดือนนี้ (Total MTD)",
            value: `${formatCurrency(totalMtd)} บาท`,
            sub: `งวดเดือน ${criteriaMonthYear}`,
            accent: "text-indigo-700 bg-indigo-50 border-indigo-200",
          },
          {
            label: "อันดับ 1 สูงสุด (Top #1)",
            value: top1 ? `${top1.code} (${top1.sharePct.toFixed(1)}%)` : "-",
            sub: top1 ? top1.name : "-",
            accent: "text-amber-700 bg-amber-50 border-amber-200",
          },
          {
            label: "เทียบยอดสะสมปีก่อน (YoY)",
            value: `${yoyPct >= 0 ? "+" : ""}${yoyPct.toFixed(1)}%`,
            sub: `ปีก่อน ${fmtVal(totalSecondary)}`,
            accent:
              yoyPct >= 0
                ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                : "text-rose-700 bg-rose-50 border-rose-200",
          },
        ],
        monthlyBars: [],
        rankBars: top10,
        donutSegments,
        maxVal,
        totalPrimary,
      }
    }

    // ── MODE 3: F5 / F6 / F7 (Monthly MTD vs Cumulative YTD by Item & Color) ──
    if (activeTab === "F5" || activeTab === "F6" || activeTab === "F7") {
      const groupMap: Record<
        string,
        { code: string; name: string; mtd: number; ytd: number }
      > = {}
      const colorMap: Record<string, number> = {}

      for (const r of items) {
        const key = String(r.item_code || r.frame_no || "UNKNOWN").trim()
        const name = String(r.item_name || key).trim()
        const mtd = Number(isQty ? r.mtd_qty1 || 0 : r.mtd_amount || 0)
        const ytd = Number(isQty ? r.ytd_qty1 ?? r.mtd_qty1 ?? 0 : r.ytd_amount || 0)
        if (!groupMap[key]) {
          groupMap[key] = { code: key, name, mtd: 0, ytd: 0 }
        }
        groupMap[key].mtd += mtd
        groupMap[key].ytd += ytd

        const colKey =
          String(r.color_name || r.color_code || r.item_class || "มาตรฐาน").trim() ||
          "มาตรฐาน"
        colorMap[colKey] = (colorMap[colKey] || 0) + (ytd > 0 ? ytd : mtd)
      }

      const sorted = Object.values(groupMap).sort((a, b) => b.ytd - a.ytd)
      const totalYtd = sorted.reduce((s, r) => s + r.ytd, 0)
      const totalMtd = sorted.reduce((s, r) => s + r.mtd, 0)

      const top10 = sorted.slice(0, 10).map((r, idx) => ({
        rank: idx + 1,
        code: r.code,
        name: r.name,
        primaryVal: r.ytd,
        secondaryVal: r.mtd,
        sharePct: totalYtd > 0 ? (r.ytd / totalYtd) * 100 : 0,
        primaryLabel: "สะสมทั้งปี (YTD)",
        secondaryLabel: "เดือนนี้ (MTD)",
      }))
      const maxVal = Math.max(1, ...top10.map((r) => Math.max(r.primaryVal, r.secondaryVal)))

      const sortedColors = Object.entries(colorMap).sort((a, b) => b[1] - a[1])
      const topColors = sortedColors.slice(0, 5)
      const otherColorsVal = sortedColors.slice(5).reduce((s, c) => s + c[1], 0)
      const totalCol = sortedColors.reduce((s, c) => s + c[1], 0)
      const donutSegments = [
        ...topColors.map(([lbl, val], idx) => ({
          label: `สี/หมวด: ${lbl}`,
          value: val,
          pct: totalCol > 0 ? (val / totalCol) * 100 : 0,
          color: palette[idx % palette.length],
        })),
        ...(otherColorsVal > 0
          ? [
            {
              label: "สี/หมวดอื่นๆ",
              value: otherColorsVal,
              pct: totalCol > 0 ? (otherColorsVal / totalCol) * 100 : 0,
              color: palette[5],
            },
          ]
          : []),
      ]

      const top1 = top10[0]
      const mtdRatio = totalYtd > 0 ? (totalMtd / totalYtd) * 100 : 0

      return {
        mode: "MTD_YTD" as const,
        chartTitle: `กราฟเปรียบเทียบยอดรับสะสมทั้งปี (YTD) vs ยอดเดือนนี้ (${criteriaMonthYear})`,
        donutTitle: "สัดส่วนแยกตามสีรถ / หมวดหมู่สินค้า",
        kpis: [
          {
            label: "ยอดสะสมทั้งปี (Total YTD)",
            value: fmtVal(totalYtd),
            sub: `รวม ${sorted.length} รุ่นสินค้า`,
            accent: "text-blue-700 bg-blue-50 border-blue-200",
          },
          {
            label: "ยอดรับเดือนนี้ (Total MTD)",
            value: fmtVal(totalMtd),
            sub: `งวดเดือน ${criteriaMonthYear}`,
            accent: "text-emerald-700 bg-emerald-50 border-emerald-200",
          },
          {
            label: "สัดส่วนเดือนนี้ต่อทั้งปี",
            value: `${mtdRatio.toFixed(1)}%`,
            sub: "MTD / YTD Ratio",
            accent: "text-indigo-700 bg-indigo-50 border-indigo-200",
          },
          {
            label: "สินค้ารับสูงสุดอันดับ 1",
            value: top1 ? `${top1.code} (${top1.sharePct.toFixed(1)}%)` : "-",
            sub: top1 ? top1.name : "-",
            accent: "text-amber-700 bg-amber-50 border-amber-200",
          },
        ],
        monthlyBars: [],
        rankBars: top10,
        donutSegments,
        maxVal,
        totalPrimary: totalYtd,
      }
    }

    // ── MODE 4: F3 / F4 / F14 (Daily / Model / Color Executive Summary) ──
    const modelMap: Record<
      string,
      { code: string; name: string; cost: number; qty: number }
    > = {}
    const colorOrTypeMap: Record<string, number> = {}

    for (const r of items) {
      const code = String(r.item_code || "ITEM").trim()
      const name = String(r.item_name || code).trim()
      const cost = Number(r.cost_amount || 0)
      const qty = Number(r.qty1 || 0)
      if (!modelMap[code]) {
        modelMap[code] = { code, name, cost: 0, qty: 0 }
      }
      modelMap[code].cost += cost
      modelMap[code].qty += qty

      const groupLabel =
        String(r.color_name || r.color_code || r.doc_type_label || "ปกติ").trim() ||
        "ปกติ"
      colorOrTypeMap[groupLabel] =
        (colorOrTypeMap[groupLabel] || 0) + (isQty ? qty : cost)
    }

    const sortedModels = Object.values(modelMap).sort((a, b) =>
      isQty ? b.qty - a.qty : b.cost - a.cost
    )
    const totalCost = sortedModels.reduce((s, m) => s + m.cost, 0)
    const totalQty = sortedModels.reduce((s, m) => s + m.qty, 0)
    const totalPrimary = isQty ? totalQty : totalCost

    const top10 = sortedModels.slice(0, 10).map((m, idx) => {
      const pVal = isQty ? m.qty : m.cost
      return {
        rank: idx + 1,
        code: m.code,
        name: m.name,
        primaryVal: pVal,
        secondaryVal: 0,
        sharePct: totalPrimary > 0 ? (pVal / totalPrimary) * 100 : 0,
        primaryLabel: isQty ? "จำนวนรับ (หน่วย)" : "มูลค่าต้นทุน (บาท)",
        secondaryLabel: "",
      }
    })
    const maxVal = Math.max(1, ...top10.map((r) => r.primaryVal))

    const sortedGroups = Object.entries(colorOrTypeMap).sort((a, b) => b[1] - a[1])
    const topGroups = sortedGroups.slice(0, 5)
    const otherGroupVal = sortedGroups.slice(5).reduce((s, g) => s + g[1], 0)
    const donutSegments = [
      ...topGroups.map(([lbl, val], idx) => ({
        label: `สี/ประเภท: ${lbl}`,
        value: val,
        pct: totalPrimary > 0 ? (val / totalPrimary) * 100 : 0,
        color: palette[idx % palette.length],
      })),
      ...(otherGroupVal > 0
        ? [
          {
            label: "อื่นๆ (Others)",
            value: otherGroupVal,
            pct: totalPrimary > 0 ? (otherGroupVal / totalPrimary) * 100 : 0,
            color: palette[5],
          },
        ]
        : []),
    ]

    const top1 = top10[0]
    const avgCostPerUnit = totalQty > 0 ? totalCost / totalQty : 0

    return {
      mode: "MODEL_SUMMARY" as const,
      chartTitle: "กราฟสรุปยอดรับสินค้าสูงสุด 10 อันดับรุ่นสินค้า (Top 10 Models)",
      donutTitle: "สัดส่วนการรับแยกตามสีรถ / ประเภทใบรับ",
      kpis: [
        {
          label: "มูลค่าต้นทุนรวมทั้งสิ้น",
          value: `${formatCurrency(totalCost)} บาท`,
          sub: `จากใบรับทั้งหมด ${items.length} รายการ`,
          accent: "text-blue-700 bg-blue-50 border-blue-200",
        },
        {
          label: "จำนวนรับรวมทั้งสิ้น (#1)",
          value: `${totalQty.toLocaleString("en-US")} หน่วย`,
          sub: `ครอบคลุม ${sortedModels.length} รุ่นสินค้า`,
          accent: "text-emerald-700 bg-emerald-50 border-emerald-200",
        },
        {
          label: "ต้นทุนเฉลี่ยต่อหน่วย",
          value: `${formatCurrency(avgCostPerUnit)} บาท`,
          sub: "Average Unit Cost",
          accent: "text-indigo-700 bg-indigo-50 border-indigo-200",
        },
        {
          label: "รุ่นที่รับสูงสุดอันดับ 1",
          value: top1 ? `${top1.code} (${top1.sharePct.toFixed(1)}%)` : "-",
          sub: top1 ? top1.name : "-",
          accent: "text-amber-700 bg-amber-50 border-amber-200",
        },
      ],
      monthlyBars: [],
      rankBars: top10,
      donutSegments,
      maxVal,
      totalPrimary,
    }
  }, [activeTab, items, chartMetric, criteriaMonthYear])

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
    } else if (["231", "232"].includes(code)) {
      text = "เพิ่มหนี้"
      badgeClass = "bg-indigo-50 text-indigo-700 border-indigo-300 dark:bg-indigo-950/40 dark:text-indigo-400"
    } else if (["251", "252", "253", "254"].includes(code)) {
      text = "ลดหนี้/ส่งคืน"
      badgeClass = "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400"
    }
    return (
      <span className={cn("font-semibold px-1.5 py-0.5 rounded text-[10px] border whitespace-nowrap", badgeClass)}>
        {text}
      </span>
    )
  }

  return (
    <div className="h-full flex flex-col overflow-hidden text-slate-800 dark:text-slate-100 min-h-0">
      <div className="space-y-1.5 w-full flex-1 flex flex-col min-h-0 overflow-hidden">

        {/* ── 1. Top Header & Compact Pill Ribbon (ARQ110 Standard) ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs px-3 py-2 space-y-2 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <BookOpen className="w-4 h-4" />
              </div>
              <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
                สอบถามข้อมูลระบบวิเคราะห์การรับสินค้า
              </h1>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleExecuteSearch}
                className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
                <span>รีเฟรชข้อมูล</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="h-7 px-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>ส่งออก Excel</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (previousTab) {
                    handleBackToPreviousTab()
                  } else {
                    router.push("/purchase-analysis")
                  }
                }}
                className={cn(
                  "h-7 px-2.5 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer",
                  previousTab
                    ? "bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300"
                    : "border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200"
                )}
                title={previousTab ? `กลับหน้า ${previousTab}` : "ออกสู่เมนูหลัก (F12)"}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{previousTab ? `ย้อนกลับ ${previousTab} (F12)` : "ออก (F12)"}</span>
              </button>
            </div>
          </div>

          {/* ── 2. Top Ribbon: Interactive Function Keys (ARQ110 Pill Style) ── */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
              {primaryFKeyTabs.map((t) => {
                const isActive = activeTab === t.key
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => handleSelectRibbonTab(t.key)}
                    title={`${t.key} — ${t.label} (${t.desc})`}
                    className={cn(
                      "h-7 px-2 rounded-md border text-left flex items-center gap-1.5 transition-all cursor-pointer select-none",
                      isActive
                        ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-200 ring-1 ring-emerald-400/50 shadow-xs"
                        : "bg-slate-50/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    )}
                  >
                    <span
                      className={cn(
                        "px-1 py-0.5 rounded text-[10px] font-bold shrink-0 leading-none",
                        isActive
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                      )}
                    >
                      {t.key}
                    </span>
                    <span className="text-[11px] font-semibold truncate">{t.label}</span>
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
              {secondaryFKeyTabs.map((t) => {
                const isActive = activeTab === t.key
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => handleSelectRibbonTab(t.key)}
                    title={`${t.key} — ${t.label} (${t.desc})`}
                    className={cn(
                      "h-7 px-2 rounded-md border text-left flex items-center gap-1.5 transition-all cursor-pointer select-none",
                      isActive
                        ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-200 ring-1 ring-emerald-400/50 shadow-xs"
                        : "bg-slate-50/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    )}
                  >
                    <span
                      className={cn(
                        "px-1 py-0.5 rounded text-[10px] font-bold shrink-0 leading-none",
                        isActive
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                      )}
                    >
                      {t.key}
                    </span>
                    <span className="text-[11px] font-semibold truncate">{t.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* ── 3. Filter Criteria Panel (ARQ110 Compact Inline Standard) ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs px-3 py-1.5 text-xs space-y-1.5 shrink-0">
          {/* Row 1 (Inline): บริษัท · สาขา · แผนก · ประเภท */}
          <div className="grid grid-cols-12 gap-2 items-center">
            <div className="col-span-3 flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">บริษัท</span>
              <select
                value={filterCompany}
                onChange={(e) => {
                  setFilterCompany(e.target.value)
                  if (!activeTab) setActiveTab("F3")
                }}
                className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500 h-7 truncate"
              >
                <option value="ALL">ทุกบริษัท</option>
                {companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-3 flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สาขา</span>
              <select
                value={filterBranch}
                onChange={(e) => {
                  setFilterBranch(e.target.value)
                  if (!activeTab) setActiveTab("F3")
                }}
                className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500 h-7 truncate"
              >
                <option value="ALL">ทุกสาขา</option>
                {filteredBranches.map((b) => (
                  <option key={`${b.company_code || ""}-${b.code}`} value={b.code}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-3 flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">แผนก</span>
              <select
                value={filterDept}
                onChange={(e) => {
                  setFilterDept(e.target.value)
                  if (!activeTab) setActiveTab("F3")
                }}
                className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500 h-7 truncate"
              >
                <option value="ALL">ทุกแผนก</option>
                {departments.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-3 flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ประเภท</span>
              <select
                value={filterDocCode}
                onChange={(e) => {
                  setFilterDocCode(e.target.value)
                  if (!activeTab) setActiveTab("F3")
                }}
                className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500 h-7 truncate"
              >
                <option value="ALL">ทุกประเภทเอกสาร</option>
                {docTypes.map((dt) => (
                  <option key={dt.code} value={dt.code}>
                    {dt.code} — {dt.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 2 (Inline): ช่วงวันที่ · ทุกช่วงวันที่ · งวดเดือน/ปี · เลขที่เอกสาร */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                ช่วงวันที่
              </span>
              <div className="w-28 shrink-0">
                <AS400DatePicker
                  value={filterDateFrom}
                  onChange={handleDateFromChange}
                  className="w-full text-xs h-7"
                />
              </div>
              <span className="text-slate-400 shrink-0 text-[11px]">ถึง</span>
              <div className="w-28 shrink-0">
                <AS400DatePicker
                  value={filterDateTo}
                  onChange={handleDateToChange}
                  className="w-full text-xs h-7"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!filterDateFrom && !filterDateTo) {
                    const now = new Date()
                    const yy = String(now.getFullYear()).slice(-2)
                    const mm = String(now.getMonth() + 1).padStart(2, "0")
                    const dd = String(now.getDate()).padStart(2, "0")
                    handleDateFromChange(`01/${mm}/${yy}`)
                    handleDateToChange(`${dd}/${mm}/${yy}`)
                  } else {
                    handleDateFromChange("")
                    handleDateToChange("")
                  }
                }}
                className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium shrink-0 cursor-pointer transition-colors"
              >
                {!filterDateFrom && !filterDateTo ? "เดือนนี้" : "ทุกช่วงวันที่"}
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                งวด
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <select
                  value={(criteriaMonthYear.split("/")[0] || "01").padStart(2, "0")}
                  onChange={(e) => {
                    const curYY = (criteriaMonthYear.split("/")[1] || String(new Date().getFullYear()).slice(-2)).padStart(2, "0")
                    handleMonthYearSelectChange(e.target.value, curYY)
                  }}
                  className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                >
                  {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).map((mm) => (
                    <option key={mm} value={mm}>
                      {mm}
                    </option>
                  ))}
                </select>
                <span className="text-slate-400 font-bold text-xs">/</span>
                <select
                  value={(criteriaMonthYear.split("/")[1] || String(new Date().getFullYear()).slice(-2)).padStart(2, "0")}
                  onChange={(e) => {
                    const curMM = (criteriaMonthYear.split("/")[0] || String(new Date().getMonth() + 1).padStart(2, "0")).padStart(2, "0")
                    handleMonthYearSelectChange(curMM, e.target.value)
                  }}
                  className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                >
                  {Array.from({ length: 11 }, (_, i) => new Date().getFullYear() - i).map((fullYr) => {
                    const yy = String(fullYr).slice(-2)
                    return (
                      <option key={yy} value={yy}>
                        {fullYr}
                      </option>
                    )
                  })}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                เลขที่เอกสาร
              </span>
              <Input
                value={filterDocNo}
                onChange={(e) => setFilterDocNo(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleExecuteSearch()
                }}
                className="text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 h-7 flex-1 min-w-0"
              />
              <button
                type="button"
                onClick={handleClearCriteria}
                className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium shrink-0 cursor-pointer transition-colors"
                title="ล้างเงื่อนไขทั้งหมด"
              >
                ล้าง
              </button>
            </div>
          </div>

          {/* Row 3 (Inline): เจ้าหนี้ · สินค้า · เลขตัวถัง [🔍 ค้นหา][ล้าง] */}
          <div className="grid grid-cols-12 gap-2 items-center">
            {/* ส่วนที่ 1: เจ้าหนี้ */}
            <div className="col-span-4 flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                เจ้าหนี้
              </span>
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
                className="text-xs h-7 w-20 shrink-0 font-mono font-bold bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
              <Input
                value={criteriaVendorName}
                disabled
                className="text-xs h-7 flex-1 min-w-0 bg-slate-50 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-medium [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
              <button
                type="button"
                onClick={() => handleOpenVendorModal()}
                className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                title="ค้นหาเจ้าหนี้ (F1)"
              >
                <Search className="w-3 h-3" />
                ค้นหา
              </button>
              <button
                type="button"
                onClick={() => {
                  setCriteriaVendorCode("")
                  setCriteriaVendorName("")
                  lastSearchedVendorRef.current = ""
                  fetchInquiryData(activeTab, { vendorCode: "" })
                }}
                className="h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium shrink-0 cursor-pointer transition-colors"
              >
                ล้าง
              </button>
            </div>

            {/* ส่วนที่ 2: สินค้า */}
            <div className="col-span-4 flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                สินค้า
              </span>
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
                className="text-xs h-7 w-24 shrink-0 font-mono font-bold bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
              <Input
                value={criteriaProductName}
                disabled
                className="text-xs h-7 flex-1 min-w-0 bg-slate-50 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-medium [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
              <button
                type="button"
                onClick={() => handleOpenProductModal()}
                className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                title="ค้นหาสินค้า (F2)"
              >
                <Search className="w-3 h-3" />
                ค้นหา
              </button>
              <button
                type="button"
                onClick={() => {
                  setCriteriaProductCode("")
                  setCriteriaProductName("")
                  lastSearchedProductRef.current = ""
                  fetchInquiryData(activeTab, { productCode: "" })
                }}
                className="h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium shrink-0 cursor-pointer transition-colors"
              >
                ล้าง
              </button>
            </div>

            {/* ส่วนที่ 3: เลขตัวถัง */}
            <div className="col-span-4 flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                เลขตัวถัง
              </span>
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
                className="h-7 text-xs font-mono font-bold uppercase bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 flex-1 min-w-0"
              />
              <button
                type="button"
                onClick={() => handleOpenChassisModal()}
                className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                title="ค้นหาเลขตัวถัง (F4)"
              >
                <Search className="w-3 h-3" />
                ค้นหา
              </button>
              <button
                type="button"
                onClick={() => {
                  setCriteriaFrame("")
                  lastSearchedFrameRef.current = ""
                  fetchInquiryData(activeTab, { frameNo: "" })
                }}
                className="h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium shrink-0 cursor-pointer transition-colors"
              >
                ล้าง
              </button>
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
              {/* ── AS/400 Subfile Control Header Bar (Single-Line Layout per User Spec) ── */}
              <div className="px-3 py-1 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px] shrink-0 whitespace-nowrap overflow-hidden">
                <div className="flex items-center gap-x-2.5 min-w-0 overflow-hidden">
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-slate-500 font-medium">Company</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {filterCompany === "ALL" ? "ALL" : filterCompany}
                    </span>
                    {filterCompany !== "ALL" && (
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[135px]">
                        {companies.find((c) => c.code === filterCompany)?.name || "บ.ระยองอีซูซุเซลส์ จก."}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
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
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="text-slate-500 font-medium shrink-0">Vendor</span>
                      <span className="font-mono font-bold text-blue-700 dark:text-blue-400 shrink-0">
                        {criteriaVendorCode || summaryMeta.vendor_code || "ALL"}
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[140px]">
                        {criteriaVendorName || summaryMeta.vendor_name || "ทุกเจ้าหนี้การค้า"}
                      </span>
                    </div>
                  )}
                  {(activeTab === "F6" || activeTab === "F9" || criteriaProductCode) && (
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="text-slate-500 font-medium shrink-0">Item No</span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                        {criteriaProductCode || summaryMeta.product_code || "ALL"}
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[130px]">
                        {criteriaProductName || summaryMeta.product_name || "ทุกสินค้า"}
                      </span>
                    </div>
                  )}
                  {(activeTab === "F4" || activeTab === "F7" || activeTab === "F13" || activeTab === "F14" || criteriaFrame) && (
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-slate-500 font-medium">Frame No.</span>
                      <span className="font-mono font-bold text-indigo-700 dark:text-indigo-400">
                        {criteriaFrame || "ALL"}
                      </span>
                    </div>
                  )}
                  {activeTab !== "F3" && activeTab !== "F1" && activeTab !== "F2" && (
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-slate-500 font-medium">
                        {activeTab === "F8" || activeTab === "F9" ? "Year" : "Month"}
                      </span>
                      <span className="font-mono font-bold px-1.5 py-0 rounded bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300">
                        {criteriaMonthYear || "01/26"}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    disabled={items.length === 0 || loading}
                    onClick={() => setIsChartModalOpen(true)}
                    className="h-6 px-2 text-[11px] font-semibold bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white shadow-xs flex items-center gap-1 cursor-pointer shrink-0"
                    title="คลิกเพื่อเปิดกราฟวิเคราะห์สำหรับผู้บริหาร"
                  >
                    <BarChart3 className="w-3 h-3" />
                    <span>กราฟ</span>
                  </Button>
                  <span className="font-mono font-bold text-[11px] px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 shrink-0">
                    {currentTabConfig?.as400Title || activeTab} ({currentTabConfig?.label})
                  </span>
                  {previousTab && (
                    <button
                      type="button"
                      onClick={() => handleBackToPreviousTab()}
                      className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <ArrowLeft className="w-3 h-3" />
                      <span>ย้อนกลับ {previousTab}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* ── Scrollable Table Region (Modern Web Guidance: tabIndex=0 + role="region") ── */}
              <div
                tabIndex={0}
                role="region"
                aria-label={`ตารางข้อมูลสอบถามวิเคราะห์การรับสินค้า ${activeTab}`}
                className={cn(
                  "overflow-y-auto flex-1 min-h-0 focus:outline-none",
                  activeTab === "F3" || activeTab === "F4" ? "overflow-x-hidden" : "overflow-x-auto"
                )}
              >
                {/* ═════════════════ F3 & F4: Received By Date / By Engine & Date (SFL03 / SFL04) ═════════════════ */}
                {(activeTab === "F3" || activeTab === "F4") && (
                  <Table containerClassName="overflow-visible" className="w-full table-fixed">
                    <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-sm">
                      <TableRow className="h-9 text-[10.5px] leading-tight text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700">
                        <TableHead className="py-1 px-1 w-[26px] text-center">#</TableHead>
                        {activeTab === "F4" ? (
                          <>
                            <TableHead className="py-1 px-1.5 w-[124px]">เลขคัสซี / ตัวถัง</TableHead>
                            <TableHead className="py-1 px-1 w-[62px] text-center">วันที่รับ</TableHead>
                            <TableHead className="py-1 px-1 w-[72px] text-center">ประเภทการรับ</TableHead>
                            <TableHead className="py-1 px-1 w-[54px] text-center">เลขที่ใบรับ</TableHead>
                            <TableHead className="py-1 px-1 w-[52px] text-center">รหัสเจ้าหนี้</TableHead>
                            <TableHead className="py-1 px-1.5 w-auto">รหัสสินค้า - ชื่อสินค้า</TableHead>
                          </>
                        ) : (
                          <>
                            <TableHead className="py-1 px-1 w-[52px] text-center">รหัสเจ้าหนี้</TableHead>
                            <TableHead className="py-1 px-1.5 w-auto">รหัสสินค้า - ชื่อสินค้า</TableHead>
                            <TableHead className="py-1 px-1 w-[62px] text-center">วันที่รับ</TableHead>
                            <TableHead className="py-1 px-1 w-[72px] text-center">ประเภทการรับ</TableHead>
                            <TableHead className="py-1 px-1 w-[54px] text-center">เลขที่ใบรับ</TableHead>
                            <TableHead className="py-1 px-1.5 w-[124px]">เลขคัสซี / ตัวถัง</TableHead>
                          </>
                        )}
                        <TableHead className="py-1 px-1 w-[34px] text-center">สี</TableHead>
                        <TableHead className="py-0.5 px-1 w-[48px] text-right bg-blue-50/50 dark:bg-blue-950/20">จำนวนรับ<br />#1</TableHead>
                        <TableHead className="py-0.5 px-1 w-[44px] text-right bg-blue-50/50 dark:bg-blue-950/20">จำนวนรับ<br />#2</TableHead>
                        <TableHead className="py-1 px-1 w-[100px] text-right bg-blue-50/50 dark:bg-blue-950/20">มูลค่าต้นทุน</TableHead>
                        <TableHead className="py-0.5 px-1 w-[48px] text-right bg-rose-50/60 dark:bg-rose-950/25 text-rose-800 dark:text-rose-300">จำนวนคืน<br />#1</TableHead>
                        <TableHead className="py-0.5 px-1 w-[44px] text-right bg-rose-50/60 dark:bg-rose-950/25 text-rose-800 dark:text-rose-300">จำนวนคืน<br />#2</TableHead>
                        <TableHead className="py-1 px-1 w-[98px] text-right bg-rose-50/60 dark:bg-rose-950/25 text-rose-800 dark:text-rose-300">มูลค่าการคืน</TableHead>
                        <TableHead className="py-1 px-1 w-[102px] text-right bg-emerald-50/60 dark:bg-emerald-950/25 text-emerald-900 dark:text-emerald-300">สุทธิ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                      {loading ? (
                        <TableRow>
                          <TableCell colSpan={15} className="h-36 text-center text-slate-400">
                            <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                            กำลังดึงข้อมูลใบรับสินค้า...
                          </TableCell>
                        </TableRow>
                      ) : paginatedItems.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={15} className="h-32 text-center text-slate-400">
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
                          const isRet = Boolean(it.is_return ?? ["251", "252", "253", "254"].includes(String(it.doc_code || "").trim()))
                          const recQ1 = Number(it.rec_qty1 ?? (!isRet ? Math.abs(Number(it.qty1 || 0)) : 0))
                          const recQ2 = Number(it.rec_qty2 ?? (!isRet ? Math.abs(Number(it.qty2 || 0)) : 0))
                          const recCost = Number(it.rec_cost ?? (!isRet ? Math.abs(Number(it.cost_amount || 0)) : 0))
                          const retQ1 = Number(it.ret_qty1 ?? (isRet ? Math.abs(Number(it.qty1 || 0)) : 0))
                          const retQ2 = Number(it.ret_qty2 ?? (isRet ? Math.abs(Number(it.qty2 || 0)) : 0))
                          const retCost = Number(it.ret_cost ?? (isRet ? Math.abs(Number(it.cost_amount || 0)) : 0))
                          const netCost = Number(it.net_cost ?? (recCost - retCost))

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
                              <TableCell className="px-1 text-center text-slate-500 font-sans text-[11px]">{globalIdx}</TableCell>
                              {activeTab === "F4" ? (
                                <>
                                  <TableCell className="px-1.5 text-slate-800 dark:text-slate-200 font-medium text-[10.5px] truncate" title={it.frame_no || "-"}>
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
                                  <TableCell className="px-1 text-center font-bold text-slate-900 dark:text-slate-100 text-[11px]">
                                    {it.doc_date_formatted || "-"}
                                  </TableCell>
                                  <TableCell className="px-1 text-center font-sans">
                                    {renderDocTypeBadge(it.doc_code, it.doc_type_label)}
                                  </TableCell>
                                  <TableCell className="px-1 text-center font-bold text-blue-700 dark:text-blue-400 text-[11px]">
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
                                  <TableCell className="px-1 text-center text-[11px]">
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
                                  <TableCell className="px-1.5 text-slate-800 dark:text-slate-200 font-medium font-sans text-[11px] truncate" title={`${it.item_code} - ${it.item_name || ""}`}>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleDrillDownProduct(it.item_code, it.item_name, "F3")
                                      }}
                                      className="hover:underline text-left cursor-pointer truncate max-w-full block"
                                      title={`คลิกดูยอดรับตามรหัสสินค้านี้ (F3): ${it.item_code} - ${it.item_name || ""}`}
                                    >
                                      <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{it.item_code}</span>
                                      {it.item_name && it.item_name !== it.item_code ? ` — ${it.item_name}` : ""}
                                    </button>
                                  </TableCell>
                                </>
                              ) : (
                                <>
                                  <TableCell className="px-1 text-center font-bold font-mono text-[11px]">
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
                                  <TableCell className="px-1.5 text-slate-800 dark:text-slate-200 font-medium font-sans text-[11px] truncate" title={`${it.item_code} - ${it.item_name || ""}`}>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleDrillDownProduct(it.item_code, it.item_name, "F3")
                                      }}
                                      className="hover:underline text-left cursor-pointer truncate max-w-full block"
                                      title={`คลิกดูยอดรับตามรหัสสินค้านี้ (F3): ${it.item_code} - ${it.item_name || ""}`}
                                    >
                                      <span className="font-mono font-bold text-slate-900 dark:text-slate-100 mr-0.5">{it.item_code}</span>
                                      {it.item_name && it.item_name !== it.item_code ? (
                                        <span className="text-slate-600 dark:text-slate-300">— {it.item_name}</span>
                                      ) : (
                                        ""
                                      )}
                                    </button>
                                  </TableCell>
                                  <TableCell className="px-1 text-center font-medium text-slate-800 dark:text-slate-200 text-[11px]">
                                    {it.doc_date_formatted || "-"}
                                  </TableCell>
                                  <TableCell className="px-1 text-center font-sans">
                                    {renderDocTypeBadge(it.doc_code, it.doc_type_label)}
                                  </TableCell>
                                  <TableCell className="px-1 text-center font-bold text-blue-700 dark:text-blue-400 font-mono text-[11px]">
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
                                  <TableCell className="px-1.5 text-slate-800 dark:text-slate-200 font-medium font-mono text-[10.5px] truncate" title={it.frame_no || "-"}>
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
                              <TableCell className="px-1 text-center text-slate-600 text-[11px]">{it.color_code || "-"}</TableCell>
                              <TableCell className="px-1 text-right font-bold text-slate-800 dark:text-slate-100 text-[11px]">
                                {recQ1 ? recQ1.toLocaleString() : ""}
                              </TableCell>
                              <TableCell className="px-1 text-right text-slate-600 dark:text-slate-300 text-[11px]">
                                {recQ2 ? recQ2.toLocaleString() : ""}
                              </TableCell>
                              <TableCell className="px-1 text-right font-bold text-slate-900 dark:text-slate-50 text-[11px]">
                                {recCost ? formatCurrency(recCost) : ""}
                              </TableCell>
                              <TableCell className="px-1 text-right font-bold text-rose-600 dark:text-rose-400 text-[11px]">
                                {retQ1 ? retQ1.toLocaleString() : ""}
                              </TableCell>
                              <TableCell className="px-1 text-right text-rose-600 dark:text-rose-400 text-[11px]">
                                {retQ2 ? retQ2.toLocaleString() : ""}
                              </TableCell>
                              <TableCell className="px-1 text-right font-bold text-rose-600 dark:text-rose-400 text-[11px]">
                                {retCost ? formatCurrency(retCost) : ""}
                              </TableCell>
                              <TableCell className={cn("px-1 text-right font-bold text-[11px]", netCost < 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-800 dark:text-emerald-300")}>
                                {formatCurrency(netCost)}
                              </TableCell>
                            </TableRow>
                          )
                        })
                      )}
                    </TableBody>
                    {items.length > 0 && (
                      <TableFooter className="sticky bottom-0 z-20 shadow-md">
                        <TableRow className="divide-x divide-slate-200 dark:divide-slate-700 bg-slate-100 dark:bg-slate-800 font-mono font-bold text-[11px]">
                          <TableCell colSpan={8} className="sticky bottom-0 z-20 px-2 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right font-sans text-slate-700 dark:text-slate-300">
                            รวม (Total):
                          </TableCell>
                          <TableCell className="sticky bottom-0 z-20 px-1 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-blue-700 dark:text-blue-400">
                            {Number(summaryMeta.total_rec_qty1 || 0).toLocaleString()}
                          </TableCell>
                          <TableCell className="sticky bottom-0 z-20 px-1 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-slate-600 dark:text-slate-300">
                            {Number(summaryMeta.total_rec_qty2 || 0) > 0 ? Number(summaryMeta.total_rec_qty2).toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="sticky bottom-0 z-20 px-1 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-slate-900 dark:text-slate-100">
                            {formatCurrency(summaryMeta.total_rec_cost || 0)}
                          </TableCell>
                          <TableCell className="sticky bottom-0 z-20 px-1 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-rose-600 dark:text-rose-400">
                            {Number(summaryMeta.total_ret_qty1 || 0) > 0 ? Number(summaryMeta.total_ret_qty1).toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="sticky bottom-0 z-20 px-1 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-rose-600 dark:text-rose-400">
                            {Number(summaryMeta.total_ret_qty2 || 0) > 0 ? Number(summaryMeta.total_ret_qty2).toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="sticky bottom-0 z-20 px-1 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-rose-600 dark:text-rose-400">
                            {formatCurrency(summaryMeta.total_ret_cost || 0)}
                          </TableCell>
                          <TableCell className="sticky bottom-0 z-20 px-1 bg-emerald-50/90 dark:bg-emerald-950/70 border-t-2 border-slate-300 dark:border-slate-700 text-right text-emerald-800 dark:text-emerald-300">
                            {formatCurrency(summaryMeta.total_net_cost ?? summaryMeta.total_cost_amount ?? 0)}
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
                        {activeTab === "F6" && <TableHead className="py-1 px-2.5 w-48">เจ้าหนี้การค้า</TableHead>}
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
                          const rowPKey = `P:${(it.vendor_code || "").trim().toUpperCase()}|${(it.item_code || "").trim().toUpperCase()}|${(it.frame_no || "").trim().toUpperCase()}`
                          const rowFKey = `F:${(it.frame_no || "").trim().toUpperCase()}`
                          const isHighlighted =
                            highlightedRowKey !== null &&
                            (highlightedRowKey === rowPKey || (it.frame_no && highlightedRowKey === rowFKey))
                          return (
                            <TableRow
                              key={`${it.vendor_code || ""}-${it.frame_no || ""}-${it.item_code}-${it.color_code}-${idx}`}
                              onDoubleClick={() => {
                                if (activeTab === "F7" && (it.frame_no || criteriaFrame)) {
                                  handleDrillDownChassis(it.frame_no || criteriaFrame, "F4")
                                } else if (it.item_code) {
                                  handleDrillDownProduct(it.item_code, it.item_name, undefined, it.vendor_code, it.vendor_name, it.frame_no)
                                } else if (it.frame_no) {
                                  handleDrillDownChassis(it.frame_no, "F4")
                                }
                              }}
                              title={(activeTab === "F5" || activeTab === "F6") ? "ดับเบิลคลิกเพื่อดูรายละเอียดใบรับสินค้านี้ (F3)" : "ดับเบิลคลิกเพื่อดูรายละเอียดใบรับตามคัสซี/วันที่ (F4)"}
                              className={cn(
                                "h-8 divide-x divide-slate-200 dark:divide-slate-800 font-mono transition-colors hover:bg-rose-100/60 cursor-pointer",
                                isHighlighted
                                  ? "!bg-amber-100 dark:!bg-amber-900/40 ring-2 ring-inset ring-amber-400/80"
                                  : isOdd
                                    ? "bg-rose-50/50 dark:bg-rose-950/20"
                                    : "bg-white dark:bg-slate-900"
                              )}
                            >
                              <TableCell className="text-center text-slate-500 font-sans">{globalIdx}</TableCell>
                              {activeTab === "F5" && (
                                <TableCell className="font-sans truncate max-w-[200px]" title={`${it.vendor_code} ${it.vendor_name}`}>
                                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200 mr-1.5">{it.vendor_code}</span>
                                  <span className="text-slate-700 dark:text-slate-300">{it.vendor_name}</span>
                                </TableCell>
                              )}
                              {activeTab === "F7" && (
                                <TableCell className="font-bold text-indigo-700">
                                  <button
                                    type="button"
                                    onClick={() => handleDrillDownChassis(it.frame_no, "F4")}
                                    className="underline hover:text-indigo-900 cursor-pointer"
                                    title={`คลิกดูยอดรับตามคัสซี/วันที่ (F4): ${it.frame_no}`}
                                  >
                                    {it.frame_no}
                                  </button>
                                </TableCell>
                              )}
                              <TableCell className="font-bold text-blue-700">
                                <button
                                  type="button"
                                  onClick={() => handleDrillDownProduct(it.item_code, it.item_name, undefined, it.vendor_code, it.vendor_name, it.frame_no)}
                                  className="underline hover:text-blue-900 cursor-pointer"
                                  title={activeTab === "F7" ? "คลิกดูรายละเอียดใบรับตามคัสซี/วันที่ (F4)" : "คลิกดูรายละเอียดใบรับสินค้านี้ (F3)"}
                                >
                                  {it.item_code}
                                </button>
                              </TableCell>
                              <TableCell className="font-sans font-medium text-slate-800 truncate max-w-[220px]">
                                <button
                                  type="button"
                                  onClick={() => handleDrillDownProduct(it.item_code, it.item_name, undefined, it.vendor_code, it.vendor_name, it.frame_no)}
                                  className="hover:underline text-left cursor-pointer truncate max-w-full block"
                                  title={activeTab === "F7" ? "คลิกดูรายละเอียดใบรับตามคัสซี/วันที่ (F4)" : "คลิกดูรายละเอียดใบรับสินค้านี้ (F3)"}
                                >
                                  {it.item_name}
                                </button>
                              </TableCell>
                              {activeTab === "F6" && (
                                <TableCell className="font-sans truncate max-w-[200px]" title={`${it.vendor_code || ""} ${it.vendor_name || ""}`}>
                                  {it.vendor_code ? (
                                    <>
                                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200 mr-1.5">{it.vendor_code}</span>
                                      <span className="text-slate-700 dark:text-slate-300">{it.vendor_name}</span>
                                    </>
                                  ) : (
                                    <span className="text-slate-400">-</span>
                                  )}
                                </TableCell>
                              )}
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
                            colSpan={6}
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
                  <Table containerClassName="overflow-visible" className="w-full">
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
                        const targetRankTab = activeTab === "F8" ? "F10" : "F11"
                        const targetRankDesc =
                          activeTab === "F8"
                            ? `คลิกเพื่อดูการจัดอันดับเจ้าหนี้งวดเดือน ${mRow.month_name} (F10)`
                            : `คลิกเพื่อดูการจัดอันดับสินค้างวดเดือน ${mRow.month_name} (F11)`
                        return (
                          <TableRow
                            key={mRow.month_no || idx}
                            onClick={() => handleDrillDownMonth(mRow.month_no, targetRankTab)}
                            className={cn(
                              "h-8 divide-x divide-slate-200 font-mono transition-colors cursor-pointer hover:bg-blue-50/80 dark:hover:bg-slate-800/80",
                              hasValue ? "bg-rose-50/60 font-semibold" : "bg-white text-slate-500"
                            )}
                            title={targetRankDesc}
                          >
                            <TableCell className="text-center">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleDrillDownMonth(mRow.month_no, targetRankTab)
                                }}
                                className="font-bold text-blue-600 dark:text-blue-400 hover:text-blue-800 underline cursor-pointer"
                                title={targetRankDesc}
                              >
                                {String(mRow.month_no).padStart(2, "0")}
                              </button>
                            </TableCell>
                            <TableCell className="font-sans font-semibold text-slate-800">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleDrillDownMonth(mRow.month_no, targetRankTab)
                                }}
                                className="font-bold text-slate-800 hover:text-blue-700 hover:underline cursor-pointer text-left"
                                title={targetRankDesc}
                              >
                                {mRow.month_name}
                              </button>
                            </TableCell>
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
                    <TableFooter className="sticky bottom-0 z-20 bg-slate-100 border-t-2 border-slate-300 font-mono font-bold text-xs shadow-md">
                      <TableRow className="divide-x divide-slate-200">
                        <TableCell colSpan={2} className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 shadow-xs text-right pr-4 font-sans text-slate-800 dark:text-slate-200">
                          รวม (Total):
                        </TableCell>
                        <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 shadow-xs text-right text-blue-700 dark:text-blue-400">
                          {Number(summaryMeta.tot_cur_qty1 || 0).toLocaleString()}
                        </TableCell>
                        <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 shadow-xs text-right">
                          {Number(summaryMeta.tot_cur_qty2 || 0).toLocaleString()}
                        </TableCell>
                        <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 shadow-xs text-right text-rose-700 dark:text-rose-400">
                          {formatCurrency(summaryMeta.tot_cur_cost || 0)}
                        </TableCell>
                        <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 shadow-xs text-right">
                          {Number(summaryMeta.tot_last_qty1 || 0).toLocaleString()}
                        </TableCell>
                        <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 shadow-xs text-right">
                          {Number(summaryMeta.tot_last_qty2 || 0).toLocaleString()}
                        </TableCell>
                        <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 shadow-xs text-right">
                          {formatCurrency(summaryMeta.tot_last_cost || 0)}
                        </TableCell>
                      </TableRow>
                    </TableFooter>
                  </Table>
                )}

                {/* ═════════════════ F10, F11, F13: Top Ranking By Vendor / Product / Engine (SFL10 / SFL11 / SFL13) ═════════════════ */}
                {(activeTab === "F10" || activeTab === "F11" || activeTab === "F13") && (
                  <Table containerClassName="overflow-visible" className="w-full">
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
                          const rankKey =
                            activeTab === "F10"
                              ? `V:${(it.vendor_code || "").trim().toUpperCase()}`
                              : activeTab === "F11"
                                ? `P:|${(it.item_code || "").trim().toUpperCase()}|`
                                : `F:${(it.frame_no || "").trim().toUpperCase()}`
                          const isHighlighted = highlightedRowKey !== null && highlightedRowKey === rankKey
                          return (
                            <TableRow
                              key={idx}
                              onDoubleClick={() => {
                                if (activeTab === "F11" && it.item_code) {
                                  handleDrillDownProduct(it.item_code, it.item_name, "F6")
                                } else if (activeTab === "F10" && it.vendor_code) {
                                  handleDrillDownVendor(it.vendor_code, it.vendor_name, "F5")
                                } else if (activeTab === "F13" && it.frame_no) {
                                  handleDrillDownChassis(it.frame_no, "F4")
                                }
                              }}
                              className={cn(
                                "h-8 divide-x divide-slate-200 font-mono transition-colors hover:bg-rose-100/60 cursor-pointer",
                                isHighlighted
                                  ? "!bg-amber-100 dark:!bg-amber-900/40 ring-2 ring-inset ring-amber-400/80"
                                  : idx % 2 === 1
                                    ? "bg-rose-50/50"
                                    : "bg-white"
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
                                    title="คลิกดูยอดรับตามรหัสสินค้านี้ (F6)"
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
                                {activeTab === "F10" ? (
                                  it.vendor_name
                                ) : activeTab === "F11" ? (
                                  <button
                                    type="button"
                                    onClick={() => handleDrillDownProduct(it.item_code, it.item_name, "F6")}
                                    className="hover:underline text-left cursor-pointer truncate max-w-full block"
                                    title="คลิกดูยอดรับตามรหัสสินค้านี้ (F6)"
                                  >
                                    {it.item_name}
                                  </button>
                                ) : (
                                  `${it.item_code} — ${it.item_name} (${it.vendor_name})`
                                )}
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
                      <TableFooter className="sticky bottom-0 z-20 bg-slate-100 border-t-2 border-slate-300 font-mono font-bold text-xs shadow-md">
                        <TableRow className="divide-x divide-slate-200">
                          <TableCell colSpan={activeTab === "F11" ? 5 : 4} className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 shadow-xs text-right pr-4 font-sans text-slate-700 dark:text-slate-200">
                            รวม (Total):
                          </TableCell>
                          <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 shadow-xs text-right text-slate-900 dark:text-slate-100">
                            {formatCurrency(summaryMeta.tot_cur_month || 0)}
                          </TableCell>
                          <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 shadow-xs text-right text-rose-700 dark:text-rose-400">
                            {formatCurrency(summaryMeta.tot_cur_ytd || 0)}
                          </TableCell>
                          {activeTab !== "F11" && (
                            <>
                              <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 shadow-xs" />
                              <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 shadow-xs text-right text-slate-600 dark:text-slate-300">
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
                  <Table containerClassName="overflow-visible" className="w-full">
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
                              onDoubleClick={() => {
                                if (it.frame_no) {
                                  handleDrillDownChassis(it.frame_no, "F7")
                                }
                              }}
                              title="ดับเบิลคลิกเพื่อดูยอดรับตามเลขคัสซีนี้ (F7)"
                              className={cn(
                                "h-8 divide-x divide-slate-200 font-mono transition-colors hover:bg-rose-100/60 cursor-pointer",
                                idx % 2 === 1 ? "bg-rose-50/50" : "bg-white"
                              )}
                            >
                              <TableCell className="text-center text-slate-500 font-sans">{globalIdx}</TableCell>
                              <TableCell className="font-bold text-indigo-700">
                                <button
                                  type="button"
                                  onClick={() => handleDrillDownChassis(it.frame_no, "F7")}
                                  className="underline hover:text-indigo-900 cursor-pointer"
                                  title={`คลิกดูยอดรับตามเลขคัสซีนี้ (F7): ${it.frame_no}`}
                                >
                                  {it.frame_no}
                                </button>
                              </TableCell>
                              <TableCell className="text-center font-semibold">{it.month_year}</TableCell>
                              <TableCell className="font-bold text-blue-700">
                                <button
                                  type="button"
                                  onClick={() => handleDrillDownProduct(it.item_code, it.item_name, "F3")}
                                  className="underline hover:text-blue-900 cursor-pointer"
                                  title="คลิกดูรายละเอียดใบรับสินค้านี้ (F3)"
                                >
                                  {it.item_code}
                                </button>
                              </TableCell>
                              <TableCell className="font-sans text-slate-800">
                                <button
                                  type="button"
                                  onClick={() => handleDrillDownProduct(it.item_code, it.item_name, "F3")}
                                  className="hover:underline text-left cursor-pointer"
                                  title="คลิกดูรายละเอียดใบรับสินค้านี้ (F3)"
                                >
                                  {it.item_name}
                                </button>
                              </TableCell>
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
                      <TableFooter className="sticky bottom-0 z-20 bg-slate-100 border-t-2 border-slate-300 font-mono font-bold text-xs shadow-md">
                        <TableRow className="divide-x divide-slate-200">
                          <TableCell colSpan={8} className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 shadow-xs text-right pr-4 font-sans text-slate-700 dark:text-slate-200">
                            รวม (Total/Engine):
                          </TableCell>
                          <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 shadow-xs text-right text-blue-700 dark:text-blue-400">
                            {Number(summaryMeta.total_qty1 || 0).toLocaleString()}
                          </TableCell>
                          <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 shadow-xs text-right">
                            {Number(summaryMeta.total_qty2 || 0) > 0 ? Number(summaryMeta.total_qty2).toLocaleString() : ""}
                          </TableCell>
                          <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 shadow-xs text-right text-rose-700 dark:text-rose-400">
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
                                handleDrillDownProduct(it.item_code, it.item_name, "F3")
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
                <div className="flex items-center gap-3">
                  <span className="text-slate-500">
                    แสดง {items.length > 0 ? (page - 1) * effectivePageSize + 1 : 0} ถึง{" "}
                    {Math.min(page * effectivePageSize, items.length)} จากทั้งหมด {items.length} รายการ (แสดงหน้าละ{" "}
                    {effectivePageSize} แถว)
                  </span>
                  {previousTab && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleBackToPreviousTab()}
                      className="h-7 text-xs border-blue-300 bg-blue-50/70 hover:bg-blue-100/80 text-blue-700 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>กลับหน้า {previousTab}</span>
                    </Button>
                  )}
                </div>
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
              <span>ค้นหาผู้จำหน่าย / เจ้าหนี้</span>
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3 text-xs my-2">
            <div className="relative w-full">
              <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                autoFocus
                value={vendorLookupQuery}
                onChange={(e) => setVendorLookupQuery(e.target.value)}
                className="pl-8 text-xs h-8 bg-white"
              />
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
              <span>ค้นหารหัสและชื่อสินค้า</span>
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3 text-xs my-2">
            <div className="relative w-full">
              <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                autoFocus
                value={productLookupQuery}
                onChange={(e) => setProductLookupQuery(e.target.value)}
                className="pl-8 text-xs h-8 bg-white"
              />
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
              <span>ค้นหาเลขคัสซี / ตัวถัง</span>
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3 text-xs my-2">
            <div className="relative w-full">
              <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                autoFocus
                value={chassisLookupQuery}
                onChange={(e) => setChassisLookupQuery(e.target.value)}
                className="pl-8 text-xs h-8 bg-white"
              />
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

      {/* ── Modal: กราฟวิเคราะห์สำหรับผู้บริหาร (Executive Analytics Chart Pop-up — Zero Scrollbar Layout) ── */}
      <Dialog open={isChartModalOpen} onOpenChange={setIsChartModalOpen}>
        <DialogContent className="max-w-5xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 p-4 gap-3 [&>button]:hidden">
          <DialogHeader className="border-b border-slate-200 dark:border-slate-800 pb-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <div>
                  <DialogTitle className="text-sm font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                    <span>{executiveChartData.chartTitle}</span>
                    <Badge
                      variant="outline"
                      className="font-mono text-[11px] bg-indigo-50 text-indigo-700 border-indigo-200"
                    >
                      {activeTab} — {currentTabConfig?.label}
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIsChartModalOpen(false)}
                      className="h-6 px-2.5 text-xs font-semibold border-rose-300 text-rose-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                    >
                      ปิด
                    </Button>
                  </DialogTitle>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    บริษัท {filterCompany} · สาขา {filterBranch} · งวดเดือน/ปี {criteriaMonthYear}
                    {criteriaVendorCode ? ` · เจ้าหนี้ ${criteriaVendorCode} ${criteriaVendorName}` : ""}
                    {criteriaProductCode ? ` · สินค้า ${criteriaProductCode} ${criteriaProductName}` : ""}
                  </p>
                </div>
              </div>

              {/* Metric Switcher: มูลค่าต้นทุน vs จำนวนรับ */}
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setChartMetric("amount")}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer",
                    chartMetric === "amount"
                      ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  )}
                >
                  มูลค่าต้นทุน (บาท)
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric("qty")}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer",
                    chartMetric === "qty"
                      ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  )}
                >
                  จำนวนรับ (หน่วย)
                </button>
              </div>
            </div>
          </DialogHeader>

          {/* 1. 4 Executive KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {executiveChartData.kpis.map((kpi, idx) => (
              <div
                key={idx}
                className={cn(
                  "rounded-xl border px-3 py-2 flex flex-col justify-between shadow-2xs",
                  kpi.accent
                )}
              >
                <span className="text-[11px] font-medium opacity-80">{kpi.label}</span>
                <span className="text-sm font-bold font-mono mt-0.5 truncate" title={kpi.value}>
                  {kpi.value}
                </span>
                <span className="text-[10px] opacity-75 truncate" title={kpi.sub}>
                  {kpi.sub}
                </span>
              </div>
            ))}
          </div>

          {/* 2. Main Chart (Left 65%) + Donut Breakdown Chart (Right 35%) — Fitted with Zero Scrollbar */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* LEFT: Main Bar / Trend Chart */}
            <div className="lg:col-span-8 bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col justify-between">
              {executiveChartData.mode === "YOY_12M" ? (
                /* ── 12-Month YoY Grouped Vertical Bar Chart (F8 / F9) ── */
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      เปรียบเทียบรายเดือน (ม.ค. – ธ.ค.) ปีนี้ vs ปีก่อน
                    </span>
                    <div className="flex items-center gap-4 text-[11px]">
                      <span className="flex items-center gap-1.5 font-semibold text-blue-700">
                        <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" />
                        ปีนี้ (Current Year)
                      </span>
                      <span className="flex items-center gap-1.5 font-semibold text-slate-500">
                        <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 dark:bg-slate-600 inline-block" />
                        ปีก่อน (Last Year)
                      </span>
                    </div>
                  </div>

                  <div className="h-56 pt-4 pb-1 px-2 border-b border-slate-200 dark:border-slate-700 grid grid-cols-12 gap-1.5 items-end">
                    {executiveChartData.monthlyBars.map((m) => {
                      const curH = Math.max(
                        m.curVal > 0 ? 6 : 2,
                        Math.round((m.curVal / executiveChartData.maxVal) * 165)
                      )
                      const lastH = Math.max(
                        m.lastVal > 0 ? 6 : 2,
                        Math.round((m.lastVal / executiveChartData.maxVal) * 165)
                      )
                      return (
                        <div
                          key={m.monthNo}
                          className="flex flex-col items-center justify-end h-full group relative"
                        >
                          {/* Hover Tooltip */}
                          <div className="opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 z-20 bg-slate-900 text-white text-[10px] rounded px-2 py-1 whitespace-nowrap shadow-lg">
                            <div className="font-bold">{m.label}</div>
                            <div className="text-blue-300">
                              ปีนี้:{" "}
                              {chartMetric === "qty"
                                ? m.curVal.toLocaleString()
                                : formatCurrency(m.curVal)}
                            </div>
                            <div className="text-slate-300">
                              ปีก่อน:{" "}
                              {chartMetric === "qty"
                                ? m.lastVal.toLocaleString()
                                : formatCurrency(m.lastVal)}
                            </div>
                          </div>

                          <div className="flex items-end justify-center gap-1 w-full">
                            <div
                              style={{ height: `${curH}px` }}
                              className="w-3 sm:w-3.5 rounded-t bg-gradient-to-t from-blue-700 to-blue-500 transition-all group-hover:brightness-110"
                            />
                            <div
                              style={{ height: `${lastH}px` }}
                              className="w-3 sm:w-3.5 rounded-t bg-slate-300 dark:bg-slate-600 transition-all"
                            />
                          </div>
                          <span className="text-[10px] font-medium text-slate-600 dark:text-slate-400 mt-1 truncate max-w-full">
                            {m.label}
                          </span>
                        </div>
                      )
                    })}
                  </div>

                  {/* Compact 12-Month Difference Summary */}
                  <div className="grid grid-cols-6 gap-1.5">
                    {executiveChartData.monthlyBars
                      .filter((m) => m.curVal > 0 || m.lastVal > 0)
                      .slice(0, 6)
                      .map((m) => (
                        <div
                          key={m.monthNo}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-2 py-1 text-[10px]"
                        >
                          <div className="font-bold text-slate-700 dark:text-slate-300">
                            {m.label}
                          </div>
                          <div className="font-mono font-bold text-blue-700 truncate">
                            {chartMetric === "qty"
                              ? m.curVal.toLocaleString()
                              : formatCurrency(m.curVal)}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              ) : (
                /* ── 2-Column Top 10 Leaderboard Bar Chart (Zero Scrollbar) ── */
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      จัดอันดับสูงสุด 10 อันดับแรก (Top 10 Leaderboard)
                    </span>
                    <div className="flex items-center gap-3 text-[11px]">
                      <span className="flex items-center gap-1.5 font-semibold text-blue-700">
                        <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" />
                        {executiveChartData.rankBars[0]?.primaryLabel || "ยอดหลัก"}
                      </span>
                      {executiveChartData.rankBars[0]?.secondaryLabel && (
                        <span className="flex items-center gap-1.5 font-semibold text-emerald-700">
                          <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
                          {executiveChartData.rankBars[0]?.secondaryLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {executiveChartData.rankBars.map((row, idx) => {
                      const pctWidth = Math.max(
                        4,
                        Math.round((row.primaryVal / executiveChartData.maxVal) * 100)
                      )
                      const secWidth =
                        row.secondaryVal > 0
                          ? Math.max(
                            3,
                            Math.round((row.secondaryVal / executiveChartData.maxVal) * 100)
                          )
                          : 0

                      return (
                        <div
                          key={`${row.code}-${idx}`}
                          className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-lg px-2.5 py-1.5 space-y-1 shadow-2xs"
                        >
                          <div className="flex items-center justify-between gap-1.5 text-[11px]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={cn(
                                  "w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0",
                                  idx === 0
                                    ? "bg-amber-400 text-slate-950"
                                    : idx === 1
                                      ? "bg-slate-300 text-slate-900"
                                      : idx === 2
                                        ? "bg-amber-700 text-white"
                                        : "bg-slate-100 text-slate-600"
                                )}
                              >
                                {row.rank}
                              </span>
                              <span className="font-mono font-bold text-blue-700 dark:text-blue-400 shrink-0">
                                {row.code}
                              </span>
                              <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                {row.name}
                              </span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0 font-mono">
                              <span className="font-bold text-slate-900 dark:text-white">
                                {chartMetric === "qty"
                                  ? `${row.primaryVal.toLocaleString("en-US")}`
                                  : `${formatCurrency(row.primaryVal)}`}
                              </span>
                              <Badge
                                variant="outline"
                                className="text-[10px] px-1 py-0 bg-blue-50 text-blue-700 border-blue-200"
                              >
                                {row.sharePct.toFixed(1)}%
                              </Badge>
                            </div>
                          </div>

                          {/* Primary Progress Bar */}
                          <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                              style={{ width: `${pctWidth}%` }}
                              className="h-full rounded-full bg-gradient-to-r from-blue-600 to-indigo-500 transition-all"
                            />
                          </div>

                          {/* Secondary Comparison Bar (if applicable) */}
                          {row.secondaryLabel && row.secondaryVal > 0 && (
                            <div className="flex items-center gap-1.5">
                              <div className="flex-1 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                <div
                                  style={{ width: `${secWidth}%` }}
                                  className="h-full rounded-full bg-emerald-500"
                                />
                              </div>
                              <span className="text-[9px] font-mono text-emerald-700 shrink-0">
                                {chartMetric === "qty"
                                  ? row.secondaryVal.toLocaleString("en-US")
                                  : formatCurrency(row.secondaryVal)}
                              </span>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT: SVG Donut Share Breakdown Chart */}
            <div className="lg:col-span-4 bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col justify-between">
              <div>
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                  {executiveChartData.donutTitle}
                </h3>

                {/* Multi-Segment SVG Donut */}
                <div className="flex items-center justify-center my-1.5">
                  <div className="relative w-36 h-36 flex items-center justify-center">
                    <svg viewBox="0 0 42 42" className="w-full h-full -rotate-90">
                      <circle
                        cx="21"
                        cy="21"
                        r="15.91549431"
                        fill="transparent"
                        stroke="#e2e8f0"
                        strokeWidth="5.5"
                      />
                      {(() => {
                        let cumulativePct = 0
                        return executiveChartData.donutSegments.map((seg, i) => {
                          const dash = Math.max(0, seg.pct)
                          const gap = Math.max(0, 100 - dash)
                          const offset = 100 - cumulativePct
                          cumulativePct += dash
                          if (dash <= 0) return null
                          return (
                            <circle
                              key={i}
                              cx="21"
                              cy="21"
                              r="15.91549431"
                              fill="transparent"
                              stroke={seg.color}
                              strokeWidth="5.5"
                              strokeDasharray={`${dash} ${gap}`}
                              strokeDashoffset={offset}
                            />
                          )
                        })
                      })()}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                      <span className="text-[10px] text-slate-500 font-medium">สัดส่วนรวม</span>
                      <span className="text-xs font-bold font-mono text-slate-900 dark:text-white">
                        100.0%
                      </span>
                      <span className="text-[10px] text-blue-600 font-semibold">
                        {executiveChartData.donutSegments.length} กลุ่มหลัก
                      </span>
                    </div>
                  </div>
                </div>

                {/* Donut Legend List */}
                <div className="space-y-1 mt-2">
                  {executiveChartData.donutSegments.map((seg, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 text-[11px] bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-md px-2 py-1"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: seg.color }}
                        />
                        <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                          {seg.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 font-mono">
                        <span className="text-[10px] text-slate-600 dark:text-slate-400">
                          {chartMetric === "qty"
                            ? seg.value.toLocaleString("en-US")
                            : formatCurrency(seg.value)}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white w-11 text-right">
                          {seg.pct.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
