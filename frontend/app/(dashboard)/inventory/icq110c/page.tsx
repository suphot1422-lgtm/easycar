"use client"

import { useState, useEffect, useMemo, useCallback, useRef } from "react"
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
  TableFooter,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Search,
  RefreshCw,
  FileSpreadsheet,
  LogOut,
  Package,
  Layers,
  Building2,
  Car,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  X,
  ArrowLeft,
  BarChart3,
  Receipt,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker, parseAS400Date } from "@/components/ui/as400-date-picker"

const PAGE_SIZE = 15

type FKeyType =
  | "F1"
  | "F2"
  | "F3"
  | "F4"
  | "F5"
  | "F6"
  | "F7"
  | "F8"
  | "F9"
  | "F10"
  | "F11"

const FKEY_TO_BACKEND_MODE: Record<FKeyType, string> = {
  F1: "f1_name",
  F2: "f2_cost",
  F3: "f3_engine",
  F4: "f4_product",
  F5: "f5_warehouse",
  F6: "f6_frame",
  F7: "f7_lot",
  F8: "f8_wh_lot",
  F9: "f9_year_detail",
  F10: "f10_movement",
  F11: "f11_summary",
}

interface RibbonTabConfig {
  key: FKeyType
  label: string
  desc: string
  screenTitle: string
}

// 4 Inquiry Buttons: 1 Stock Inquiry (F4) + 3 Movement Inquiry (F9 - F11)
const primaryFKeyTabs: RibbonTabConfig[] = [
  { key: "F4", label: "สต็อกตามรหัสสินค้า", desc: "By Item No.", screenTitle: "F4 - สต็อกตามรหัสสินค้า" },
  { key: "F9", label: "เคลื่อนไหวสะสมรายปี", desc: "Year Detail", screenTitle: "F9 - เคลื่อนไหวสะสมรายปี" },
  { key: "F10", label: "เคลื่อนไหวละเอียด", desc: "Move Detail", screenTitle: "F10 - รายละเอียดการเคลื่อนไหว" },
  { key: "F11", label: "สรุปการเคลื่อนไหว", desc: "Move Summary", screenTitle: "F11 - สรุปการเคลื่อนไหวสินค้า" },
]

const secondaryFKeyTabs: RibbonTabConfig[] = []

interface NavHistoryEntry {
  tab: FKeyType | null
  warehouseCode: string
  warehouseName: string
  productCode: string
  productName: string
  frameNo: string
  docNo: string
  page: number
}

export default function ICQ110CPage() {
  const router = useRouter()

  // ── 1. Active F-Key State & Multi-Level Drill-Down History ──
  const [activeTab, setActiveTab] = useState<FKeyType | null>(null)
  const [navHistory, setNavHistory] = useState<NavHistoryEntry[]>([])
  const previousTab = navHistory.length > 0 ? navHistory[navHistory.length - 1].tab : null

  // ── 2. Row 1 & Row 2 Filter States ──
  const [filterCompany, setFilterCompany] = useState<string>("99")
  const [filterBranch, setFilterBranch] = useState<string>("00")
  const [filterDept, setFilterDept] = useState<string>("ALL")
  const [filterDocType, setFilterDocType] = useState<string>("ALL")

  const now = new Date()
  const curMM = String(now.getMonth() + 1).padStart(2, "0")
  const curYY = String(now.getFullYear()).slice(-2)
  const curDD = String(now.getDate()).padStart(2, "0")

  const [filterDateFrom, setFilterDateFrom] = useState<string>(`01/${curMM}/${curYY}`)
  const [filterDateTo, setFilterDateTo] = useState<string>(`${curDD}/${curMM}/${curYY}`)
  const [criteriaMonthYear, setCriteriaMonthYear] = useState<string>(`${curMM}/${curYY}`)
  const [filterDocNo, setFilterDocNo] = useState<string>("")
  const [isDateFilterActive, setIsDateFilterActive] = useState<boolean>(false)

  // ── 3. Row 3 Driver Lookup Criteria (1. คลังสินค้า | 2. รหัสสินค้า | 3. เลขคัสซี) ──
  const [criteriaWarehouseCode, setCriteriaWarehouseCode] = useState<string>("")
  const [criteriaWarehouseName, setCriteriaWarehouseName] = useState<string>("")
  const [criteriaProductCode, setCriteriaProductCode] = useState<string>("")
  const [criteriaProductName, setCriteriaProductName] = useState<string>("")
  const [criteriaFrame, setCriteriaFrame] = useState<string>("")

  const lastSearchedWarehouseRef = useRef<string>("")
  const lastSearchedProductRef = useRef<string>("")
  const lastSearchedFrameRef = useRef<string>("")
  const lastSearchedDocNoRef = useRef<string>("")
  const isBackNavigatingRef = useRef<boolean>(false)

  // ── 4. Options & Data States ──
  const [companies] = useState([
    { code: "ALL", name: "ทุกบริษัท (ALL)" },
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
  ])
  const [branches] = useState([
    { code: "ALL", name: "ทุกสาขา (ALL)" },
    { code: "00", name: "สำนักงานใหญ่" },
    { code: "01", name: "สาขาแกลง" },
    { code: "02", name: "สาขาบ้านฉาง" },
    { code: "03", name: "สาขาปลวกแดง" },
  ])
  const [departments, setDepartments] = useState<{ code: string; name: string }[]>([])
  const [warehouses, setWarehouses] = useState<{ code: string; name: string; eng_name?: string }[]>([])

  const [headerInfo, setHeaderInfo] = useState<any>({})
  const [items, setItems] = useState<any[]>([])
  const [summaryInfo, setSummaryInfo] = useState<any>({})
  const [loading, setLoading] = useState<boolean>(false)
  const [page, setPage] = useState<number>(1)
  const [formError, setFormError] = useState<string>("")
  const [errorField, setErrorField] = useState<"warehouse" | "product" | "frame" | null>(null)
  const warehouseInputRef = useRef<HTMLInputElement | null>(null)

  // ── 5. Lookup Modals & Executive Chart Modal States ──
  const [isWarehouseModalOpen, setIsWarehouseModalOpen] = useState<boolean>(false)
  const [warehouseLookupQuery, setWarehouseLookupQuery] = useState<string>("")

  const [isProductModalOpen, setIsProductModalOpen] = useState<boolean>(false)
  const [productLookupQuery, setProductLookupQuery] = useState<string>("")
  const [productLookupList, setProductLookupList] = useState<any[]>([])
  const [loadingProductLookup, setLoadingProductLookup] = useState<boolean>(false)

  const [isChassisModalOpen, setIsChassisModalOpen] = useState<boolean>(false)
  const [chassisLookupQuery, setChassisLookupQuery] = useState<string>("")
  const [chassisLookupList, setChassisLookupList] = useState<any[]>([])
  const [loadingChassisLookup, setLoadingChassisLookup] = useState<boolean>(false)

  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false)
  const [selectedDetailRow, setSelectedDetailRow] = useState<any | null>(null)

  const [isChartModalOpen, setIsChartModalOpen] = useState<boolean>(false)
  const [chartMetric, setChartMetric] = useState<"amount" | "qty">("amount")

  const loadWarehouseList = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/inv/lookups/warehouses")
      if (res.ok) {
        const data = await res.json()
        const rawList = Array.isArray(data) ? data : data?.items || []
        if (rawList.length > 0) {
          setWarehouses(
            rawList.map((w: any) => ({
              code: String(w.code || "").trim(),
              name: String(w.name || "").trim(),
              eng_name: String(w.eng_name || "").trim(),
            }))
          )
          return
        }
      }
    } catch {
      // ignore
    }
    try {
      const res2 = await fetch("/api/v1/inv/warehouses")
      if (res2.ok) {
        const data2 = await res2.json()
        const rawList2 = Array.isArray(data2) ? data2 : data2?.items || []
        if (rawList2.length > 0) {
          setWarehouses(
            rawList2.map((w: any) => ({
              code: String(w.code || "").trim(),
              name: String(w.name || "").trim(),
              eng_name: String(w.eng_name || "").trim(),
            }))
          )
        }
      }
    } catch {
      // ignore
    }
  }, [])

  // Load warehouses & departments on mount
  useEffect(() => {
    loadWarehouseList()

    fetch("/api/v1/inv/options")
      .then((res) => res.json())
      .then((data) => {
        if (data.departments) {
          setDepartments(data.departments)
        }
        if (data.warehouses && Array.isArray(data.warehouses) && data.warehouses.length > 0) {
          setWarehouses(
            data.warehouses.map((w: any) => ({
              code: String(w.code || "").trim(),
              name: String(w.name || "").trim(),
              eng_name: String(w.eng_name || "").trim(),
            }))
          )
        }
      })
      .catch(() => { })
  }, [loadWarehouseList])

  const currentTabConfig = useMemo(() => {
    return [...primaryFKeyTabs, ...secondaryFKeyTabs].find((t) => t.key === activeTab) || null
  }, [activeTab])

  const formatSignedCost = (val: any) => {
    if (val === undefined || val === null || val === "") return ""
    const num = Number(val)
    if (isNaN(num)) return String(val)
    if (num < 0) return `${formatCurrency(Math.abs(num))}-`
    return formatCurrency(num)
  }

  // ── 6. Core Inquiry Fetch Function ──
  const fetchInquiryData = useCallback(
    async (
      targetTab: FKeyType | null,
      overrides?: {
        warehouseCode?: string
        productCode?: string
        frameNo?: string
        docNo?: string
        company?: string
        branch?: string
        dept?: string
        docType?: string
        dateFrom?: string
        dateTo?: string
        dateFilterActive?: boolean
      }
    ) => {
      if (!targetTab) return

      const whs = (overrides?.warehouseCode !== undefined ? overrides.warehouseCode : criteriaWarehouseCode).trim().toUpperCase()
      const prd = (overrides?.productCode !== undefined ? overrides.productCode : criteriaProductCode).trim().toUpperCase()
      const frm = (overrides?.frameNo !== undefined ? overrides.frameNo : criteriaFrame).trim().toUpperCase()
      const q = (overrides?.docNo !== undefined ? overrides.docNo : filterDocNo).trim()
      const cmp = overrides?.company !== undefined ? overrides.company : filterCompany
      const brn = overrides?.branch !== undefined ? overrides.branch : filterBranch
      const dep = overrides?.dept !== undefined ? overrides.dept : filterDept
      const dt = overrides?.docType !== undefined ? overrides.docType : filterDocType
      const dFrom = (overrides?.dateFrom !== undefined ? overrides.dateFrom : filterDateFrom).trim()
      const dTo = (overrides?.dateTo !== undefined ? overrides.dateTo : filterDateTo).trim()
      const useDate = overrides?.dateFilterActive !== undefined ? overrides.dateFilterActive : isDateFilterActive

      if (targetTab === "F5" && !whs) {
        setFormError("กรุณาระบุรหัสคลังสินค้าก่อนสอบถามข้อมูลสต็อกตามคลังสินค้า")
        setErrorField("warehouse")
        setItems([])
        setHeaderInfo({})
        setSummaryInfo({})
        setLoading(false)
        setTimeout(() => warehouseInputRef.current?.focus(), 0)
        return
      }

      setFormError("")
      setErrorField(null)
      setLoading(true)

      try {
        const backendMode = FKEY_TO_BACKEND_MODE[targetTab] || "f4_product"
        const url = new URL("/api/v1/inv/icq110", window.location.origin)
        url.searchParams.set("inquiry_type", backendMode)
        url.searchParams.set("company", cmp === "ALL" ? "99" : cmp)
        url.searchParams.set("branch", brn === "ALL" ? "00" : brn)
        url.searchParams.set("limit", "1500")

        if (dep && dep !== "ALL") {
          url.searchParams.set("dept", dep)
        }
        if (dt && dt !== "ALL") {
          url.searchParams.set("doc_type", dt)
        }
        if (useDate || ["F9", "F10", "F11"].includes(targetTab)) {
          if (dFrom) url.searchParams.set("from_date", dFrom)
          if (dTo) url.searchParams.set("to_date", dTo)
        }

        if (whs) {
          url.searchParams.set("warehouse", whs)
        }
        if (prd && targetTab !== "F1") {
          url.searchParams.set("item_code", prd)
        }
        if (frm && targetTab !== "F1" && targetTab !== "F2") {
          url.searchParams.set("frame_no", frm)
        }
        if (q) {
          url.searchParams.set("search", q)
        }

        const res = await fetch(url.toString())
        if (!res.ok) throw new Error("Failed to fetch")
        const data = await res.json()
        const fetchedItems = data.items || []
        setItems(fetchedItems)
        setHeaderInfo(data.header || {})
        setSummaryInfo(data.summary || {})

        if (data.header?.warehouse_name && whs) {
          setCriteriaWarehouseName(data.header.warehouse_name)
        }
        if (data.header?.item_name && prd) {
          setCriteriaProductName(data.header.item_name)
        }
      } catch (err) {
        console.error(err)
        setItems([])
        setHeaderInfo({})
        setSummaryInfo({})
        setFormError("เกิดข้อผิดพลาดในการดึงข้อมูลสืบค้นสินค้าคงคลัง")
      } finally {
        setLoading(false)
      }
    },
    [
      criteriaWarehouseCode,
      criteriaProductCode,
      criteriaFrame,
      filterDocNo,
      filterCompany,
      filterBranch,
      filterDept,
      filterDocType,
      filterDateFrom,
      filterDateTo,
      isDateFilterActive,
    ]
  )

  // Reactive Auto-Update whenever any filter or activeTab changes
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
    if (!isCompleteOrEmptyDate(filterDateFrom) || !isCompleteOrEmptyDate(filterDateTo)) {
      return
    }
    setPage(1)
    fetchInquiryData(activeTab)
  }, [
    activeTab,
    filterCompany,
    filterBranch,
    filterDept,
    filterDocType,
    filterDateFrom,
    filterDateTo,
    criteriaMonthYear,
    isDateFilterActive,
  ])

  // Debounce Document Number / Search Input (350ms)
  useEffect(() => {
    const clean = filterDocNo.trim()
    if (clean === lastSearchedDocNoRef.current) return
    const timer = setTimeout(() => {
      lastSearchedDocNoRef.current = clean
      const targetTab = activeTab || "F4"
      if (!activeTab && clean) {
        setActiveTab("F4")
      } else if (activeTab) {
        setPage(1)
        fetchInquiryData(targetTab, { docNo: clean })
      }
    }, 350)
    return () => clearTimeout(timer)
  }, [filterDocNo, activeTab, fetchInquiryData])

  // ── 7. Lookup Resolvers & 450ms Auto-Search on Typing ──
  const handleLookupWarehouseByCode = useCallback(
    (code: string, shouldFetch = true) => {
      const clean = code.trim().toUpperCase()
      if (!clean) {
        setCriteriaWarehouseName("")
        if (shouldFetch && activeTab) {
          fetchInquiryData(activeTab, { warehouseCode: "" })
        }
        return
      }
      const found = warehouses.find((w) => w.code.toUpperCase() === clean)
      setCriteriaWarehouseName(found ? found.name : "")
      const targetTab = activeTab || "F4"
      if (!activeTab) setActiveTab("F4")
      if (shouldFetch) {
        setPage(1)
        fetchInquiryData(targetTab, { warehouseCode: clean })
      }
    },
    [warehouses, activeTab, fetchInquiryData]
  )

  const handleLookupProductByCode = useCallback(
    async (code: string, shouldFetch = true) => {
      const clean = code.trim().toUpperCase()
      if (!clean) {
        setCriteriaProductName("")
        if (shouldFetch && activeTab) {
          fetchInquiryData(activeTab, { productCode: "" })
        }
        return
      }
      const targetTab = activeTab || "F4"
      if (!activeTab) setActiveTab("F4")
      if (shouldFetch) {
        setPage(1)
        fetchInquiryData(targetTab, { productCode: clean })
      }
      try {
        const url = new URL("/api/v1/inv/icq110", window.location.origin)
        url.searchParams.set("inquiry_type", "f2_cost")
        url.searchParams.set("item_code", clean)
        url.searchParams.set("limit", "10")
        const res = await fetch(url.toString())
        const data = await res.json()
        const exact = (data.items || []).find((x: any) => String(x.item_code).trim().toUpperCase() === clean)
        if (exact) {
          setCriteriaProductName(exact.thai_name || exact.item_name || "")
        } else {
          setCriteriaProductName("")
        }
      } catch {
        // ignore
      }
    },
    [activeTab, fetchInquiryData]
  )

  // Debounce Warehouse Input (250ms)
  useEffect(() => {
    const clean = criteriaWarehouseCode.trim().toUpperCase()
    if (clean === lastSearchedWarehouseRef.current) return
    const timer = setTimeout(() => {
      lastSearchedWarehouseRef.current = clean
      handleLookupWarehouseByCode(clean, true)
    }, 250)
    return () => clearTimeout(timer)
  }, [criteriaWarehouseCode, handleLookupWarehouseByCode])

  // Debounce Product Input (250ms)
  useEffect(() => {
    const clean = criteriaProductCode.trim().toUpperCase()
    if (clean === lastSearchedProductRef.current) return
    const timer = setTimeout(() => {
      lastSearchedProductRef.current = clean
      handleLookupProductByCode(clean, true)
    }, 250)
    return () => clearTimeout(timer)
  }, [criteriaProductCode, handleLookupProductByCode])

  // Debounce Frame Input (250ms)
  useEffect(() => {
    const clean = criteriaFrame.trim().toUpperCase()
    if (clean === lastSearchedFrameRef.current) return
    const timer = setTimeout(() => {
      lastSearchedFrameRef.current = clean
      const targetTab = activeTab || "F4"
      if (!activeTab && clean) setActiveTab("F4")
      if (activeTab || clean) {
        setPage(1)
        fetchInquiryData(targetTab, { frameNo: clean })
      }
    }, 250)
    return () => clearTimeout(timer)
  }, [criteriaFrame, activeTab, fetchInquiryData])

  // ── 8. Ribbon Tab Selection, Drill-Downs & Back Navigation ──
  const handleSelectRibbonTab = (tab: FKeyType) => {
    setPage(1)
    if (tab === "F5" && !criteriaWarehouseCode.trim()) {
      setActiveTab("F5")
      setFormError("กรุณาระบุรหัสคลังสินค้าก่อนสอบถามข้อมูลสต็อกตามคลังสินค้า")
      setErrorField("warehouse")
      setItems([])
      setHeaderInfo({})
      setSummaryInfo({})
      setTimeout(() => warehouseInputRef.current?.focus(), 0)
      return
    }
    setFormError("")
    setErrorField(null)
    if (tab === activeTab) {
      fetchInquiryData(tab)
    } else {
      setActiveTab(tab)
    }
  }

  const pushCurrentToHistory = () => {
    setNavHistory((prev) => [
      ...prev,
      {
        tab: activeTab,
        warehouseCode: criteriaWarehouseCode,
        warehouseName: criteriaWarehouseName,
        productCode: criteriaProductCode,
        productName: criteriaProductName,
        frameNo: criteriaFrame,
        docNo: filterDocNo,
        page,
      },
    ])
  }

  const handleBackToPreviousTab = useCallback(() => {
    setNavHistory((prev) => {
      if (prev.length === 0) return prev
      const last = prev[prev.length - 1]
      isBackNavigatingRef.current = true
      lastSearchedWarehouseRef.current = last.warehouseCode
      lastSearchedProductRef.current = last.productCode
      lastSearchedFrameRef.current = last.frameNo
      lastSearchedDocNoRef.current = last.docNo
      setCriteriaWarehouseCode(last.warehouseCode)
      setCriteriaWarehouseName(last.warehouseName)
      setCriteriaProductCode(last.productCode)
      setCriteriaProductName(last.productName)
      setCriteriaFrame(last.frameNo)
      setFilterDocNo(last.docNo)
      setActiveTab(last.tab)
      setPage(last.page)
      if (last.tab) {
        fetchInquiryData(last.tab, {
          warehouseCode: last.warehouseCode,
          productCode: last.productCode,
          frameNo: last.frameNo,
          docNo: last.docNo,
        })
      }
      return prev.slice(0, -1)
    })
  }, [fetchInquiryData])

  const handleDrillDownWarehouse = (whCode: string, whName = "", targetTab: FKeyType = "F5") => {
    if (!whCode) return
    pushCurrentToHistory()
    const clean = whCode.trim().toUpperCase()
    const resolvedName = whName || warehouses.find((w) => w.code === clean)?.name || ""
    isBackNavigatingRef.current = true
    lastSearchedWarehouseRef.current = clean
    setCriteriaWarehouseCode(clean)
    setCriteriaWarehouseName(resolvedName)
    setActiveTab(targetTab)
    setPage(1)
    fetchInquiryData(targetTab, { warehouseCode: clean })
  }

  const handleDrillDownProduct = (itemCode: string, itemName = "", targetTab: FKeyType = "F4", whOverride?: string) => {
    if (!itemCode || itemCode === "**") return
    pushCurrentToHistory()
    const clean = itemCode.trim().toUpperCase()
    isBackNavigatingRef.current = true
    lastSearchedProductRef.current = clean
    setCriteriaProductCode(clean)
    if (itemName) setCriteriaProductName(itemName)
    if (whOverride) {
      const cleanWh = whOverride.trim().toUpperCase()
      lastSearchedWarehouseRef.current = cleanWh
      setCriteriaWarehouseCode(cleanWh)
      const wObj = warehouses.find((w) => w.code === cleanWh)
      if (wObj) setCriteriaWarehouseName(wObj.name)
    }
    setActiveTab(targetTab)
    setPage(1)
    fetchInquiryData(targetTab, {
      productCode: clean,
      warehouseCode: whOverride !== undefined ? whOverride.trim().toUpperCase() : criteriaWarehouseCode,
    })
  }

  const handleDrillDownChassis = (frameNo: string, targetTab: FKeyType = "F6") => {
    if (!frameNo || frameNo.startsWith("**") || frameNo.startsWith("Total")) return
    pushCurrentToHistory()
    const clean = frameNo.trim().toUpperCase()
    isBackNavigatingRef.current = true
    lastSearchedFrameRef.current = clean
    setCriteriaFrame(clean)
    setActiveTab(targetTab)
    setPage(1)
    fetchInquiryData(targetTab, { frameNo: clean })
  }

  const handleDateFromChange = (newVal: string) => {
    setIsDateFilterActive(true)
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
    if (!activeTab) setActiveTab("F4")
  }

  const handleDateToChange = (newVal: string) => {
    setIsDateFilterActive(true)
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
    if (!activeTab) setActiveTab("F4")
  }

  const handleMonthYearSelectChange = (mm: string, yy: string) => {
    const newMY = `${mm}/${yy}`
    setIsDateFilterActive(true)
    setCriteriaMonthYear(newMY)
    const fullYear = 2000 + parseInt(yy, 10)
    const lastDay = new Date(fullYear, parseInt(mm, 10), 0).getDate()
    setFilterDateFrom(`01/${mm}/${yy}`)
    setFilterDateTo(`${String(lastDay).padStart(2, "0")}/${mm}/${yy}`)
    if (!activeTab) setActiveTab("F4")
  }

  const handleExecuteSearch = () => {
    const targetTab = activeTab || "F4"
    if (!activeTab) {
      setActiveTab(targetTab)
      return
    }
    setPage(1)
    fetchInquiryData(targetTab)
  }

  const handleClearCriteria = () => {
    isBackNavigatingRef.current = true
    lastSearchedWarehouseRef.current = ""
    lastSearchedProductRef.current = ""
    lastSearchedFrameRef.current = ""
    lastSearchedDocNoRef.current = ""
    setCriteriaWarehouseCode("")
    setCriteriaWarehouseName("")
    setCriteriaProductCode("")
    setCriteriaProductName("")
    setCriteriaFrame("")
    setFilterDocNo("")
    setFilterDept("ALL")
    setFilterDocType("ALL")
    setIsDateFilterActive(false)
    setFilterDateFrom(`01/${curMM}/${curYY}`)
    setFilterDateTo(`${curDD}/${curMM}/${curYY}`)
    setCriteriaMonthYear(`${curMM}/${curYY}`)
    setFormError("")
    setErrorField(null)
    setPage(1)
    if (activeTab) {
      fetchInquiryData(activeTab, {
        warehouseCode: "",
        productCode: "",
        frameNo: "",
        docNo: "",
        dept: "ALL",
        docType: "ALL",
        dateFilterActive: false,
      })
    }
  }

  // ── 9. Lookup Modal Handlers ──
  const handleOpenWarehouseModal = (initialQ = "") => {
    setWarehouseLookupQuery(initialQ)
    setIsWarehouseModalOpen(true)
    if (warehouses.length === 0) {
      loadWarehouseList()
    }
  }

  const handleSelectWarehouseFromModal = (w: { code: string; name: string }) => {
    lastSearchedWarehouseRef.current = w.code
    setCriteriaWarehouseCode(w.code)
    setCriteriaWarehouseName(w.name)
    setFormError("")
    setErrorField(null)
    setIsWarehouseModalOpen(false)
    const targetTab = activeTab || "F4"
    if (!activeTab) setActiveTab("F4")
    setPage(1)
    fetchInquiryData(targetTab, { warehouseCode: w.code })
  }

  // Live Search (1st character, 150ms debounce) for Product & Chassis Modals
  useEffect(() => {
    if (!isProductModalOpen) return
    let active = true
    const timer = setTimeout(async () => {
      setLoadingProductLookup(true)
      try {
        const url = new URL("/api/v1/inv/icq110", window.location.origin)
        url.searchParams.set("inquiry_type", "f1_name")
        url.searchParams.set("limit", "200")
        if (productLookupQuery.trim()) url.searchParams.set("search", productLookupQuery.trim())
        const res = await fetch(url.toString())
        const data = await res.json()
        if (active) setProductLookupList(data.items || [])
      } catch {
        if (active) setProductLookupList([])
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
        const url = new URL("/api/v1/inv/icq110", window.location.origin)
        url.searchParams.set("inquiry_type", "f3_engine")
        url.searchParams.set("limit", "200")
        if (chassisLookupQuery.trim()) url.searchParams.set("search", chassisLookupQuery.trim())
        const res = await fetch(url.toString())
        const data = await res.json()
        if (active) setChassisLookupList(data.items || [])
      } catch {
        if (active) setChassisLookupList([])
      } finally {
        if (active) setLoadingChassisLookup(false)
      }
    }, 150)
    return () => { active = false; clearTimeout(timer) }
  }, [isChassisModalOpen, chassisLookupQuery])

  const handleOpenProductModal = async (initialQ = "") => {
    setProductLookupQuery(initialQ)
    setIsProductModalOpen(true)
    setLoadingProductLookup(true)
    try {
      const url = new URL("/api/v1/inv/icq110", window.location.origin)
      url.searchParams.set("inquiry_type", "f1_name")
      url.searchParams.set("limit", "200")
      if (initialQ.trim()) {
        url.searchParams.set("search", initialQ.trim())
      }
      const res = await fetch(url.toString())
      const data = await res.json()
      setProductLookupList(data.items || [])
    } catch {
      setProductLookupList([])
    } finally {
      setLoadingProductLookup(false)
    }
  }

  const handleSelectProductFromModal = (p: any) => {
    const code = String(p.item_code || "").trim().toUpperCase()
    const name = String(p.thai_name || p.item_name || "").trim()
    lastSearchedProductRef.current = code
    setCriteriaProductCode(code)
    setCriteriaProductName(name)
    setIsProductModalOpen(false)
    const targetTab = activeTab || "F4"
    if (!activeTab) setActiveTab("F4")
    setPage(1)
    fetchInquiryData(targetTab, { productCode: code })
  }

  const handleOpenChassisModal = async (initialQ = "") => {
    setChassisLookupQuery(initialQ)
    setIsChassisModalOpen(true)
    setLoadingChassisLookup(true)
    try {
      const url = new URL("/api/v1/inv/icq110", window.location.origin)
      url.searchParams.set("inquiry_type", "f3_engine")
      url.searchParams.set("limit", "200")
      if (initialQ.trim()) {
        url.searchParams.set("search", initialQ.trim())
      }
      const res = await fetch(url.toString())
      const data = await res.json()
      setChassisLookupList(data.items || [])
    } catch {
      setChassisLookupList([])
    } finally {
      setLoadingChassisLookup(false)
    }
  }

  const handleSelectChassisFromModal = (c: any) => {
    const frm = String(c.frame_no || "").trim().toUpperCase()
    lastSearchedFrameRef.current = frm
    setCriteriaFrame(frm)
    setIsChassisModalOpen(false)
    const targetTab = activeTab || "F4"
    if (!activeTab) setActiveTab("F4")
    setPage(1)
    fetchInquiryData(targetTab, { frameNo: frm })
  }

  // ── 10. Global Keyboard Shortcuts (F1 - F12, PgUp/PgDn) ──
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isWarehouseModalOpen || isProductModalOpen || isChassisModalOpen || isDetailModalOpen || isChartModalOpen) {
        return
      }
      if (e.key === "F2") {
        e.preventDefault()
        handleOpenProductModal(criteriaProductCode)
        return
      }
      if (e.key === "F3") {
        e.preventDefault()
        handleOpenChassisModal(criteriaFrame)
        return
      }
      if (e.key === "F5") {
        e.preventDefault()
        handleOpenWarehouseModal(criteriaWarehouseCode)
        return
      }
      const fMap: Record<string, FKeyType> = {
        F4: "F4",
        F9: "F9",
        F10: "F10",
        F11: "F11",
      }
      if (fMap[e.key]) {
        e.preventDefault()
        handleSelectRibbonTab(fMap[e.key])
      } else if (e.key === "F12") {
        e.preventDefault()
        if (previousTab) {
          handleBackToPreviousTab()
        } else {
          router.push("/")
        }
      } else if (e.key === "PageDown") {
        e.preventDefault()
        setPage((p) => Math.min(totalPages, p + 1))
      } else if (e.key === "PageUp") {
        e.preventDefault()
        setPage((p) => Math.max(1, p - 1))
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    isWarehouseModalOpen,
    isProductModalOpen,
    isChassisModalOpen,
    isDetailModalOpen,
    isChartModalOpen,
    criteriaProductCode,
    criteriaFrame,
    previousTab,
    handleBackToPreviousTab,
    router,
    totalPages,
  ])

  // ── 11. Summary & Executive Analytics Chart Computation ──
  const detailRows = useMemo(() => items.filter((r) => r.row_type === "detail"), [items])
  const totalUnits = useMemo(() => {
    if (summaryInfo.total_qty1 !== undefined) return Number(summaryInfo.total_qty1)
    return detailRows.reduce((acc, r) => acc + Number(r.qty1 || 0), 0)
  }, [summaryInfo, detailRows])

  const totalAmount = useMemo(() => {
    if (summaryInfo.total_cost !== undefined) return Number(summaryInfo.total_cost)
    return detailRows.reduce((acc, r) => acc + Number(r.cost_amount || 0), 0)
  }, [summaryInfo, detailRows])

  const executiveChartData = useMemo(() => {
    const palette = [
      "#2563eb", // blue-600
      "#4f46e5", // indigo-600
      "#059669", // emerald-600
      "#d97706", // amber-600
      "#e11d48", // rose-600
      "#64748b", // slate-500
    ]

    if (!activeTab || detailRows.length === 0) {
      return {
        chartTitle: "กราฟวิเคราะห์ข้อมูลสินค้าคงคลังสำหรับผู้บริหาร",
        donutTitle: "สัดส่วนสินค้าคงคลัง",
        kpis: [] as { label: string; value: string; sub: string; accent: string }[],
        rankBars: [] as {
          rank: number
          code: string
          name: string
          primaryVal: number
          sharePct: number
          primaryLabel: string
        }[],
        donutSegments: [] as { label: string; value: number; pct: number; color: string }[],
        maxVal: 1,
      }
    }

    const isQty = chartMetric === "qty"
    const fmtVal = (v: number) =>
      isQty ? `${v.toLocaleString("en-US")} หน่วย` : `${formatCurrency(v)} บาท`

    // Group by item_code / warehouse / mov_code depending on activeTab
    const groupMap = new Map<string, { code: string; name: string; val: number }>()
    for (const r of detailRows) {
      let key = ""
      let name = ""
      if (activeTab === "F4") {
        key = r.warehouse || "W00"
        name = r.warehouse_name || key
      } else if (activeTab === "F11" || activeTab === "F10" || activeTab === "F9") {
        key = r.mov_code || r.doc_code || "MV"
        name = r.mov_name || key
      } else if (activeTab === "F3") {
        key = r.frame_no || "-"
        name = r.customer_name || r.engine_no || "-"
      } else {
        key = r.item_code || r.frame_no || "-"
        name = r.thai_name || r.item_name || r.chassis_no || key
      }
      const val = isQty
        ? Math.abs(Number(r.qty1 ?? r.convt_qty ?? 1))
        : Math.abs(Number(r.cost_amount ?? r.unit_price_1 ?? r.unit_cost_1 ?? 0))
      const existing = groupMap.get(key)
      if (existing) {
        existing.val += val
      } else {
        groupMap.set(key, { code: key, name, val })
      }
    }

    const sorted = Array.from(groupMap.values()).sort((a, b) => b.val - a.val)
    const grandTotal = sorted.reduce((s, x) => s + x.val, 0) || 1
    const top10 = sorted.slice(0, 10)
    const maxVal = Math.max(1, ...(top10.map((x) => x.val)))

    const rankBars = top10.map((x, idx) => ({
      rank: idx + 1,
      code: x.code,
      name: x.name,
      primaryVal: x.val,
      sharePct: (x.val / grandTotal) * 100,
      primaryLabel: isQty ? "จำนวนหน่วย" : "มูลค่าทุน (บาท)",
    }))

    const top5 = sorted.slice(0, 5)
    const othersVal = sorted.slice(5).reduce((s, x) => s + x.val, 0)
    const donutRaw = [
      ...top5.map((x) => ({ label: `${x.code} ${x.name}`.trim(), value: x.val })),
      ...(othersVal > 0 ? [{ label: "อื่นๆ (Others)", value: othersVal }] : []),
    ]
    const donutSegments = donutRaw.map((d, i) => ({
      label: d.label,
      value: d.value,
      pct: (d.value / grandTotal) * 100,
      color: palette[i % palette.length],
    }))

    const topItem = sorted[0]
    return {
      chartTitle: `กราฟวิเคราะห์สินค้าคงคลัง (${currentTabConfig?.label || activeTab})`,
      donutTitle: "สัดส่วนสูงสุด 5 อันดับแรก (Top 5 Share)",
      kpis: [
        {
          label: "จำนวนรายการทั้งหมด",
          value: `${detailRows.length.toLocaleString("en-US")} รายการ`,
          sub: `แยกตามกลุ่ม ${sorted.length.toLocaleString("en-US")} กลุ่ม`,
          accent: "text-blue-700 bg-blue-50 border-blue-200",
        },
        {
          label: "จำนวนหน่วยรวม (#1)",
          value: `${totalUnits.toLocaleString("en-US")} หน่วย`,
          sub: headerInfo.unit_1 ? `หน่วยนับ: ${headerInfo.unit_1}` : "รวมทุกหน่วยนับหลัก",
          accent: "text-emerald-700 bg-emerald-50 border-emerald-200",
        },
        {
          label: "มูลค่าทุนรวมสุทธิ",
          value: `${formatCurrency(totalAmount)} บาท`,
          sub: "มูลค่าสินค้าคงคลังตามบัญชี",
          accent: "text-indigo-700 bg-indigo-50 border-indigo-200",
        },
        {
          label: "อันดับ 1 สูงสุด",
          value: topItem ? `${topItem.code}` : "-",
          sub: topItem ? `${topItem.name} (${fmtVal(topItem.val)})` : "-",
          accent: "text-amber-800 bg-amber-50 border-amber-200",
        },
      ],
      rankBars,
      donutSegments,
      maxVal,
    }
  }, [activeTab, detailRows, chartMetric, currentTabConfig, totalUnits, totalAmount, headerInfo.unit_1])

  // ── 12. Export Excel Handler ──
  const handleExportExcel = () => {
    if (!activeTab || items.length === 0) return

    let headers: string[] = []
    let rows: any[][] = []

    if (activeTab === "F1") {
      headers = ["#", "ชื่อสินค้า (ไทย)", "อัตราแปลงหน่วย", "หน่วยนับ #1", "หน่วยนับ #2", "รหัสสินค้า"]
      rows = items.map((r, i) => [i + 1, r.thai_name, r.convt_qty, r.unit_1, r.unit_2, r.item_code])
    } else if (activeTab === "F2") {
      headers = ["#", "รหัสสินค้า", "ชื่อสินค้า (ไทย)", "ต้นทุน #1", "ต้นทุน #2", "ราคาขาย #1", "ราคาขาย #2"]
      rows = items.map((r, i) => [
        i + 1,
        r.item_code,
        r.thai_name,
        r.unit_cost_1,
        r.unit_cost_2,
        r.unit_price_1,
        r.unit_price_2,
      ])
    } else if (activeTab === "F3") {
      headers = ["#", "เลขคัสซี / ตัวถัง", "เลขเครื่องยนต์", "ชื่อลูกค้า"]
      rows = items.map((r, i) => [i + 1, r.frame_no, r.engine_no, r.customer_name])
    } else if (activeTab === "F4") {
      headers = [
        "รหัสสินค้า",
        "สี",
        "เลขคัสซี",
        "เลขเครื่องยนต์",
        "คลังสินค้า",
        "คงเหลือ #1",
        "คงเหลือ #2",
        "มูลค่าสินค้า",
        "เลขที่ใบรับ",
        "วันที่รับเข้า",
      ]
      rows = items.map((r) => [
        r.item_code,
        r.color_code,
        r.chassis_no,
        r.engine_no,
        r.warehouse,
        r.qty1,
        r.qty2,
        r.cost_amount,
        r.receipt_no,
        r.receive_date,
      ])
    } else if (activeTab === "F5") {
      headers = ["รหัสสินค้า", "สี", "เลขคัสซี", "เลขเครื่องยนต์", "คงเหลือ #1", "คงเหลือ #2", "มูลค่าทุนคงเหลือ", "เลขที่ใบสั่งขาย"]
      rows = items.map((r) => [
        r.item_code,
        r.color_code,
        r.chassis_no,
        r.engine_no,
        r.qty1,
        r.qty2,
        r.cost_amount,
        r.order_no,
      ])
    } else if (activeTab === "F6") {
      headers = ["รหัสสินค้า", "ชื่อสินค้า", "คลังสินค้า", "คงเหลือ #1", "คงเหลือ #2", "มูลค่าทุนคงเหลือ"]
      rows = items.map((r) => [r.item_code, r.item_name, r.warehouse, r.qty1, r.qty2, r.cost_amount])
    } else if (activeTab === "F7" || activeTab === "F8") {
      headers = ["รหัสสินค้า", "ชื่อสินค้า", "เลขคัสซี", "คลังสินค้า", "Lot No.", "คงเหลือ #1", "คงเหลือ #2", "มูลค่าทุนคงเหลือ"]
      rows = items.map((r) => [
        r.item_code,
        r.item_name,
        r.chassis_no,
        r.warehouse,
        r.lot_no,
        r.qty1,
        r.qty2,
        r.cost_amount,
      ])
    } else if (activeTab === "F9" || activeTab === "F10") {
      headers = ["วันที่เอกสาร", "ประเภท", "เลขที่เอกสาร", "รหัสเคลื่อนไหว", "ชื่อการเคลื่อนไหว", "เลขคัสซี/เลขงาน", "จากคลัง", "ไปคลัง", "จำนวน #1", "จำนวน #2", "มูลค่าทุน"]
      rows = items.map((r) => [
        r.doc_date,
        r.doc_code,
        r.doc_no,
        r.mov_code,
        r.mov_name,
        r.chassis_no,
        r.from_wh,
        r.to_wh,
        r.qty1,
        r.qty2,
        r.cost_amount,
      ])
    } else {
      headers = ["รหัสการเคลื่อนไหว", "ประเภทการเคลื่อนไหว", "จำนวน #1", "จำนวน #2", "มูลค่าทุน"]
      rows = items.map((r) => [r.mov_code, r.mov_name, r.qty1, r.qty2, r.cost_amount])
    }

    exportReportToExcel({
      reportCode: `ICQ110C_${activeTab}`,
      reportTitle: currentTabConfig?.screenTitle || "สอบถามข้อมูลระบบสินค้าคงคลัง",
      params: {
        บริษัท: filterCompany,
        สาขา: filterBranch,
        คลังสินค้า: criteriaWarehouseCode || "ทั้งหมด",
        รหัสสินค้า: criteriaProductCode || "ทั้งหมด",
        เลขคัสซี: criteriaFrame || "ทั้งหมด",
      },
      headers,
      rows,
      summary: {
        จำนวนรายการทั้งหมด: `${detailRows.length} รายการ`,
        รวมจำนวนหน่วย: `${totalUnits.toLocaleString()} หน่วย`,
        มูลค่ารวมสุทธิ: `${formatCurrency(totalAmount)} บาท`,
      },
    })
  }

  const filteredWarehouseModalList = useMemo(() => {
    const q = warehouseLookupQuery.trim().toLowerCase()
    if (!q) return warehouses
    return warehouses.filter(
      (w) =>
        w.code.toLowerCase().includes(q) ||
        w.name.toLowerCase().includes(q) ||
        (w.eng_name || "").toLowerCase().includes(q)
    )
  }, [warehouses, warehouseLookupQuery])

  return (
    <div className="h-full flex flex-col overflow-hidden text-slate-800 dark:text-slate-100 min-h-0">
      <div className="space-y-1.5 w-full flex-1 flex flex-col min-h-0 overflow-hidden">
        {/* ── 1. Top Header Card (Exact PAQ110C Style) ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 rounded border border-blue-300 dark:border-blue-800 shadow-sm">
              ICQ110C
            </span>
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-50 tracking-tight">
              สอบถามข้อมูลระบบสินค้าคงคลังตามผลิตภัณฑ์ (Inquiry Stock Information By Product)
            </h1>
            <Badge
              variant="outline"
              className="text-[10px] px-1.5 py-0 bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-semibold"
            >
              4 ฟังก์ชันสอบถาม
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
                  router.push("/")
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

        {/* ── 2. Top Ribbon: Interactive Function Keys Cards (4 Balanced Cards in 1 Uniform Row) ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm p-1.5 shrink-0">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {primaryFKeyTabs.map((t) => {
              const isActive = activeTab === t.key
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => handleSelectRibbonTab(t.key)}
                  title={`${t.key} — ${t.label} (${t.desc})`}
                  className={cn(
                    "px-3 py-1.5 text-center rounded border transition-all flex items-center justify-center text-xs cursor-pointer select-none",
                    isActive
                      ? "bg-blue-600 text-white border-blue-700 shadow-sm ring-1 ring-blue-500 font-semibold"
                      : "bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700/60"
                  )}
                >
                  <span className="text-xs truncate leading-tight font-semibold">{t.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* ── 3. Filter Criteria Panel (Exact PAQ110C 3-Row Layout, Replacing Vendor with Warehouse) ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded p-2.5 shadow-sm space-y-2 text-xs shrink-0">
          {/* Row 1: บริษัท | สาขา | แผนก | ประเภทเอกสาร */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-center">
            <div className="flex items-center gap-1.5">
              <span className="font-medium text-slate-600 dark:text-slate-300 w-12 text-right shrink-0 text-xs">
                บริษัท
              </span>
              <Select
                value={filterCompany}
                onValueChange={(val) => {
                  setFilterCompany(val)
                  if (!activeTab) setActiveTab("F4")
                }}
              >
                <SelectTrigger className="w-full text-xs bg-white dark:bg-slate-900 border-slate-300 h-7">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {companies.map((c) => (
                    <SelectItem key={c.code} value={c.code} className="text-xs">
                      {c.code === "ALL" ? c.name : `${c.code} ${c.name}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-medium text-slate-600 dark:text-slate-300 w-12 text-right shrink-0 text-xs">
                สาขา
              </span>
              <Select
                value={filterBranch}
                onValueChange={(val) => {
                  setFilterBranch(val)
                  if (!activeTab) setActiveTab("F4")
                }}
              >
                <SelectTrigger className="w-full text-xs bg-white dark:bg-slate-900 border-slate-300 h-7">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {branches.map((b) => (
                    <SelectItem key={b.code} value={b.code} className="text-xs">
                      {b.code === "ALL" ? b.name : `${b.code} — ${b.name}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-medium text-slate-600 dark:text-slate-300 w-12 text-right shrink-0 text-xs">
                แผนก
              </span>
              <Select
                value={filterDept}
                onValueChange={(val) => {
                  setFilterDept(val)
                  if (!activeTab) setActiveTab("F4")
                }}
              >
                <SelectTrigger className="w-full text-xs bg-white dark:bg-slate-900 border-slate-300 h-7">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL" className="text-xs font-semibold">
                    ทุกแผนก (ALL)
                  </SelectItem>
                  {departments.map((d) => (
                    <SelectItem key={d.code} value={d.code} className="text-xs">
                      {d.code} — {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-medium text-slate-600 dark:text-slate-300 w-24 text-right shrink-0 text-xs">
                ประเภทเอกสาร
              </span>
              <Select
                value={filterDocType}
                onValueChange={(val) => {
                  setFilterDocType(val)
                  if (!activeTab) setActiveTab("F4")
                }}
              >
                <SelectTrigger className="w-full text-xs bg-white dark:bg-slate-900 border-slate-300 h-7">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL" className="text-xs font-semibold">
                    ทั้งหมด (รับ / เบิกจ่าย / ขาย / โอนคลัง)
                  </SelectItem>
                  <SelectItem value="REC" className="text-xs">
                    ใบรับสินค้าเข้าคลัง (Receive)
                  </SelectItem>
                  <SelectItem value="ISS" className="text-xs">
                    ใบเบิก/จ่ายสินค้า (Issue)
                  </SelectItem>
                  <SelectItem value="INV" className="text-xs">
                    ใบขายสินค้า/รถยนต์ (Invoice)
                  </SelectItem>
                  <SelectItem value="TRN" className="text-xs">
                    ใบโอนย้ายระหว่างคลัง (Transfer)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Row 2: ช่วงระหว่างวันที่ | งวดเดือน/ปี (MM/YY) | เลขที่เอกสาร / คำค้นหา | ค้นหา... | ล้าง */}
          <div className="flex flex-wrap lg:flex-nowrap items-center gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-medium text-slate-600 dark:text-slate-300 text-right shrink-0 text-xs">
                ช่วงระหว่างวันที่
              </span>
              <div className="w-28 shrink-0">
                <AS400DatePicker
                  value={filterDateFrom}
                  onChange={handleDateFromChange}
                  className="w-full text-xs h-7"
                />
              </div>
              <span className="text-slate-500 font-medium shrink-0 text-xs">ถึง</span>
              <div className="w-28 shrink-0">
                <AS400DatePicker
                  value={filterDateTo}
                  onChange={handleDateToChange}
                  className="w-full text-xs h-7"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 pl-3 border-l border-slate-200 dark:border-slate-800">
              <span
                className="font-medium text-slate-600 dark:text-slate-300 text-right shrink-0 text-xs"
                title="เลือกงวดเดือน/ปี (MM/YY) เพื่อปรับช่วงระหว่างวันที่อัตโนมัติ"
              >
                งวดเดือน/ปี (MM/YY):
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <select
                  value={(criteriaMonthYear.split("/")[0] || "01").padStart(2, "0")}
                  onChange={(e) => {
                    const yy = (criteriaMonthYear.split("/")[1] || curYY).padStart(2, "0")
                    handleMonthYearSelectChange(e.target.value, yy)
                  }}
                  className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 text-xs font-mono font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  title="เลือกเดือน (01 - 12)"
                >
                  {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).map((mm) => (
                    <option key={mm} value={mm}>
                      {mm}
                    </option>
                  ))}
                </select>
                <span className="text-slate-400 font-bold text-xs">/</span>
                <select
                  value={(criteriaMonthYear.split("/")[1] || curYY).padStart(2, "0")}
                  onChange={(e) => {
                    const mm = (criteriaMonthYear.split("/")[0] || curMM).padStart(2, "0")
                    handleMonthYearSelectChange(mm, e.target.value)
                  }}
                  className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 text-xs font-mono font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  title="เลือกปี ค.ศ. (ย้อนหลัง 10 ปี)"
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
                  maxLength={30}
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

          {/* Row 3: 1. รหัสสินค้า (F2) | 2. คลังสินค้า (F5) | 3. เลขคัสซี / ตัวถัง (F3) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            {/* ส่วนที่ 1: รหัสสินค้า (Item Code) */}
            <div className="lg:col-span-5 flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label className="font-semibold text-slate-700 dark:text-slate-300 text-xs">
                  รหัสสินค้า (Item Code)
                </label>
                <button
                  type="button"
                  onClick={() => handleOpenProductModal(criteriaProductCode)}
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

            {/* ส่วนที่ 2: คลังสินค้า (Warehouse) */}
            <div className="lg:col-span-4 flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label className="font-semibold text-slate-700 dark:text-slate-300 text-xs">
                  คลังสินค้า
                </label>
                <button
                  type="button"
                  onClick={() => handleOpenWarehouseModal()}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:text-blue-800 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                  title="คลิกเพื่อค้นหาคลังสินค้า (F5)"
                >
                  <Search className="w-3 h-3" />
                  <span>ค้นหาคลังสินค้า (F5)</span>
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <Input
                  ref={warehouseInputRef}
                  value={criteriaWarehouseCode}
                  onChange={(e) => {
                    const val = e.target.value.toUpperCase()
                    setCriteriaWarehouseCode(val)
                    if (val.trim()) {
                      if (errorField === "warehouse") {
                        setErrorField(null)
                        setFormError("")
                      }
                    } else {
                      setCriteriaWarehouseName("")
                      if (lastSearchedWarehouseRef.current !== "") {
                        lastSearchedWarehouseRef.current = ""
                        fetchInquiryData(activeTab, { warehouseCode: "" })
                      }
                    }
                  }}
                  onBlur={() => {
                    const clean = criteriaWarehouseCode.trim().toUpperCase()
                    if (clean !== lastSearchedWarehouseRef.current) {
                      lastSearchedWarehouseRef.current = clean
                      handleLookupWarehouseByCode(clean, true)
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      const clean = criteriaWarehouseCode.trim().toUpperCase()
                      lastSearchedWarehouseRef.current = clean
                      handleLookupWarehouseByCode(clean, true)
                    }
                  }}
                  onFocus={(e) => e.target.select()}
                  maxLength={5}
                  className={cn(
                    "text-xs h-7 w-24 shrink-0 font-mono font-bold bg-white dark:bg-slate-900 border-slate-300 text-blue-700 dark:text-blue-400",
                    errorField === "warehouse" &&
                    "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                  )}
                />
                <Input
                  value={criteriaWarehouseName}
                  disabled
                  className="text-xs h-7 flex-1 bg-slate-50 dark:bg-slate-800/80 border-slate-300 text-slate-900 dark:text-slate-100 font-medium [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
                {criteriaWarehouseCode && (
                  <button
                    type="button"
                    onClick={() => {
                      setCriteriaWarehouseCode("")
                      setCriteriaWarehouseName("")
                      lastSearchedWarehouseRef.current = ""
                      fetchInquiryData(activeTab, { warehouseCode: "" })
                    }}
                    className="text-slate-400 hover:text-rose-600 p-1 shrink-0"
                    title="ล้างคลังสินค้า"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* ส่วนที่ 3: เลขคัสซี / ตัวถัง (Frame No.) */}
            <div className="lg:col-span-3 flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label className="font-semibold text-slate-700 dark:text-slate-300 text-xs">
                  เลขคัสซี / ตัวถัง (Frame No.)
                </label>
                <button
                  type="button"
                  onClick={() => handleOpenChassisModal(criteriaFrame)}
                  className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                  title="คลิกเพื่อค้นหาคัสซี (F3)"
                >
                  <Search className="w-3 h-3" />
                  <span>ค้นหาคัสซี (F3)</span>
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
                      const targetTab = activeTab || "F4"
                      if (!activeTab && clean) setActiveTab("F4")
                      fetchInquiryData(targetTab, { frameNo: clean })
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      const clean = criteriaFrame.trim().toUpperCase()
                      lastSearchedFrameRef.current = clean
                      const targetTab = activeTab || "F4"
                      if (!activeTab && clean) setActiveTab("F4")
                      fetchInquiryData(targetTab, { frameNo: clean })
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

          {/* Inline Soft-Red Alert Banner */}
          {formError && (
            <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
        </div>

        {/* ── 4. Main Inquiry Display Area ── */}
        <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm overflow-hidden flex flex-col">
          {!activeTab ? (
            /* ── Initial Empty State before selecting F-Key (Exact PAQ110C Style) ── */
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-slate-400 dark:text-slate-600 select-none">
              <Layers className="w-12 h-12 mb-3 stroke-[1.5] text-slate-300 dark:text-slate-700" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                กรุณาเลือกฟังก์ชันสอบถามจากแถบด้านบน
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                หรือระบุเงื่อนไขรหัสสินค้า / คลังสินค้า / เลขคัสซี แล้วกดเลือกเมนูสอบถามที่ต้องการ
              </p>
            </div>
          ) : (
            <>
              {/* ── Subfile Control Context Header Bar ── */}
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
                        {branches.find((b) => b.code === filterBranch)?.name || "สำนักงานใหญ่"}
                      </span>
                    )}
                  </div>
                  {(activeTab === "F5" || activeTab === "F8" || activeTab === "F9" || activeTab === "F10" || activeTab === "F11" || criteriaWarehouseCode) && (
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="text-slate-500 font-medium shrink-0">Warehouse</span>
                      <span className="font-mono font-bold text-blue-700 dark:text-blue-400 shrink-0">
                        {criteriaWarehouseCode || headerInfo.warehouse || "ALL"}
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[140px]">
                        {criteriaWarehouseName || headerInfo.warehouse_name || "ทุกคลังสินค้า"}
                      </span>
                    </div>
                  )}
                  {(activeTab === "F4" || activeTab === "F7" || activeTab === "F9" || activeTab === "F10" || activeTab === "F11" || criteriaProductCode) && (
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="text-slate-500 font-medium shrink-0">Item No</span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                        {criteriaProductCode || headerInfo.item_code || "ALL"}
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[150px]">
                        {criteriaProductName || headerInfo.item_name || "ทุกสินค้า"}
                      </span>
                      {headerInfo.unit_1 && (
                        <span className="text-slate-500 shrink-0">
                          (Convt: <strong className="font-mono text-slate-800">{headerInfo.convt_qty || 1}</strong> · {headerInfo.unit_1}
                          {headerInfo.unit_2 ? ` / ${headerInfo.unit_2}` : ""})
                        </span>
                      )}
                    </div>
                  )}
                  {(activeTab === "F6" || activeTab === "F3" || criteriaFrame) && (
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-slate-500 font-medium">Frame No.</span>
                      <span className="font-mono font-bold text-indigo-700 dark:text-indigo-400">
                        {criteriaFrame || headerInfo.frame_no || "ALL"}
                      </span>
                      {headerInfo.engine_no && (
                        <span className="text-emerald-700 font-mono font-semibold ml-1">
                          (Engine: {headerInfo.engine_no})
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    disabled={detailRows.length === 0 || loading}
                    onClick={() => setIsChartModalOpen(true)}
                    className="h-6 px-2 text-[11px] font-semibold bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white shadow-xs flex items-center gap-1 cursor-pointer shrink-0"
                    title="คลิกเพื่อเปิดกราฟวิเคราะห์สำหรับผู้บริหาร"
                  >
                    <BarChart3 className="w-3 h-3" />
                    <span>กราฟ</span>
                  </Button>
                  <span className="font-mono font-bold text-[11px] px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 shrink-0">
                    {currentTabConfig?.screenTitle || activeTab}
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

              {/* ── Scrollable Table Region ── */}
              <div
                tabIndex={0}
                role="region"
                aria-label={`ตารางข้อมูลสอบถามสินค้าคงคลัง ${activeTab}`}
                className="overflow-x-auto overflow-y-auto flex-1 min-h-0 focus:outline-none"
              >
                <Table containerClassName="overflow-visible" className="w-full">
                  <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-sm">
                    {/* F1: Search Name */}
                    {activeTab === "F1" && (
                      <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700">
                        <TableHead className="w-12 text-center">#</TableHead>
                        <TableHead className="min-w-[320px]">ชื่อสินค้า (Product Thai Name)</TableHead>
                        <TableHead className="w-28 text-right">อัตราแปลงหน่วย (Convt Qty)</TableHead>
                        <TableHead className="w-28 text-center">หน่วยนับ #1 (Unit #1)</TableHead>
                        <TableHead className="w-28 text-center">หน่วยนับ #2 (Unit #2)</TableHead>
                        <TableHead className="w-48">รหัสสินค้า (Product Code)</TableHead>
                      </TableRow>
                    )}

                    {/* F2: Item Cost & Price */}
                    {activeTab === "F2" && (
                      <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700">
                        <TableHead className="w-12 text-center">#</TableHead>
                        <TableHead className="w-40">รหัสสินค้า (Product Code)</TableHead>
                        <TableHead className="min-w-[260px]">ชื่อสินค้า (ไทย)</TableHead>
                        <TableHead className="w-36 text-right">ต้นทุนต่อหน่วย #1</TableHead>
                        <TableHead className="w-36 text-right">ต้นทุนต่อหน่วย #2</TableHead>
                        <TableHead className="w-36 text-right text-emerald-700">ราคาขายต่อหน่วย #1</TableHead>
                        <TableHead className="w-36 text-right text-emerald-700">ราคาขายต่อหน่วย #2</TableHead>
                      </TableRow>
                    )}

                    {/* F3: Frame & Engine Info */}
                    {activeTab === "F3" && (
                      <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700">
                        <TableHead className="w-12 text-center">#</TableHead>
                        <TableHead className="w-52">เลขคัสซี / ตัวถัง (Frame Code)</TableHead>
                        <TableHead className="w-44">เลขเครื่องยนต์ (Engine No.)</TableHead>
                        <TableHead className="min-w-[320px]">ชื่อลูกค้า (Customer Thai Name)</TableHead>
                      </TableRow>
                    )}

                    {/* F4: Stock By Product */}
                    {activeTab === "F4" && (
                      <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700">
                        <TableHead className="w-12 text-center">#</TableHead>
                        <TableHead className="w-36">รหัสสินค้า</TableHead>
                        <TableHead className="w-16 text-center">สี</TableHead>
                        <TableHead className="min-w-[190px]">เลขคัสซี / ตัวถัง</TableHead>
                        <TableHead className="w-36">เลขเครื่องยนต์</TableHead>
                        <TableHead className="w-24 text-center">คลังสินค้า</TableHead>
                        <TableHead className="w-24 text-right">คงเหลือ #1</TableHead>
                        <TableHead className="w-24 text-right">คงเหลือ #2</TableHead>
                        <TableHead className="w-36 text-right bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-300">
                          มูลค่าสินค้า
                        </TableHead>
                        <TableHead className="w-28 text-center">เลขที่ใบรับ</TableHead>
                        <TableHead className="w-28 text-center">วันที่รับเข้า</TableHead>
                      </TableRow>
                    )}

                    {/* F5: Stock By Warehouse */}
                    {activeTab === "F5" && (
                      <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700">
                        <TableHead className="w-12 text-center">#</TableHead>
                        <TableHead className="w-32">รหัสสินค้า</TableHead>
                        <TableHead className="w-16 text-center">สี</TableHead>
                        <TableHead className="min-w-[200px]">เลขคัสซี / ตัวถัง</TableHead>
                        <TableHead className="w-36">เลขเครื่องยนต์</TableHead>
                        <TableHead className="w-24 text-right">คงเหลือ #1</TableHead>
                        <TableHead className="w-24 text-right">คงเหลือ #2</TableHead>
                        <TableHead className="w-40 text-right bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-300">
                          มูลค่าทุนคงเหลือ
                        </TableHead>
                        <TableHead className="w-32 text-center">เลขที่ใบสั่งขาย</TableHead>
                      </TableRow>
                    )}

                    {/* F6: Stock By Frame No. */}
                    {activeTab === "F6" && (
                      <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700">
                        <TableHead className="w-12 text-center">#</TableHead>
                        <TableHead className="w-36">รหัสสินค้า / สี</TableHead>
                        <TableHead className="min-w-[260px]">ชื่อสินค้า</TableHead>
                        <TableHead className="w-24 text-center">คลังสินค้า</TableHead>
                        <TableHead className="w-24 text-right">คงเหลือ #1</TableHead>
                        <TableHead className="w-24 text-right">คงเหลือ #2</TableHead>
                        <TableHead className="w-40 text-right bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-300">
                          มูลค่าทุนคงเหลือ
                        </TableHead>
                      </TableRow>
                    )}

                    {/* F7: Stock By Product / Lot */}
                    {activeTab === "F7" && (
                      <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700">
                        <TableHead className="w-12 text-center">#</TableHead>
                        <TableHead className="w-16 text-center">บริษัท</TableHead>
                        <TableHead className="w-36">รหัสสินค้า / สี</TableHead>
                        <TableHead className="min-w-[190px]">เลขคัสซี / ตัวถัง</TableHead>
                        <TableHead className="w-24 text-center">คลังสินค้า</TableHead>
                        <TableHead className="w-24 text-center">เลขที่ Lot</TableHead>
                        <TableHead className="w-24 text-right">คงเหลือ #1</TableHead>
                        <TableHead className="w-24 text-right">คงเหลือ #2</TableHead>
                        <TableHead className="w-40 text-right bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-300">
                          มูลค่าทุนคงเหลือ
                        </TableHead>
                      </TableRow>
                    )}

                    {/* F8: Stock By Warehouse / Lot */}
                    {activeTab === "F8" && (
                      <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700">
                        <TableHead className="w-12 text-center">#</TableHead>
                        <TableHead className="w-36">รหัสสินค้า / สี</TableHead>
                        <TableHead className="min-w-[180px]">ชื่อสินค้า</TableHead>
                        <TableHead className="min-w-[180px]">เลขคัสซี / ตัวถัง</TableHead>
                        <TableHead className="w-24 text-center">เลขที่ Lot</TableHead>
                        <TableHead className="w-24 text-right">คงเหลือ #1</TableHead>
                        <TableHead className="w-24 text-right">คงเหลือ #2</TableHead>
                        <TableHead className="w-40 text-right bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-300">
                          มูลค่าทุนคงเหลือ
                        </TableHead>
                      </TableRow>
                    )}

                    {/* F9 & F10: Year Detail & Movement In Detail */}
                    {(activeTab === "F9" || activeTab === "F10") && (
                      <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700">
                        <TableHead className="w-12 text-center">#</TableHead>
                        <TableHead className="w-24 text-center">วันที่เอกสาร</TableHead>
                        <TableHead className="w-20 text-center">ประเภท</TableHead>
                        <TableHead className="w-24 text-center">เลขที่เอกสาร</TableHead>
                        <TableHead className="w-16 text-center">รหัส</TableHead>
                        <TableHead className="min-w-[180px]">ชื่อการเคลื่อนไหว</TableHead>
                        <TableHead className="min-w-[180px]">เลขคัสซี / เลขงาน</TableHead>
                        <TableHead className="w-20 text-center">จากคลัง</TableHead>
                        <TableHead className="w-20 text-center">ไปคลัง</TableHead>
                        <TableHead className="w-24 text-right">จำนวน #1</TableHead>
                        <TableHead className="w-20 text-right">จำนวน #2</TableHead>
                        <TableHead className="w-36 text-right bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-300">
                          มูลค่าทุน
                        </TableHead>
                      </TableRow>
                    )}

                    {/* F11: Movement In Summary */}
                    {activeTab === "F11" && (
                      <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700">
                        <TableHead className="w-12 text-center">#</TableHead>
                        <TableHead className="w-40">รหัสการเคลื่อนไหว</TableHead>
                        <TableHead className="min-w-[280px]">ประเภทการเคลื่อนไหว</TableHead>
                        <TableHead className="w-28 text-right">จำนวน #1</TableHead>
                        <TableHead className="w-28 text-right">จำนวน #2</TableHead>
                        <TableHead className="w-44 text-right bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-300">
                          มูลค่าทุน
                        </TableHead>
                      </TableRow>
                    )}
                  </TableHeader>

                  <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {loading ? (
                      <TableRow>
                        <TableCell colSpan={12} className="h-36 text-center text-slate-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                          กำลังดึงข้อมูลสืบค้นสินค้าคงคลัง...
                        </TableCell>
                      </TableRow>
                    ) : paginatedItems.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={12} className="h-32 text-center text-slate-400">
                          ไม่พบข้อมูลสินค้าคงคลังตามเงื่อนไขที่ระบุ
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedItems.map((r, idx) => {
                        const globalIdx = (page - 1) * PAGE_SIZE + idx + 1
                        const isSubtotal = r.row_type === "subtotal" || r.row_type === "balance_forward"
                        const isTotal = r.row_type === "total" || r.row_type === "balance_left"
                        const isReserved = Boolean(r.is_reserved)

                        return (
                          <TableRow
                            key={`row-${globalIdx}`}
                            onDoubleClick={() => {
                              if (isSubtotal || isTotal) return
                              if (activeTab === "F1" || activeTab === "F2") {
                                handleDrillDownProduct(r.item_code, r.thai_name, "F4")
                              } else if (activeTab === "F3") {
                                handleDrillDownChassis(r.frame_no, "F6")
                              } else {
                                setSelectedDetailRow(r)
                                setIsDetailModalOpen(true)
                              }
                            }}
                            title="ดับเบิลคลิกเพื่อดูรายละเอียด หรือคลิกลิงก์รหัสเพื่อเจาะลึกข้อมูล"
                            className={cn(
                              "h-8 divide-x divide-slate-200 dark:divide-slate-800 font-mono transition-colors cursor-pointer select-none",
                              isTotal
                                ? "bg-slate-100 dark:bg-slate-800 font-bold text-slate-900 dark:text-slate-100 border-t-2 border-slate-300"
                                : isSubtotal
                                  ? "bg-emerald-50/70 dark:bg-emerald-950/30 font-bold text-emerald-700 dark:text-emerald-400"
                                  : isReserved
                                    ? "bg-rose-50/60 dark:bg-rose-950/30 font-semibold text-rose-600 hover:bg-rose-100/60"
                                    : "bg-white dark:bg-slate-900 hover:bg-blue-50/60 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-200"
                            )}
                          >
                            <TableCell className="text-center text-slate-500 font-sans">
                              {isSubtotal || isTotal ? "" : globalIdx}
                            </TableCell>

                            {/* F1: Search Name */}
                            {activeTab === "F1" && (
                              <>
                                <TableCell className="font-sans font-medium text-slate-900 dark:text-slate-100">
                                  {r.thai_name || "-"}
                                </TableCell>
                                <TableCell className="text-right font-semibold">
                                  {Number(r.convt_qty || 1).toLocaleString()}
                                </TableCell>
                                <TableCell className="text-center font-sans">{r.unit_1 || "-"}</TableCell>
                                <TableCell className="text-center font-sans">{r.unit_2 || "-"}</TableCell>
                                <TableCell>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleDrillDownProduct(r.item_code, r.thai_name, "F4")
                                    }}
                                    className="font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                                    title="คลิกดูสต็อกตามรหัสสินค้านี้ (F4)"
                                  >
                                    {r.item_code}
                                  </button>
                                </TableCell>
                              </>
                            )}

                            {/* F2: Cost & Price */}
                            {activeTab === "F2" && (
                              <>
                                <TableCell>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleDrillDownProduct(r.item_code, r.thai_name, "F4")
                                    }}
                                    className="font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                                    title="คลิกดูสต็อกตามรหัสสินค้านี้ (F4)"
                                  >
                                    {r.item_code}
                                  </button>
                                </TableCell>
                                <TableCell className="font-sans font-medium text-slate-900 dark:text-slate-100 truncate max-w-[260px]">
                                  {r.thai_name || "-"}
                                </TableCell>
                                <TableCell className="text-right">{formatCurrency(r.unit_cost_1)}</TableCell>
                                <TableCell className="text-right text-slate-600">{formatCurrency(r.unit_cost_2)}</TableCell>
                                <TableCell className="text-right font-bold text-emerald-700">
                                  {formatCurrency(r.unit_price_1)}
                                </TableCell>
                                <TableCell className="text-right text-emerald-600">
                                  {formatCurrency(r.unit_price_2)}
                                </TableCell>
                              </>
                            )}

                            {/* F3: Frame & Engine */}
                            {activeTab === "F3" && (
                              <>
                                <TableCell>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleDrillDownChassis(r.frame_no, "F6")
                                    }}
                                    className="font-bold text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                                    title="คลิกดูสต็อกตามเลขคัสซีนี้ (F6)"
                                  >
                                    {r.frame_no}
                                  </button>
                                </TableCell>
                                <TableCell className="font-bold text-emerald-700">{r.engine_no || "-"}</TableCell>
                                <TableCell className="font-sans font-medium text-slate-900 dark:text-slate-100">
                                  {r.customer_name || "-"}
                                </TableCell>
                              </>
                            )}

                            {/* F4: Stock By Product */}
                            {activeTab === "F4" && (
                              <>
                                <TableCell>
                                  {r.item_code ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleDrillDownProduct(r.item_code, r.item_name, "F10", r.warehouse)
                                      }}
                                      className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                                      title="คลิกดูเคลื่อนไหวละเอียดของสินค้านี้ (F10)"
                                    >
                                      {r.item_code}
                                    </button>
                                  ) : (
                                    ""
                                  )}
                                </TableCell>
                                <TableCell className="text-center">{r.color_code}</TableCell>
                                <TableCell className={cn(isSubtotal && "text-emerald-700 pl-4")}>
                                  {r.chassis_no && !r.chassis_no.startsWith("**") ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleDrillDownChassis(r.chassis_no, "F4")
                                      }}
                                      className="font-bold text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                                      title="คลิกกรองข้อมูลตามเลขคัสซีนี้"
                                    >
                                      {r.chassis_no}
                                    </button>
                                  ) : (
                                    <span className="font-bold">{r.chassis_no}</span>
                                  )}
                                </TableCell>
                                <TableCell>{r.engine_no}</TableCell>
                                <TableCell className="text-center">
                                  {r.warehouse ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleDrillDownWarehouse(r.warehouse, r.warehouse_name, "F4")
                                      }}
                                      className="font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                                      title={`คลิกกรองข้อมูลเฉพาะคลัง ${r.warehouse} (${r.warehouse_name || ""})`}
                                    >
                                      {r.warehouse}
                                    </button>
                                  ) : (
                                    ""
                                  )}
                                </TableCell>
                                <TableCell className="text-right font-bold">
                                  {r.qty1 ? Number(r.qty1).toLocaleString() : ""}
                                </TableCell>
                                <TableCell className="text-right">
                                  {r.qty2 ? Number(r.qty2).toLocaleString() : ""}
                                </TableCell>
                                <TableCell className="text-right font-bold bg-emerald-50/40 dark:bg-emerald-950/20">
                                  {formatSignedCost(r.cost_amount)}
                                </TableCell>
                                <TableCell className="text-center font-bold text-blue-700 dark:text-blue-400">
                                  {isSubtotal || isTotal ? "" : r.receipt_no || "-"}
                                </TableCell>
                                <TableCell className="text-center">
                                  {isSubtotal || isTotal ? "" : r.receive_date}
                                </TableCell>
                              </>
                            )}

                            {/* F5: Stock By Warehouse */}
                            {activeTab === "F5" && (
                              <>
                                <TableCell>
                                  {r.item_code ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleDrillDownProduct(r.item_code, r.item_name, "F4")
                                      }}
                                      className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                                      title="คลิกดูสต็อกตามรหัสสินค้านี้ (F4)"
                                    >
                                      {r.item_code}
                                    </button>
                                  ) : (
                                    ""
                                  )}
                                </TableCell>
                                <TableCell className="text-center">{r.color_code}</TableCell>
                                <TableCell className={cn(isSubtotal && "text-emerald-700 pl-4")}>
                                  {r.chassis_no && !r.chassis_no.startsWith("**") ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleDrillDownChassis(r.chassis_no, "F6")
                                      }}
                                      className="font-bold text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                                      title="คลิกดูสต็อกตามเลขคัสซีนี้ (F6)"
                                    >
                                      {r.chassis_no}
                                    </button>
                                  ) : (
                                    <span className="font-bold">{r.chassis_no}</span>
                                  )}
                                </TableCell>
                                <TableCell>{r.engine_no}</TableCell>
                                <TableCell className="text-right font-bold">
                                  {r.qty1 ? Number(r.qty1).toLocaleString() : ""}
                                </TableCell>
                                <TableCell className="text-right">
                                  {r.qty2 ? Number(r.qty2).toLocaleString() : ""}
                                </TableCell>
                                <TableCell className="text-right font-bold bg-emerald-50/40 dark:bg-emerald-950/20">
                                  {formatSignedCost(r.cost_amount)}
                                </TableCell>
                                <TableCell className="text-center font-bold">{r.order_no}</TableCell>
                              </>
                            )}

                            {/* F6: Stock By Frame No. */}
                            {activeTab === "F6" && (
                              <>
                                <TableCell>
                                  {r.item_code ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleDrillDownProduct(r.item_code, r.item_name, "F4")
                                      }}
                                      className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                                      title="คลิกดูสต็อกตามรหัสสินค้านี้ (F4)"
                                    >
                                      {`${r.item_code} ${r.color_code || ""}`.trim()}
                                    </button>
                                  ) : (
                                    ""
                                  )}
                                </TableCell>
                                <TableCell className="font-sans font-medium">{r.item_name}</TableCell>
                                <TableCell className="text-center">
                                  {r.warehouse ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleDrillDownWarehouse(r.warehouse, r.warehouse_name, "F5")
                                      }}
                                      className="font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                                      title="คลิกดูสต็อกตามคลังสินค้านี้ (F5)"
                                    >
                                      {r.warehouse}
                                    </button>
                                  ) : (
                                    ""
                                  )}
                                </TableCell>
                                <TableCell className="text-right font-bold">
                                  {r.qty1 ? Number(r.qty1).toLocaleString() : ""}
                                </TableCell>
                                <TableCell className="text-right">
                                  {r.qty2 ? Number(r.qty2).toLocaleString() : ""}
                                </TableCell>
                                <TableCell className="text-right font-bold bg-emerald-50/40 dark:bg-emerald-950/20">
                                  {formatSignedCost(r.cost_amount)}
                                </TableCell>
                              </>
                            )}

                            {/* F7: Stock By Product / Lot */}
                            {activeTab === "F7" && (
                              <>
                                <TableCell className="text-center">{r.company_code}</TableCell>
                                <TableCell className="font-bold">
                                  {r.item_code === "**"
                                    ? "**"
                                    : `${r.item_class || ""} ${r.item_code || ""} ${r.color_code || ""}`.trim()}
                                </TableCell>
                                <TableCell className="font-bold">{r.chassis_no}</TableCell>
                                <TableCell className="text-center">
                                  {r.warehouse ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleDrillDownWarehouse(r.warehouse, r.warehouse_name, "F8")
                                      }}
                                      className="font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                                      title="คลิกดูสต็อกตามคลัง/Lot (F8)"
                                    >
                                      {r.warehouse}
                                    </button>
                                  ) : (
                                    ""
                                  )}
                                </TableCell>
                                <TableCell className="text-center font-bold text-amber-700">
                                  {r.lot_no !== "" ? r.lot_no : ""}
                                </TableCell>
                                <TableCell className="text-right font-bold">
                                  {r.qty1 ? Number(r.qty1).toLocaleString() : ""}
                                </TableCell>
                                <TableCell className="text-right">
                                  {r.qty2 ? Number(r.qty2).toLocaleString() : ""}
                                </TableCell>
                                <TableCell className="text-right font-bold bg-emerald-50/40 dark:bg-emerald-950/20">
                                  {formatSignedCost(r.cost_amount)}
                                </TableCell>
                              </>
                            )}

                            {/* F8: Stock By Warehouse / Lot */}
                            {activeTab === "F8" && (
                              <>
                                <TableCell>
                                  {r.item_code ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleDrillDownProduct(r.item_code, r.item_name, "F7")
                                      }}
                                      className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                                      title="คลิกดูสต็อกตามสินค้า/Lot (F7)"
                                    >
                                      {`${r.item_code} ${r.color_code || ""}`.trim()}
                                    </button>
                                  ) : (
                                    ""
                                  )}
                                </TableCell>
                                <TableCell className="font-sans font-medium">{r.item_name}</TableCell>
                                <TableCell className="font-bold">{r.chassis_no}</TableCell>
                                <TableCell className="text-center font-bold text-amber-700">
                                  {r.lot_no !== "" ? r.lot_no : ""}
                                </TableCell>
                                <TableCell className="text-right font-bold">
                                  {r.qty1 ? Number(r.qty1).toLocaleString() : ""}
                                </TableCell>
                                <TableCell className="text-right">
                                  {r.qty2 ? Number(r.qty2).toLocaleString() : ""}
                                </TableCell>
                                <TableCell className="text-right font-bold bg-emerald-50/40 dark:bg-emerald-950/20">
                                  {formatSignedCost(r.cost_amount)}
                                </TableCell>
                              </>
                            )}

                            {/* F9 & F10: Year Detail & Movement In Detail */}
                            {(activeTab === "F9" || activeTab === "F10") && (
                              <>
                                <TableCell className="text-center">{r.doc_date}</TableCell>
                                <TableCell className="text-center font-bold text-blue-700">{r.doc_code}</TableCell>
                                <TableCell className="text-center">
                                  {r.doc_no ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        setSelectedDetailRow(r)
                                        setIsDetailModalOpen(true)
                                      }}
                                      className="font-bold text-blue-700 dark:text-blue-400 underline hover:text-blue-900 cursor-pointer"
                                      title="คลิกดูรายละเอียดเอกสาร"
                                    >
                                      {r.doc_no}
                                    </button>
                                  ) : (
                                    ""
                                  )}
                                </TableCell>
                                <TableCell className="text-center font-bold">{r.mov_code}</TableCell>
                                <TableCell className="font-sans font-semibold">{r.mov_name}</TableCell>
                                <TableCell>
                                  {r.chassis_no ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleDrillDownChassis(r.chassis_no, "F6")
                                      }}
                                      className="font-bold text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                                      title="คลิกดูสต็อกตามเลขคัสซีนี้ (F6)"
                                    >
                                      {r.chassis_no}
                                    </button>
                                  ) : (
                                    ""
                                  )}
                                </TableCell>
                                <TableCell className="text-center">{r.from_wh}</TableCell>
                                <TableCell className="text-center">{r.to_wh}</TableCell>
                                <TableCell className="text-right font-bold">
                                  {r.qty1 !== undefined && r.qty1 !== 0
                                    ? Number(r.qty1).toLocaleString()
                                    : isSubtotal || isTotal
                                      ? "0"
                                      : ""}
                                </TableCell>
                                <TableCell className="text-right">
                                  {r.qty2 ? Number(r.qty2).toLocaleString() : ""}
                                </TableCell>
                                <TableCell className="text-right font-bold bg-emerald-50/40 dark:bg-emerald-950/20">
                                  {formatSignedCost(r.cost_amount)}
                                </TableCell>
                              </>
                            )}

                            {/* F11: Movement In Summary */}
                            {activeTab === "F11" && (
                              <>
                                <TableCell className="font-bold text-blue-700">
                                  {r.mov_code ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        pushCurrentToHistory()
                                        setActiveTab("F10")
                                        setPage(1)
                                        fetchInquiryData("F10")
                                      }}
                                      className="hover:underline cursor-pointer"
                                      title="คลิกดูรายการเคลื่อนไหวละเอียด (F10)"
                                    >
                                      {r.mov_code}
                                    </button>
                                  ) : (
                                    ""
                                  )}
                                </TableCell>
                                <TableCell className="font-sans font-semibold">{r.mov_name}</TableCell>
                                <TableCell className="text-right font-bold">
                                  {r.qty1 !== undefined ? Number(r.qty1).toLocaleString() : "0"}
                                </TableCell>
                                <TableCell className="text-right">
                                  {r.qty2 ? Number(r.qty2).toLocaleString() : ""}
                                </TableCell>
                                <TableCell
                                  className={cn(
                                    "text-right font-bold bg-emerald-50/40 dark:bg-emerald-950/20",
                                    Number(r.cost_amount) < 0 && "text-rose-700"
                                  )}
                                >
                                  {formatSignedCost(r.cost_amount)}
                                </TableCell>
                              </>
                            )}
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>

                  {detailRows.length > 0 && !["F1", "F2", "F3"].includes(activeTab) && (
                    <TableFooter className="sticky bottom-0 z-20 shadow-md">
                      <TableRow className="divide-x divide-slate-200 dark:divide-slate-700 bg-slate-100 dark:bg-slate-800 font-mono font-bold text-xs">
                        <TableCell
                          colSpan={
                            activeTab === "F4"
                              ? 6
                              : activeTab === "F5"
                                ? 5
                                : activeTab === "F6"
                                  ? 4
                                  : activeTab === "F7"
                                    ? 6
                                    : activeTab === "F8"
                                      ? 5
                                      : activeTab === "F9" || activeTab === "F10"
                                        ? 9
                                        : 3
                          }
                          className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right pr-4 font-sans text-slate-700 dark:text-slate-300"
                        >
                          รวมสุทธิ (Total):
                        </TableCell>
                        <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-blue-700 dark:text-blue-400">
                          {totalUnits.toLocaleString()}
                        </TableCell>
                        <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-slate-600">
                          {Number(summaryInfo.total_qty2 || 0).toLocaleString()}
                        </TableCell>
                        <TableCell className="sticky bottom-0 z-20 bg-emerald-50 dark:bg-emerald-950/60 border-t-2 border-slate-300 dark:border-slate-700 text-right text-emerald-700 dark:text-emerald-400">
                          {formatSignedCost(totalAmount)}
                        </TableCell>
                        {activeTab === "F4" && (
                          <TableCell
                            colSpan={2}
                            className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700"
                          />
                        )}
                        {activeTab === "F5" && (
                          <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700" />
                        )}
                      </TableRow>
                    </TableFooter>
                  )}
                </Table>
              </div>

              {/* ── 5. Bottom Pagination Bar (Exact PAQ110C Style) ── */}
              <div className="px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
                <div className="flex items-center gap-3">
                  <span className="text-slate-500">
                    แสดง {items.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง{" "}
                    {Math.min(page * PAGE_SIZE, items.length)} จากทั้งหมด {items.length} รายการ (แสดงหน้าละ{" "}
                    {PAGE_SIZE} แถว)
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

      {/* ── Modal F5: ค้นหาคลังสินค้า (Warehouse Lookup) ── */}
      <Dialog open={isWarehouseModalOpen} onOpenChange={setIsWarehouseModalOpen}>
        <DialogContent className="max-w-2xl bg-white dark:bg-slate-900 border border-slate-300 text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Building2 className="w-5 h-5 text-blue-600" />
              <span>ค้นหาข้อมูลคลังสินค้า (Warehouse Lookup)</span>
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3 text-xs my-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  autoFocus
                  value={warehouseLookupQuery}
                  onChange={(e) => setWarehouseLookupQuery(e.target.value)}
                  className="pl-8 text-xs h-8 bg-white"
                />
              </div>
            </div>

            <div className="border border-slate-200 rounded max-h-72 overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-100 text-[11px] sticky top-0 z-10">
                  <TableRow>
                    <TableHead className="w-28 text-center">รหัสคลังสินค้า</TableHead>
                    <TableHead>คำอธิบายภาษาไทย</TableHead>
                    <TableHead>คำอธิบายภาษาอังกฤษ</TableHead>
                    <TableHead className="w-20 text-center">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredWarehouseModalList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-slate-500">
                        ไม่พบข้อมูลคลังสินค้า
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredWarehouseModalList.map((w) => (
                      <TableRow
                        key={w.code}
                        onDoubleClick={() => handleSelectWarehouseFromModal(w)}
                        className="cursor-pointer hover:bg-blue-50/70"
                      >
                        <TableCell className="text-center font-mono font-bold text-blue-700">
                          {w.code}
                        </TableCell>
                        <TableCell className="font-medium">{w.name}</TableCell>
                        <TableCell className="text-slate-600 dark:text-slate-400">{w.eng_name || "-"}</TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            onClick={() => handleSelectWarehouseFromModal(w)}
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
            <Button variant="outline" size="sm" onClick={() => setIsWarehouseModalOpen(false)} className="text-xs">
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Modal F2: ค้นหารหัสและชื่อสินค้า (Product Lookup) ── */}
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
                    <TableHead>ชื่อสินค้า (ไทย)</TableHead>
                    <TableHead className="w-24 text-center">หน่วยนับ #1</TableHead>
                    <TableHead className="w-24 text-center">หน่วยนับ #2</TableHead>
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
                        <TableCell className="font-medium">{p.thai_name}</TableCell>
                        <TableCell className="text-center">{p.unit_1 || "-"}</TableCell>
                        <TableCell className="text-center">{p.unit_2 || "-"}</TableCell>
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

      {/* ── Modal F3: ค้นหาเลขคัสซี / ตัวถัง (Chassis Lookup) ── */}
      <Dialog open={isChassisModalOpen} onOpenChange={setIsChassisModalOpen}>
        <DialogContent className="max-w-2xl bg-white dark:bg-slate-900 border border-slate-300 text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Car className="w-5 h-5 text-indigo-600" />
              <span>ค้นหาเลขคัสซีและเครื่องยนต์</span>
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
                    <TableHead className="w-48">เลขคัสซี / ตัวถัง</TableHead>
                    <TableHead className="w-36">เลขเครื่องยนต์</TableHead>
                    <TableHead>ชื่อลูกค้า / รุ่นรถ</TableHead>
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
                    chassisLookupList.map((c, i) => (
                      <TableRow
                        key={`${c.frame_no}-${i}`}
                        onDoubleClick={() => handleSelectChassisFromModal(c)}
                        className="cursor-pointer hover:bg-indigo-50/70"
                      >
                        <TableCell className="font-mono font-bold text-indigo-700">{c.frame_no}</TableCell>
                        <TableCell className="font-mono text-emerald-700 font-semibold">{c.engine_no || "-"}</TableCell>
                        <TableCell className="font-medium">{c.customer_name || c.model_desc || "-"}</TableCell>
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

      {/* ── Modal: รายละเอียดรายการสต็อก / เคลื่อนไหวสินค้า ── */}
      <Dialog open={isDetailModalOpen} onOpenChange={setIsDetailModalOpen}>
        <DialogContent className="max-w-xl bg-white dark:bg-slate-900 border border-slate-300 text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Receipt className="w-5 h-5 text-blue-600" />
              <span>รายละเอียดข้อมูลสินค้าคงคลัง / การเคลื่อนไหว</span>
            </DialogTitle>
          </DialogHeader>
          {selectedDetailRow && (
            <div className="grid grid-cols-2 gap-2.5 text-xs bg-slate-50 p-3 rounded border border-slate-200">
              <div>
                <span className="text-slate-500">รหัสสินค้า:</span>{" "}
                <strong className="font-mono text-emerald-700">
                  {selectedDetailRow.item_code || criteriaProductCode || headerInfo.item_code || "-"}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">ชื่อสินค้า:</span>{" "}
                <strong className="text-slate-900">
                  {selectedDetailRow.item_name || criteriaProductName || headerInfo.item_name || "-"}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">คลังสินค้า:</span>{" "}
                <strong className="font-mono text-blue-700">
                  {selectedDetailRow.warehouse || selectedDetailRow.to_wh || selectedDetailRow.from_wh || criteriaWarehouseCode || "-"}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">เลขคัสซี / ตัวถัง:</span>{" "}
                <strong className="font-mono text-indigo-700">
                  {selectedDetailRow.chassis_no || selectedDetailRow.frame_no || "-"}
                </strong>
              </div>
              {selectedDetailRow.doc_no && (
                <>
                  <div>
                    <span className="text-slate-500">เลขที่เอกสาร:</span>{" "}
                    <strong className="font-mono text-slate-900">
                      {selectedDetailRow.doc_code} / {selectedDetailRow.doc_no}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">วันที่เอกสาร:</span>{" "}
                    <strong className="font-mono text-slate-900">{selectedDetailRow.doc_date || "-"}</strong>
                  </div>
                </>
              )}
              {(selectedDetailRow.receipt_no || selectedDetailRow.receive_date || selectedDetailRow.tax_invoice_no) && (
                <>
                  <div>
                    <span className="text-slate-500">เลขที่ใบรับ:</span>{" "}
                    <strong className="font-mono text-blue-700">{selectedDetailRow.receipt_no || "-"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">วันที่รับเข้า:</span>{" "}
                    <strong className="font-mono text-slate-900">{selectedDetailRow.receive_date || "-"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">ใบกำกับภาษี:</span>{" "}
                    <strong className="font-mono text-slate-900">{selectedDetailRow.tax_invoice_no || "-"}</strong>
                  </div>
                </>
              )}
              <div>
                <span className="text-slate-500">จำนวน (#1 / #2):</span>{" "}
                <strong className="font-mono text-blue-700">
                  {Number(selectedDetailRow.qty1 || 0).toLocaleString()} /{" "}
                  {Number(selectedDetailRow.qty2 || 0).toLocaleString()}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">มูลค่าต้นทุน:</span>{" "}
                <strong className="font-mono text-rose-700">
                  {formatSignedCost(selectedDetailRow.cost_amount)} บาท
                </strong>
              </div>
            </div>
          )}
          <DialogFooter className="flex items-center justify-between sm:justify-between">
            <div className="flex items-center gap-1.5">
              {(selectedDetailRow?.item_code || criteriaProductCode) && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setIsDetailModalOpen(false)
                    handleDrillDownProduct(
                      selectedDetailRow.item_code || criteriaProductCode,
                      selectedDetailRow.item_name || criteriaProductName,
                      "F10",
                      selectedDetailRow.warehouse || criteriaWarehouseCode
                    )
                  }}
                  className="text-xs h-7 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                >
                  ดูเคลื่อนไหวสินค้านี้ (F10)
                </Button>
              )}
              {(selectedDetailRow?.chassis_no || selectedDetailRow?.frame_no) && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setIsDetailModalOpen(false)
                    handleDrillDownChassis(selectedDetailRow.chassis_no || selectedDetailRow.frame_no, "F6")
                  }}
                  className="text-xs h-7 text-indigo-700 border-indigo-200 hover:bg-indigo-50"
                >
                  ดูสต็อกคัสซีนี้ (F6)
                </Button>
              )}
            </div>
            <Button variant="outline" size="sm" onClick={() => setIsDetailModalOpen(false)} className="text-xs h-7">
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
                    บริษัท {filterCompany} · สาขา {filterBranch}
                    {criteriaWarehouseCode ? ` · คลัง ${criteriaWarehouseCode} ${criteriaWarehouseName}` : ""}
                    {criteriaProductCode ? ` · สินค้า ${criteriaProductCode} ${criteriaProductName}` : ""}
                  </p>
                </div>
              </div>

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
                  จำนวนหน่วย (Qty)
                </button>
              </div>
            </div>
          </DialogHeader>

          {/* 1. 4 Executive KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {executiveChartData.kpis.map((kpi, idx) => (
              <div
                key={idx}
                className={cn("rounded-xl border px-3 py-2 flex flex-col justify-between shadow-2xs", kpi.accent)}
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

          {/* 2. Main Chart (Left 65%) + Donut Breakdown Chart (Right 35%) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-8 bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    จัดอันดับสูงสุด 10 อันดับแรก (Top 10 Leaderboard)
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {executiveChartData.rankBars.map((row, idx) => {
                    const pctWidth = Math.max(4, Math.round((row.primaryVal / executiveChartData.maxVal) * 100))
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
                                ? row.primaryVal.toLocaleString("en-US")
                                : formatCurrency(row.primaryVal)}
                            </span>
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1 py-0 bg-blue-50 text-blue-700 border-blue-200"
                            >
                              {row.sharePct.toFixed(1)}%
                            </Badge>
                          </div>
                        </div>

                        <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            style={{ width: `${pctWidth}%` }}
                            className="h-full rounded-full bg-gradient-to-r from-blue-600 to-indigo-500 transition-all"
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col justify-between">
              <div>
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                  {executiveChartData.donutTitle}
                </h3>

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
