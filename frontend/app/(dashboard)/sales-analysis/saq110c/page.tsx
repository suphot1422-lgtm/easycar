"use client"

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react"
import { useRouter } from "next/navigation"
import {
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  BarChart3,
  Layers,
  ArrowLeft,
  BookOpen,
  AlertCircle,
} from "lucide-react"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import {
  SaqFKeyType,
  LookupOption,
  CustomerLookupItem,
  ProductLookupItem,
  SerialLookupItem,
  NavSnapshot,
  PRIMARY_FKEY_TABS,
  SECONDARY_FKEY_TABS,
  ALL_FKEY_TABS,
} from "./types"
import { Saq110DetailTables } from "./Saq110DetailTables"
import { Saq110SummaryTables } from "./Saq110SummaryTables"
import { Saq110ProductCostTables } from "./Saq110ProductCostTables"
import { Saq110YoySummaryTable } from "./Saq110YoySummaryTable"
import { Saq110Modals } from "./Saq110Modals"
import { Saq110ChartModal } from "./Saq110ChartModal"

const PAGE_SIZE = 10

export default function SAQ110CPage() {
  const router = useRouter()

  const [activeTab, setActiveTab] = useState<SaqFKeyType | null>(null)
  const [navHistory, setNavHistory] = useState<NavSnapshot[]>([])
  const [highlightedRowKey, setHighlightedRowKey] = useState<string | null>(null)
  const previousTab: SaqFKeyType | null =
    navHistory.length > 0 ? navHistory[navHistory.length - 1].tab : null
  const preservedPageRef = useRef<number | null>(null)

  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
  ])
  const [branches, setBranches] = useState<LookupOption[]>([
    { code: "00", name: "สำนักงานใหญ่", company_code: "99" },
    { code: "01", name: "สาขาปลวกแดง", company_code: "99" },
  ])
  const [departments, setDepartments] = useState<LookupOption[]>([])
  const [docTypes, setDocTypes] = useState<LookupOption[]>([
    { code: "112", name: "ขายสินค้าทั่วไป" },
    { code: "115", name: "ขายรถยนต์" },
    { code: "131", name: "เพิ่มหนี้ลูกหนี้" },
    { code: "151", name: "ลดหนี้/รับคืนสินค้า" },
    { code: "171", name: "รายได้อื่น/บริการ" },
    { code: "902", name: "ปรับปรุงลดหนี้" },
  ])

  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterDept, setFilterDept] = useState("ALL")
  const [filterDocCode, setFilterDocCode] = useState("ALL")
  const [filterDateFrom, setFilterDateFrom] = useState(() => {
    const d = new Date()
    return `01/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getFullYear()).slice(-2)}`
  })
  const [filterDateTo, setFilterDateTo] = useState(() => {
    const d = new Date()
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getFullYear()).slice(-2)}`
  })
  const [criteriaMonthYear, setCriteriaMonthYear] = useState(() => {
    const d = new Date()
    return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getFullYear()).slice(-2)}`
  })
  const [filterDocNo, setFilterDocNo] = useState("")
  const [criteriaCustomerCode, setCriteriaCustomerCode] = useState("")
  const [criteriaCustomerName, setCriteriaCustomerName] = useState("")
  const [criteriaProductCode, setCriteriaProductCode] = useState("")
  const [criteriaProductName, setCriteriaProductName] = useState("")
  const [criteriaFrame, setCriteriaFrame] = useState("")

  const [loading, setLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<"customer" | "product" | "serial" | null>(null)
  const serialInputRef = useRef<HTMLInputElement | null>(null)
  const triggerF13MissingFrameError = useCallback(() => {
    setFormError("กรุณาระบุเลขที่งาน/ตัวถังก่อนดูต้นทุนสินค้า (F13)")
    setErrorField("serial")
    requestAnimationFrame(() => serialInputRef.current?.focus())
  }, [])
  const [items, setItems] = useState<any[]>([])
  const [summaryMeta, setSummaryMeta] = useState<Record<string, any>>({})
  const [page, setPage] = useState(1)

  const [isCustModalOpen, setIsCustModalOpen] = useState(false)
  const [custQuery, setCustQuery] = useState("")
  const [custGroup, setCustGroup] = useState<"ALL" | "1" | "2">("ALL")
  const [custList, setCustList] = useState<CustomerLookupItem[]>([])
  const [loadingCust, setLoadingCust] = useState(false)

  const [isProdModalOpen, setIsProdModalOpen] = useState(false)
  const [prodQuery, setProdQuery] = useState("")
  const [prodList, setProdList] = useState<ProductLookupItem[]>([])
  const [loadingProd, setLoadingProd] = useState(false)

  const [isSerialModalOpen, setIsSerialModalOpen] = useState(false)
  const [serialQuery, setSerialQuery] = useState("")
  const [serialList, setSerialList] = useState<SerialLookupItem[]>([])
  const [loadingSerial, setLoadingSerial] = useState(false)

  const [selectedDetailDoc, setSelectedDetailDoc] = useState<any | null>(null)
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false)
  const [isChartModalOpen, setIsChartModalOpen] = useState(false)

  const custReqIdRef = useRef(0)
  const prodReqIdRef = useRef(0)
  const serialReqIdRef = useRef(0)
  const lastSearchedCustRef = useRef("")
  const lastSearchedProdRef = useRef("")
  const lastSearchedFrameRef = useRef("")
  const lastSearchedDocNoRef = useRef("")

  const filteredBranches = useMemo(() => {
    if (!filterCompany || filterCompany === "ALL") return branches
    const matched = branches.filter((b) => !b.company_code || b.company_code === filterCompany)
    return matched.length > 0 ? matched : branches
  }, [branches, filterCompany])

  useEffect(() => {
    fetch("/api/v1/sal/saq110/lookups")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return
        if (data.companies?.length) setCompanies(data.companies)
        if (data.branches?.length) setBranches(data.branches)
        if (data.departments?.length) setDepartments(data.departments)
        if (data.doc_types?.length) setDocTypes(data.doc_types)
      })
      .catch(() => { })
  }, [])

  const fetchInquiryData = useCallback(
    async (
      overrideTab?: SaqFKeyType | null,
      overrides?: {
        customerCode?: string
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
      const serCheck = overrides?.frameNo ?? criteriaFrame
      if (targetTab === "F13" && !serCheck.trim()) {
        triggerF13MissingFrameError()
        setItems([])
        setSummaryMeta({})
        setPage(1)
        return
      }
      const pageToUse =
        typeof targetPage === "number"
          ? targetPage
          : preservedPageRef.current !== null
            ? preservedPageRef.current
            : 1
      preservedPageRef.current = null
      setLoading(true)
      setFormError(null)
      setErrorField(null)
      try {
        const q = new URLSearchParams()
        q.set("tab", targetTab)
        const cmp = overrides?.companyCode ?? filterCompany
        const brn = overrides?.branchCode ?? filterBranch
        const dep = overrides?.deptCode ?? filterDept
        const dcd = overrides?.docCode ?? filterDocCode
        const dFrom = overrides?.dateFrom ?? filterDateFrom
        const dTo = overrides?.dateTo ?? filterDateTo
        const my = overrides?.monthYear ?? criteriaMonthYear
        const cno = overrides?.customerCode ?? criteriaCustomerCode
        const prd = overrides?.productCode ?? criteriaProductCode
        const ser = overrides?.frameNo ?? criteriaFrame
        const dno = overrides?.docNo ?? filterDocNo

        if (cmp && cmp !== "ALL") q.set("company_code", cmp)
        if (brn && brn !== "ALL") q.set("branch_code", brn)
        if (dep && dep !== "ALL") q.set("dept_code", dep)
        if (dcd && dcd !== "ALL") q.set("doc_code", dcd)
        if (dFrom.trim()) q.set("from_date", dFrom.trim())
        if (dTo.trim()) q.set("to_date", dTo.trim())
        if (my.trim()) q.set("month_year", my.trim())
        if (cno.trim()) q.set("customer_code", cno.trim())
        if (prd.trim()) q.set("product_code", prd.trim())
        if (ser.trim()) q.set("frame_no", ser.trim())
        if (dno.trim()) q.set("doc_no", dno.trim())
        q.set("limit", "1000")

        const res = await fetch(`/api/v1/sal/saq110?${q.toString()}`)
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}))
          setFormError(errData.detail || "ไม่สามารถดึงข้อมูลวิเคราะห์ขายได้ กรุณาตรวจสอบเงื่อนไขอีกครั้ง")
          setItems([])
          setSummaryMeta({})
          return
        }
        const data = await res.json()
        setItems(data.items || [])
        const { items: _omit, ...meta } = data
        setSummaryMeta(meta)
        setPage(pageToUse)
      } catch {
        setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อระบบฐานข้อมูล กรุณาลองใหม่อีกครั้ง")
        setItems([])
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
      criteriaCustomerCode,
      criteriaProductCode,
      criteriaFrame,
      filterDocNo,
      triggerF13MissingFrameError,
    ]
  )

  const captureSnapshot = useCallback((selectedRowKey?: string): NavSnapshot | null => {
    if (!activeTab) return null
    setHighlightedRowKey(null)
    return {
      tab: activeTab,
      page,
      criteriaCustomerCode,
      criteriaCustomerName,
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
  }, [
    activeTab, page, criteriaCustomerCode, criteriaCustomerName, criteriaProductCode,
    criteriaProductName, criteriaFrame, criteriaMonthYear, filterDocNo, filterCompany,
    filterBranch, filterDept, filterDocCode, filterDateFrom, filterDateTo, items, summaryMeta,
  ])

  const handleSelectRibbonTab = useCallback(
    (nextTab: SaqFKeyType) => {
      if (nextTab === "F13" && !criteriaFrame.trim()) {
        triggerF13MissingFrameError()
        return
      }
      setFormError(null)
      setErrorField(null)
      setHighlightedRowKey(null)
      setNavHistory([])
      const overrides: { customerCode?: string; productCode?: string; frameNo?: string } = {}
      if (nextTab === "F7" || nextTab === "F9") {
        setCriteriaProductCode("")
        setCriteriaProductName("")
        setCriteriaFrame("")
        lastSearchedProdRef.current = ""
        lastSearchedFrameRef.current = ""
        overrides.productCode = ""
        overrides.frameNo = ""
      } else if (nextTab === "F11") {
        setCriteriaCustomerCode("")
        setCriteriaCustomerName("")
        setCriteriaFrame("")
        lastSearchedCustRef.current = ""
        lastSearchedFrameRef.current = ""
        overrides.customerCode = ""
        overrides.frameNo = ""
      } else if (nextTab === "F10" || nextTab === "F13") {
        setCriteriaCustomerCode("")
        setCriteriaCustomerName("")
        setCriteriaProductCode("")
        setCriteriaProductName("")
        lastSearchedCustRef.current = ""
        lastSearchedProdRef.current = ""
        overrides.customerCode = ""
        overrides.productCode = ""
      }
      setActiveTab(nextTab)
      fetchInquiryData(nextTab, Object.keys(overrides).length > 0 ? overrides : undefined, 1)
    },
    [criteriaFrame, triggerF13MissingFrameError, fetchInquiryData]
  )

  const handleBackToPreviousTab = useCallback(() => {
    if (navHistory.length === 0) {
      router.push("/sales-analysis")
      return
    }
    const snap = navHistory[navHistory.length - 1]
    setNavHistory((prev) => prev.slice(0, -1))
    setCriteriaCustomerCode(snap.criteriaCustomerCode)
    setCriteriaCustomerName(snap.criteriaCustomerName)
    setCriteriaProductCode(snap.criteriaProductCode)
    setCriteriaProductName(snap.criteriaProductName)
    setCriteriaFrame(snap.criteriaFrame)
    setCriteriaMonthYear(snap.criteriaMonthYear)
    setFilterDocNo(snap.filterDocNo)
    lastSearchedCustRef.current = snap.criteriaCustomerCode.trim().toUpperCase()
    lastSearchedProdRef.current = snap.criteriaProductCode.trim().toUpperCase()
    lastSearchedFrameRef.current = snap.criteriaFrame.trim().toUpperCase()
    lastSearchedDocNoRef.current = snap.filterDocNo.trim()
    setFilterCompany(snap.filterCompany)
    setFilterBranch(snap.filterBranch)
    setFilterDept(snap.filterDept)
    setFilterDocCode(snap.filterDocCode)
    setFilterDateFrom(snap.filterDateFrom)
    setFilterDateTo(snap.filterDateTo)
    setActiveTab(snap.tab)
    setItems(snap.items)
    setSummaryMeta(snap.summaryMeta)
    setPage(snap.page)
    setHighlightedRowKey(snap.selectedRowKey || null)
  }, [navHistory, router])

  const handleDrillCustomer = useCallback(
    (code: string, name?: string, target: "F5" | "F7" = "F7", rowKey?: string) => {
      const snap = captureSnapshot(rowKey || `C:${code.trim().toUpperCase()}`)
      if (snap) setNavHistory((prev) => [...prev, snap])
      lastSearchedCustRef.current = code.trim().toUpperCase()
      setCriteriaCustomerCode(code)
      setCriteriaCustomerName(name || "")
      setActiveTab(target)
      fetchInquiryData(target, { customerCode: code }, 1)
    },
    [captureSnapshot, fetchInquiryData]
  )

  const handleDrillSerial = useCallback(
    (serial: string, target: "F4" | "F8" | "F13" = "F8", rowKey?: string) => {
      const snap = captureSnapshot(rowKey || `S:${serial.trim().toUpperCase()}`)
      if (snap) setNavHistory((prev) => [...prev, snap])
      lastSearchedFrameRef.current = serial.trim().toUpperCase()
      setCriteriaFrame(serial)
      const overrides: { frameNo: string; customerCode?: string; productCode?: string } = { frameNo: serial }
      if (target === "F13") {
        lastSearchedCustRef.current = ""
        lastSearchedProdRef.current = ""
        setCriteriaCustomerCode("")
        setCriteriaCustomerName("")
        setCriteriaProductCode("")
        setCriteriaProductName("")
        overrides.customerCode = ""
        overrides.productCode = ""
      }
      setActiveTab(target)
      fetchInquiryData(target, overrides, 1)
    },
    [captureSnapshot, fetchInquiryData]
  )

  const handleDrillMonth = useCallback(
    (monthNo: string, targetTab: "F5" | "F6" = "F5", rowKey?: string) => {
      const snap = captureSnapshot(rowKey || `M:${String(monthNo).padStart(2, "0")}`)
      if (snap) setNavHistory((prev) => [...prev, snap])
      const yy = criteriaMonthYear.split("/")[1] || String(new Date().getFullYear()).slice(-2)
      const nextMY = `${String(monthNo).padStart(2, "0")}/${yy}`
      setCriteriaMonthYear(nextMY)
      setActiveTab(targetTab)
      fetchInquiryData(targetTab, { monthYear: nextMY }, 1)
    },
    [captureSnapshot, criteriaMonthYear, fetchInquiryData]
  )

  const handleDrillProduct = useCallback(
    (
      code: string,
      name?: string,
      target: "F3" | "F6" | "F11" = "F11",
      rowKey?: string,
      rowCustomerCode?: string,
      rowCustomerName?: string
    ) => {
      const snap = captureSnapshot(rowKey || `P:${code.trim().toUpperCase()}`)
      if (snap) setNavHistory((prev) => [...prev, snap])
      const keepCustCode =
        criteriaCustomerCode.trim() ||
        ((activeTab === "F5" || activeTab === "F14") && rowCustomerCode ? rowCustomerCode.trim() : "")
      const keepCustName = criteriaCustomerCode.trim()
        ? criteriaCustomerName
        : (activeTab === "F5" || activeTab === "F14") && rowCustomerName
          ? rowCustomerName.trim()
          : ""
      lastSearchedProdRef.current = code.trim().toUpperCase()
      setCriteriaProductCode(code)
      setCriteriaProductName(name || "")
      if (target === "F3" && keepCustCode) {
        lastSearchedCustRef.current = keepCustCode.trim().toUpperCase()
        setCriteriaCustomerCode(keepCustCode)
        setCriteriaCustomerName(keepCustName)
      }
      setActiveTab(target)
      fetchInquiryData(
        target,
        target === "F3" && keepCustCode
          ? { productCode: code, customerCode: keepCustCode }
          : { productCode: code },
        1
      )
    },
    [activeTab, captureSnapshot, criteriaCustomerCode, criteriaCustomerName, fetchInquiryData]
  )

  const fetchCustLookup = useCallback(async (qStr: string, grp: "ALL" | "1" | "2") => {
    const reqId = ++custReqIdRef.current
    setLoadingCust(true)
    try {
      const res = await fetch(
        `/api/v1/sal/saq110?tab=F1&search=${encodeURIComponent(qStr.trim())}&customer_group=${encodeURIComponent(grp)}&limit=500`
      )
      if (res.ok && reqId === custReqIdRef.current) {
        const data = await res.json()
        setCustList(data.items || [])
      }
    } finally {
      if (reqId === custReqIdRef.current) setLoadingCust(false)
    }
  }, [])

  const handleOpenCustModal = useCallback((qOverride?: string, groupOverride?: "ALL" | "1" | "2") => {
    if (typeof qOverride === "string") {
      setCustQuery(qOverride)
      if (isCustModalOpen) {
        fetchCustLookup(qOverride, groupOverride ?? custGroup)
        return
      }
    } else {
      setCustQuery("")
    }
    if (groupOverride) setCustGroup(groupOverride)
    setIsCustModalOpen(true)
  }, [isCustModalOpen, custGroup, fetchCustLookup])

  useEffect(() => {
    if (!isCustModalOpen) return
    const timer = setTimeout(() => {
      fetchCustLookup(custQuery, custGroup)
    }, 150)
    return () => clearTimeout(timer)
  }, [isCustModalOpen, custQuery, custGroup, fetchCustLookup])

  const fetchProdLookup = useCallback(async (qStr: string) => {
    const reqId = ++prodReqIdRef.current
    setLoadingProd(true)
    try {
      const res = await fetch(`/api/v1/sal/saq110?tab=F2&search=${encodeURIComponent(qStr.trim())}&limit=200`)
      if (res.ok && reqId === prodReqIdRef.current) {
        const data = await res.json()
        setProdList(data.items || [])
      }
    } finally {
      if (reqId === prodReqIdRef.current) setLoadingProd(false)
    }
  }, [])

  const handleOpenProdModal = useCallback((qOverride?: string) => {
    if (typeof qOverride === "string") {
      setProdQuery(qOverride)
      if (isProdModalOpen) {
        fetchProdLookup(qOverride)
        return
      }
    } else {
      setProdQuery("")
    }
    setIsProdModalOpen(true)
  }, [isProdModalOpen, fetchProdLookup])

  useEffect(() => {
    if (!isProdModalOpen) return
    const timer = setTimeout(() => {
      fetchProdLookup(prodQuery)
    }, 150)
    return () => clearTimeout(timer)
  }, [isProdModalOpen, prodQuery, fetchProdLookup])

  const fetchSerialLookup = useCallback(async (qStr: string) => {
    const reqId = ++serialReqIdRef.current
    setLoadingSerial(true)
    try {
      const res = await fetch(`/api/v1/sal/saq110?tab=SERIAL_LOOKUP&search=${encodeURIComponent(qStr.trim())}&limit=200`)
      if (res.ok && reqId === serialReqIdRef.current) {
        const data = await res.json()
        setSerialList(data.items || [])
      }
    } finally {
      if (reqId === serialReqIdRef.current) setLoadingSerial(false)
    }
  }, [])

  const handleOpenSerialModal = useCallback((qOverride?: string) => {
    if (typeof qOverride === "string") {
      setSerialQuery(qOverride)
      if (isSerialModalOpen) {
        fetchSerialLookup(qOverride)
        return
      }
    } else {
      setSerialQuery("")
    }
    setIsSerialModalOpen(true)
  }, [isSerialModalOpen, fetchSerialLookup])

  useEffect(() => {
    if (!isSerialModalOpen) return
    const timer = setTimeout(() => {
      fetchSerialLookup(serialQuery)
    }, 150)
    return () => clearTimeout(timer)
  }, [isSerialModalOpen, serialQuery, fetchSerialLookup])

  const handleClearCriteria = () => {
    lastSearchedCustRef.current = ""
    lastSearchedProdRef.current = ""
    lastSearchedFrameRef.current = ""
    lastSearchedDocNoRef.current = ""
    setFilterDocNo("")
    setCriteriaCustomerCode("")
    setCriteriaCustomerName("")
    setCriteriaProductCode("")
    setCriteriaProductName("")
    setCriteriaFrame("")
    setFormError(null)
    setErrorField(null)
    setHighlightedRowKey(null)
    if (activeTab) {
      fetchInquiryData(activeTab, { customerCode: "", productCode: "", frameNo: "", docNo: "" }, 1)
    }
  }

  // ── Live Search (1st character, 180ms debounce) for Criteria Bar inputs ──
  useEffect(() => {
    const clean = criteriaCustomerCode.trim().toUpperCase()
    if (clean === lastSearchedCustRef.current) return
    let active = true
    const timer = setTimeout(async () => {
      lastSearchedCustRef.current = clean
      if (!clean) {
        setCriteriaCustomerName("")
      } else {
        try {
          const res = await fetch(`/api/v1/sal/saq110?tab=F1&search=${encodeURIComponent(clean)}&limit=10`)
          if (res.ok && active) {
            const data = await res.json()
            const exact = (data.items || []).find(
              (c: CustomerLookupItem) =>
                c.customer_code.toUpperCase() === clean ||
                (c.customer_code_formatted || "").toUpperCase() === clean
            )
            setCriteriaCustomerName(exact ? exact.customer_name || "" : "")
          }
        } catch { /* ignore */ }
      }
      if (active && activeTab) fetchInquiryData(activeTab, { customerCode: clean }, 1)
    }, 180)
    return () => { active = false; clearTimeout(timer) }
  }, [criteriaCustomerCode, activeTab, fetchInquiryData])

  useEffect(() => {
    const clean = criteriaProductCode.trim().toUpperCase()
    if (clean === lastSearchedProdRef.current) return
    let active = true
    const timer = setTimeout(async () => {
      lastSearchedProdRef.current = clean
      if (!clean) {
        setCriteriaProductName("")
      } else {
        try {
          const res = await fetch(`/api/v1/sal/saq110?tab=F2&search=${encodeURIComponent(clean)}&limit=10`)
          if (res.ok && active) {
            const data = await res.json()
            const exact = (data.items || []).find((p: ProductLookupItem) => p.product_code.toUpperCase() === clean)
            setCriteriaProductName(exact ? exact.product_name || "" : "")
          }
        } catch { /* ignore */ }
      }
      if (active && activeTab) fetchInquiryData(activeTab, { productCode: clean }, 1)
    }, 180)
    return () => { active = false; clearTimeout(timer) }
  }, [criteriaProductCode, activeTab, fetchInquiryData])

  useEffect(() => {
    const clean = criteriaFrame.trim().toUpperCase()
    if (clean === lastSearchedFrameRef.current) return
    const timer = setTimeout(() => {
      lastSearchedFrameRef.current = clean
      if (activeTab && !(activeTab === "F13" && !clean)) fetchInquiryData(activeTab, { frameNo: clean }, 1)
    }, 180)
    return () => clearTimeout(timer)
  }, [criteriaFrame, activeTab, fetchInquiryData])

  useEffect(() => {
    const clean = filterDocNo.trim()
    if (clean === lastSearchedDocNoRef.current) return
    const timer = setTimeout(() => {
      lastSearchedDocNoRef.current = clean
      if (activeTab) fetchInquiryData(activeTab, { docNo: clean }, 1)
    }, 200)
    return () => clearTimeout(timer)
  }, [filterDocNo, activeTab, fetchInquiryData])

  const handleExportExcel = () => {
    if (!activeTab) {
      setFormError("กรุณาเลือกฟังก์ชันสอบถาม (F3 – F13) ก่อนส่งออก Excel")
      return
    }
    let headers: string[] = []
    let rows: (string | number | null | undefined)[][] = []
    const tabTitle = ALL_FKEY_TABS.find((t) => t.key === activeTab)?.label || activeTab

    if (activeTab === "F3") {
      headers = [
        "#", "รหัสลูกหนี้", "ชื่อลูกหนี้", "รหัสสินค้า", "ชื่อสินค้า", "วันที่ขาย",
        "ประเภทการขาย", "เลขที่เอกสาร", "เลขคัสซี / ตัวถัง", "สี",
        "ขาย #1", "ขาย #2", "มูลค่าขาย", "รับคืน #1", "รับคืน #2", "มูลค่ารับคืน", "สุทธิ",
      ]
      rows = items.map((r, i) => [
        i + 1, r.customer_code || "-", r.customer_name || "-", r.product_code, r.product_name,
        r.sale_date_formatted || "-", r.doc_type_label || r.doc_code || "-",
        r.doc_no_formatted || r.doc_no || "-", r.serial_no || "-", r.color_code || "-",
        r.sales_qty1 || 0, r.sales_qty2 || 0, r.sales_amt || 0,
        r.ret_qty1 || 0, r.ret_qty2 || 0, r.ret_amt || 0, r.net_amount ?? r.sales_amount ?? 0,
      ])
    } else if (activeTab === "F4") {
      headers = [
        "#", "เลขคัสซี / ตัวถัง", "วันที่ขาย", "ประเภทการขาย", "เลขที่เอกสาร",
        "รหัสลูกหนี้", "ชื่อลูกหนี้", "รหัสสินค้า", "ชื่อสินค้า", "สี",
        "ขาย #1", "ขาย #2", "มูลค่าขาย", "รับคืน #1", "รับคืน #2", "มูลค่ารับคืน", "สุทธิ",
      ]
      rows = items.map((r, i) => [
        i + 1, r.serial_no || "-", r.sale_date_formatted || "-", r.doc_type_label || r.doc_code || "-",
        r.doc_no_formatted || r.doc_no || "-", r.customer_code || "-", r.customer_name || "-",
        r.product_code, r.product_name, r.color_code || "-",
        r.sales_qty1 || 0, r.sales_qty2 || 0, r.sales_amt || 0,
        r.ret_qty1 || 0, r.ret_qty2 || 0, r.ret_amt || 0, r.net_amount ?? r.sales_amount ?? 0,
      ])
    } else if (activeTab === "F5" || activeTab === "F14" || activeTab === "F6") {
      headers = activeTab === "F5"
        ? ["#", "รหัสลูกค้า", "ชื่อลูกค้า", "รหัสสินค้า", "ชื่อสินค้า", "ยอดขาย #1", "ยอดขาย #2", "มูลค่าขาย", "รับคืน #1", "รับคืน #2", "มูลค่ารับคืน", "ยอดสุทธิ", "% รับคืน"]
        : activeTab === "F14"
          ? ["#", "รหัสสินค้า", "รายละเอียดสินค้า", "รหัสลูกหนี้", "ชื่อลูกหนี้", "ยอดขาย #1", "ยอดขาย #2", "มูลค่าขาย", "รับคืน #1", "รับคืน #2", "มูลค่ารับคืน", "ยอดสุทธิ", "% รับคืน"]
          : ["#", "เลขที่งาน / คัสซี", "รหัสสินค้า", "ชื่อสินค้า", "ยอดขาย #1", "ยอดขาย #2", "มูลค่าขาย", "รับคืน #1", "รับคืน #2", "มูลค่ารับคืน", "ยอดสุทธิ", "% รับคืน"]
      rows = items.map((r, i) => activeTab === "F5"
        ? [i + 1, r.customer_code, r.customer_name, r.product_code, r.product_name, r.sales_qty1, r.sales_qty2, r.sales_amount, r.ret_qty1, r.ret_qty2, r.ret_amount, r.net_amount, r.ret_pct]
        : activeTab === "F14"
          ? [i + 1, r.product_code, r.product_name, r.customer_code, r.customer_name, r.sales_qty1, r.sales_qty2, r.sales_amount, r.ret_qty1, r.ret_qty2, r.ret_amount, r.net_amount, r.ret_pct]
          : [i + 1, r.serial_no, r.product_code, r.product_name, r.sales_qty1, r.sales_qty2, r.sales_amount, r.ret_qty1, r.ret_qty2, r.ret_amount, r.net_amount, r.ret_pct]
      )
    } else if (activeTab === "F7" || activeTab === "F11") {
      const curY = summaryMeta.current_year || "ปีนี้"
      const lastY = summaryMeta.last_year || "ปีก่อน"
      headers = [
        "เดือน",
        `${curY} ขาย #1`, `${curY} ขาย #2`, `${curY} มูลค่าขาย`,
        `${curY} รับคืน #1`, `${curY} รับคืน #2`, `${curY} มูลค่ารับคืน`, `${curY} สุทธิ`,
        `${lastY} ขาย #1`, `${lastY} ขาย #2`, `${lastY} มูลค่าขาย`,
        `${lastY} รับคืน #1`, `${lastY} รับคืน #2`, `${lastY} มูลค่ารับคืน`, `${lastY} สุทธิ`,
      ]
      rows = items.map((r) => [
        r.month_name,
        r.cur_sales_qty1 || 0, r.cur_sales_qty2 || 0, r.cur_sales_amount || 0,
        r.cur_ret_qty1 || 0, r.cur_ret_qty2 || 0, r.cur_ret_amount || 0, r.cur_net_amount || 0,
        r.last_sales_qty1 || 0, r.last_sales_qty2 || 0, r.last_sales_amount || 0,
        r.last_ret_qty1 || 0, r.last_ret_qty2 || 0, r.last_ret_amount || 0, r.last_net_amount || 0,
      ])
    } else if (activeTab === "F8") {
      headers = ["#", "เลขที่งาน / คัสซี", "รหัสสินค้า", "ชื่อสินค้า", "ปริมาณ #1", "ปริมาณ #2", "ยอดขาย", "ต้นทุนขาย", "กำไร/ขาดทุน", "% กำไร"]
      rows = items.map((r, i) => [i + 1, r.serial_no, r.product_code, r.product_name, r.qty1, r.qty2, r.sales_amount, r.cost_amount, r.profit_loss, r.margin_pct])
    } else if (activeTab === "F13") {
      headers = ["#", "เลขคัสซี / ตัวถัง", "งวดเดือน", "รหัสสินค้า", "ชื่อสินค้า", "หมวด", "สี", "หมายเลขเครื่อง", "จำนวน #1", "จำนวน #2", "มูลค่าสุทธิ (บาท)"]
      rows = items.map((r, i) => [
        i + 1, r.frame_no || "-", r.month_year || "-", r.item_code || "-", r.item_name || "-",
        r.item_class || "-", r.color_name || r.color_code || "-", r.engine_no || "-",
        r.qty1 || 0, r.qty2 || 0, r.cost_amount || 0,
      ])
    } else if (activeTab === "F9") {
      headers = ["รหัสลูกค้า", "ชื่อลูกค้า", "อันดับปีนี้", "เดือนนี้ (ปีนี้)", "สะสม (ปีนี้)", "อันดับปีก่อน", "เดือนนี้ (ปีก่อน)", "สะสม (ปีก่อน)"]
      rows = items.map((r) => [r.customer_code, r.customer_name, r.cur_rank, r.cur_month_amt, r.cur_ytd_amt, r.last_rank, r.last_month_amt, r.last_ytd_amt])
    } else {
      headers = ["อันดับ", "เลขที่งาน / คัสซี", "รายละเอียด / รุ่นสินค้า", "ยอดเดือนนี้", "ยอดสะสม"]
      rows = items.map((r) => [r.rank, r.serial_no, r.article_name, r.cur_month_amt, r.cur_ytd_amt])
    }

    exportReportToExcel({
      reportCode: `SAQ110_${activeTab}`,
      reportTitle: `${tabTitle} (${activeTab})`,
      params: {
        "บริษัท": filterCompany,
        "สาขา": filterBranch,
        "งวดเดือน/ปี": criteriaMonthYear,
        "ลูกค้า": criteriaCustomerCode || "ทั้งหมด",
        "สินค้า": criteriaProductCode || "ทั้งหมด",
        "เลขที่งาน": criteriaFrame || "ทั้งหมด",
      },
      headers,
      rows,
    })
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isCustModalOpen || isProdModalOpen || isSerialModalOpen || isDetailModalOpen || isChartModalOpen) return
      if (e.shiftKey && e.key === "F1") { e.preventDefault(); handleSelectRibbonTab("F13") }
      else if (e.shiftKey && e.key === "F2") { e.preventDefault(); handleSelectRibbonTab("F14") }
      else if (e.key === "F1") { e.preventDefault(); handleOpenCustModal() }
      else if (e.key === "F2") { e.preventDefault(); handleOpenProdModal() }
      else if (e.key === "F3") { e.preventDefault(); handleSelectRibbonTab("F3") }
      else if (e.key === "F4") { e.preventDefault(); handleSelectRibbonTab("F4") }
      else if (e.key === "F5") { e.preventDefault(); handleSelectRibbonTab("F5") }
      else if (e.key === "F6") { e.preventDefault(); handleSelectRibbonTab("F6") }
      else if (e.key === "F7") { e.preventDefault(); handleSelectRibbonTab("F7") }
      else if (e.key === "F8") { e.preventDefault(); handleSelectRibbonTab("F8") }
      else if (e.key === "F9") { e.preventDefault(); handleSelectRibbonTab("F9") }
      else if (e.key === "F10") { e.preventDefault(); handleSelectRibbonTab("F10") }
      else if (e.key === "F11") { e.preventDefault(); handleSelectRibbonTab("F11") }
      else if (e.key === "F12") { e.preventDefault(); handleBackToPreviousTab() }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    isCustModalOpen, isProdModalOpen, isSerialModalOpen, isDetailModalOpen, isChartModalOpen,
    handleOpenCustModal, handleOpenProdModal, handleSelectRibbonTab, handleBackToPreviousTab,
  ])

  const enrichedItems = useMemo(() => {
    if (activeTab !== "F3" && activeTab !== "F4") return items
    const getGroupKey = (row: any) =>
      activeTab === "F4"
        ? String(row.serial_no || "").trim()
        : String(row.customer_code || "").trim()
    let groupIdx = 0
    const groupNetByIdx: Record<number, number> = {}
    const tempRows = items.map((it, idx) => {
      const gKey = getGroupKey(it)
      const prevKey = idx > 0 ? getGroupKey(items[idx - 1]) : null
      const nextKey = idx < items.length - 1 ? getGroupKey(items[idx + 1]) : null
      const isFirstOfGroup = idx === 0 || gKey !== prevKey
      const isLastOfGroup = idx === items.length - 1 || gKey !== nextKey
      if (idx > 0 && isFirstOfGroup) groupIdx += 1
      const isRet = Boolean(
        it.is_return ?? ["151", "152", "153", "154", "902"].includes(String(it.doc_code || "").trim())
      )
      const sAmt = Number(it.sales_amt ?? (!isRet ? Math.abs(Number(it.sales_amount || 0)) : 0))
      const rAmt = Number(it.ret_amt ?? (isRet ? Math.abs(Number(it.sales_amount || 0)) : 0))
      const rowNet = Number(it.net_amount ?? (sAmt - rAmt))
      groupNetByIdx[groupIdx] = (groupNetByIdx[groupIdx] || 0) + rowNet
      return {
        ...it,
        is_first_of_group: isFirstOfGroup,
        is_last_of_group: isLastOfGroup,
        group_index: groupIdx,
      }
    })
    return tempRows.map((row) => ({
      ...row,
      group_net_amount: Number((groupNetByIdx[row.group_index] || 0).toFixed(2)),
    }))
  }, [items, activeTab])

  const is12MonthTab = activeTab === "F7" || activeTab === "F11"
  const totalPages = is12MonthTab ? 1 : Math.max(1, Math.ceil(enrichedItems.length / PAGE_SIZE))
  const pagedItems = useMemo(() => {
    if (is12MonthTab) return enrichedItems
    const start = (page - 1) * PAGE_SIZE
    return enrichedItems.slice(start, start + PAGE_SIZE)
  }, [is12MonthTab, enrichedItems, page])

  const selectedCompanyName = companies.find((c) => c.code === filterCompany)?.name || ""
  const selectedBranchName = filteredBranches.find((b) => b.code === filterBranch)?.name || ""
  const activeTabCfg = ALL_FKEY_TABS.find((t) => t.key === activeTab)
  const canShowChart =
    activeTab === "F7" || activeTab === "F11" || activeTab === "F8" || activeTab === "F13" || activeTab === "F9" || activeTab === "F10"

  return (
    <div className="h-[calc(100vh-80px)] flex flex-col gap-2 overflow-hidden">
      {/* ── 1. Header Card + 2-Row Function Key Ribbon (PAQ110C Style) ── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs px-3 py-2 space-y-2 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <BookOpen className="w-4 h-4" />
            </div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
              สอบถามข้อมูลระบบวิเคราะห์ขาย
            </h1>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => activeTab && fetchInquiryData(activeTab)}
              className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              <span>รีเฟรชข้อมูล</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="h-7 px-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>ส่งออก Excel</span>
            </button>
            <button
              type="button"
              onClick={() => router.push("/sales-analysis")}
              title="ออกสู่เมนูหลัก (F12)"
              className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>ออก (F12)</span>
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          {[PRIMARY_FKEY_TABS, SECONDARY_FKEY_TABS].map((rowTabs, rIdx) => (
            <div
              key={rIdx}
              className={cn(
                "grid gap-1.5",
                rIdx === 0 ? "grid-cols-2 sm:grid-cols-5" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
              )}
            >
              {rowTabs.map((t) => {
                const isActive = activeTab === t.key
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => handleSelectRibbonTab(t.key)}
                    title={t.title}
                    className={cn(
                      "h-7 px-2 rounded-md border text-left flex items-center gap-1.5 transition-all cursor-pointer select-none",
                      isActive
                        ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-200 ring-1 ring-emerald-400/50 shadow-xs"
                        : "bg-slate-50/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                    )}
                  >
                    <span
                      className={cn(
                        "px-1 py-0.5 rounded text-[10px] font-bold shrink-0 leading-none",
                        isActive ? "bg-emerald-600 text-white" : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                      )}
                    >
                      {t.key}
                    </span>
                    <span className="text-[11px] font-semibold truncate">{t.label}</span>
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>

      {/* ── 2. Filter Bar (3 Compact Inline Rows) ── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs px-3 py-1.5 text-xs space-y-1.5 shrink-0">
        <div className="grid grid-cols-12 gap-2 items-center">
          <div className="col-span-3 flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">บริษัท</span>
            <select
              value={filterCompany}
              onChange={(e) => {
                setFilterCompany(e.target.value)
                if (activeTab) fetchInquiryData(activeTab, { companyCode: e.target.value }, 1)
              }}
              className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-300 rounded px-2 text-xs h-7 truncate"
            >
              <option value="ALL">ทุกบริษัท</option>
              {companies.map((c) => (
                <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
              ))}
            </select>
          </div>
          <div className="col-span-3 flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สาขา</span>
            <select
              value={filterBranch}
              onChange={(e) => {
                setFilterBranch(e.target.value)
                if (activeTab) fetchInquiryData(activeTab, { branchCode: e.target.value }, 1)
              }}
              className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-300 rounded px-2 text-xs h-7 truncate"
            >
              <option value="ALL">ทุกสาขา</option>
              {filteredBranches.map((b) => (
                <option key={`${b.company_code || ""}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>
              ))}
            </select>
          </div>
          <div className="col-span-3 flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">แผนก</span>
            <select
              value={filterDept}
              onChange={(e) => {
                setFilterDept(e.target.value)
                if (activeTab) fetchInquiryData(activeTab, { deptCode: e.target.value }, 1)
              }}
              className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-300 rounded px-2 text-xs h-7 truncate"
            >
              <option value="ALL">ทุกแผนก</option>
              {departments.map((d) => (
                <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
              ))}
            </select>
          </div>
          <div className="col-span-3 flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ประเภท</span>
            <select
              value={filterDocCode}
              onChange={(e) => {
                setFilterDocCode(e.target.value)
                if (activeTab) fetchInquiryData(activeTab, { docCode: e.target.value }, 1)
              }}
              className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-300 rounded px-2 text-xs h-7 truncate"
            >
              <option value="ALL">ทุกประเภทเอกสาร</option>
              {docTypes.map((dt) => (
                <option key={dt.code} value={dt.code}>{dt.code} — {dt.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">ช่วงวันที่</span>
            <div className="w-28 shrink-0">
              <AS400DatePicker
                value={filterDateFrom}
                onChange={(v) => {
                  setFilterDateFrom(v)
                  if (activeTab) fetchInquiryData(activeTab, { dateFrom: v }, 1)
                }}
                className="w-full text-xs h-7"
              />
            </div>
            <span className="text-slate-400 text-[11px]">ถึง</span>
            <div className="w-28 shrink-0">
              <AS400DatePicker
                value={filterDateTo}
                onChange={(v) => {
                  setFilterDateTo(v)
                  if (activeTab) fetchInquiryData(activeTab, { dateTo: v }, 1)
                }}
                className="w-full text-xs h-7"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                if (!filterDateFrom && !filterDateTo) {
                  const d = new Date()
                  const mm = String(d.getMonth() + 1).padStart(2, "0")
                  const yy = String(d.getFullYear()).slice(-2)
                  const dd = String(d.getDate()).padStart(2, "0")
                  const f = `01/${mm}/${yy}`
                  const t = `${dd}/${mm}/${yy}`
                  setFilterDateFrom(f)
                  setFilterDateTo(t)
                  if (activeTab) fetchInquiryData(activeTab, { dateFrom: f, dateTo: t }, 1)
                } else {
                  setFilterDateFrom("")
                  setFilterDateTo("")
                  if (activeTab) fetchInquiryData(activeTab, { dateFrom: "", dateTo: "" }, 1)
                }
              }}
              className="h-7 px-2 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-medium cursor-pointer"
            >
              {!filterDateFrom && !filterDateTo ? "เดือนนี้" : "ทุกช่วงวันที่"}
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">งวด</span>
            <select
              value={(criteriaMonthYear.split("/")[0] || "01").padStart(2, "0")}
              onChange={(e) => {
                const yy = (criteriaMonthYear.split("/")[1] || "26").padStart(2, "0")
                const nextMY = `${e.target.value}/${yy}`
                setCriteriaMonthYear(nextMY)
                if (activeTab) fetchInquiryData(activeTab, { monthYear: nextMY }, 1)
              }}
              className="h-7 rounded border border-slate-300 bg-white px-1.5 text-xs font-mono font-semibold"
            >
              {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
            <span className="text-slate-400 font-bold text-xs">/</span>
            <select
              value={(criteriaMonthYear.split("/")[1] || "26").padStart(2, "0")}
              onChange={(e) => {
                const mm = (criteriaMonthYear.split("/")[0] || "01").padStart(2, "0")
                const nextMY = `${mm}/${e.target.value}`
                setCriteriaMonthYear(nextMY)
                if (activeTab) fetchInquiryData(activeTab, { monthYear: nextMY }, 1)
              }}
              className="h-7 rounded border border-slate-300 bg-white px-1.5 text-xs font-mono font-semibold"
            >
              {Array.from({ length: 11 }, (_, i) => new Date().getFullYear() - i).map((yr) => (
                <option key={yr} value={String(yr).slice(-2)}>{yr}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 flex-1 min-w-[180px]">
            <span className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">เลขที่เอกสาร</span>
            <Input
              value={filterDocNo}
              onChange={(e) => setFilterDocNo(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && activeTab && fetchInquiryData(activeTab)}
              className="text-xs h-7 flex-1 min-w-0"
            />
            <button
              type="button"
              onClick={handleClearCriteria}
              className="h-7 px-2 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-medium cursor-pointer"
            >
              ล้าง
            </button>
          </div>
        </div>

        {/* Row 3: ลูกค้า · สินค้า · เลขที่งาน / ตัวถัง */}
        <div className="grid grid-cols-12 gap-2 items-center">
          <div className="col-span-4 flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">ลูกค้า</span>
            <Input
              value={criteriaCustomerCode}
              onChange={(e) => {
                const v = e.target.value.toUpperCase()
                setCriteriaCustomerCode(v)
                if (errorField === "customer") { setErrorField(null); setFormError(null) }
                if (!v.trim()) setCriteriaCustomerName("")
              }}
              onKeyDown={(e) => e.key === "Enter" && activeTab && fetchInquiryData(activeTab)}
              maxLength={10}
              className={cn(
                "text-xs h-7 w-20 shrink-0 font-mono font-bold",
                errorField === "customer" && "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300 text-rose-700"
              )}
            />
            <Input
              value={criteriaCustomerName}
              disabled
              className="text-xs h-7 flex-1 min-w-0 bg-slate-50 font-medium [&:disabled]:[-webkit-text-fill-color:currentColor]"
            />
            <button
              type="button"
              onClick={() => handleOpenCustModal()}
              className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
              title="ค้นหาลูกค้า (F1)"
            >
              <Search className="w-3 h-3" />
              ค้นหา
            </button>
            <button
              type="button"
              onClick={() => {
                lastSearchedCustRef.current = ""
                setCriteriaCustomerCode("")
                setCriteriaCustomerName("")
                if (activeTab) fetchInquiryData(activeTab, { customerCode: "" }, 1)
              }}
              className="h-7 px-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[11px] cursor-pointer"
            >
              ล้าง
            </button>
          </div>

          <div className="col-span-4 flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">สินค้า</span>
            <Input
              value={criteriaProductCode}
              onChange={(e) => {
                const v = e.target.value.toUpperCase()
                setCriteriaProductCode(v)
                if (errorField === "product") { setErrorField(null); setFormError(null) }
                if (!v.trim()) setCriteriaProductName("")
              }}
              onKeyDown={(e) => e.key === "Enter" && activeTab && fetchInquiryData(activeTab)}
              maxLength={20}
              className={cn(
                "text-xs h-7 w-20 shrink-0 font-mono font-bold",
                errorField === "product" && "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300 text-rose-700"
              )}
            />
            <Input
              value={criteriaProductName}
              disabled
              className="text-xs h-7 flex-1 min-w-0 bg-slate-50 font-medium [&:disabled]:[-webkit-text-fill-color:currentColor]"
            />
            <button
              type="button"
              onClick={() => handleOpenProdModal()}
              className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
              title="ค้นหาสินค้า (F2)"
            >
              <Search className="w-3 h-3" />
              ค้นหา
            </button>
            <button
              type="button"
              onClick={() => {
                lastSearchedProdRef.current = ""
                setCriteriaProductCode("")
                setCriteriaProductName("")
                if (activeTab) fetchInquiryData(activeTab, { productCode: "" }, 1)
              }}
              className="h-7 px-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[11px] cursor-pointer"
            >
              ล้าง
            </button>
          </div>

          <div className="col-span-4 flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">เลขที่งาน/ตัวถัง</span>
            <Input
              ref={serialInputRef}
              value={criteriaFrame}
              onChange={(e) => {
                const v = e.target.value.toUpperCase()
                setCriteriaFrame(v)
                if (v.trim()) {
                  if (errorField === "serial") {
                    setErrorField(null)
                    setFormError(null)
                  }
                } else if (activeTab === "F13") {
                  setItems([])
                  setSummaryMeta({})
                  setPage(1)
                  triggerF13MissingFrameError()
                }
              }}
              onKeyDown={(e) => e.key === "Enter" && activeTab && fetchInquiryData(activeTab)}
              maxLength={20}
              className={cn(
                "text-xs h-7 flex-1 min-w-0 font-mono font-bold",
                errorField === "serial" && "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300 text-rose-700"
              )}
            />
            <button
              type="button"
              onClick={() => handleOpenSerialModal()}
              className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Search className="w-3 h-3" />
              ค้นหา
            </button>
            <button
              type="button"
              onClick={() => {
                lastSearchedFrameRef.current = ""
                setCriteriaFrame("")
                if (activeTab === "F13") {
                  setItems([])
                  setSummaryMeta({})
                  setPage(1)
                  triggerF13MissingFrameError()
                  return
                }
                if (activeTab) fetchInquiryData(activeTab, { frameNo: "" }, 1)
              }}
              className="h-7 px-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[11px] cursor-pointer"
            >
              ล้าง
            </button>
          </div>
        </div>

        {formError && (
          <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
      </div>

      {/* ── 3. Main Content Card ── */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs flex flex-col overflow-hidden">
        {activeTab === null ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 select-none">
            <Layers className="w-10 h-10 mb-2 text-slate-300" />
            <p className="text-sm font-medium text-slate-500">
              กรุณาเลือกฟังก์ชันสอบถาม (F3 – F13) จากแถบด้านบน
            </p>
            <p className="text-xs text-slate-400 mt-1">
              หรือระบุเงื่อนไขลูกค้า / สินค้า / เลขที่งาน แล้วกดเลือกเมนูสอบถามที่ต้องการ
            </p>
          </div>
        ) : (
          <>
            <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                <span>บริษัท <strong className="text-slate-900 dark:text-white">{filterCompany} {selectedCompanyName}</strong></span>
                <span>สาขา <strong className="text-slate-900 dark:text-white">{filterBranch} {selectedBranchName}</strong></span>
                {activeTab !== "F11" && activeTab !== "F10" && activeTab !== "F13" && (
                  <span>ลูกค้า <strong className="text-slate-900 dark:text-white">{criteriaCustomerCode || "ทั้งหมด"} {criteriaCustomerName}</strong></span>
                )}
                {activeTab !== "F7" && activeTab !== "F9" && activeTab !== "F10" && activeTab !== "F13" && (
                  <span>สินค้า <strong className="text-slate-900 dark:text-white">{criteriaProductCode || "ทั้งหมด"} {criteriaProductName}</strong></span>
                )}
                <span>
                  {is12MonthTab ? "ปี " : "งวด "}
                  <strong className="font-mono text-blue-700 dark:text-blue-400">
                    {is12MonthTab
                      ? summaryMeta.current_year || `20${criteriaMonthYear.split("/")[1] || "26"}`
                      : criteriaMonthYear}
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                {canShowChart && (
                  <button
                    type="button"
                    onClick={() => setIsChartModalOpen(true)}
                    className="h-6 px-2.5 rounded bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shadow-xs cursor-pointer"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>กราฟ</span>
                  </button>
                )}
                <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-semibold">
                  {activeTabCfg?.key} — {activeTabCfg?.label}
                </span>
                {previousTab && (
                  <button
                    type="button"
                    onClick={handleBackToPreviousTab}
                    className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300 inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    <span>ย้อนกลับ {previousTab}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-auto flex flex-col">
              {(activeTab === "F3" || activeTab === "F4" || activeTab === "F5" || activeTab === "F14" || activeTab === "F6") && (
                <Saq110DetailTables
                  activeTab={activeTab}
                  items={items}
                  pagedItems={pagedItems}
                  summaryMeta={summaryMeta}
                  page={page}
                  pageSize={PAGE_SIZE}
                  highlightedRowKey={highlightedRowKey}
                  onOpenDetail={(doc) => { setSelectedDetailDoc(doc); setIsDetailModalOpen(true) }}
                  onDrillCustomer={(code, name, target, rowKey) => handleDrillCustomer(code, name, target, rowKey)}
                  onDrillSerial={(ser, target, rowKey) => handleDrillSerial(ser, target, rowKey)}
                  onDrillProduct={(code, name, custCode, custName, rowKey) =>
                    handleDrillProduct(code, name, "F3", rowKey, custCode, custName)
                  }
                />
              )}
              {(activeTab === "F7" || activeTab === "F11") && (
                <Saq110YoySummaryTable
                  activeTab={activeTab}
                  items={items}
                  summaryMeta={summaryMeta}
                  highlightedRowKey={highlightedRowKey}
                  onDrillDownMonth={handleDrillMonth}
                />
              )}
              {(activeTab === "F8" || activeTab === "F9" || activeTab === "F10") && (
                <Saq110SummaryTables
                  activeTab={activeTab}
                  items={items}
                  pagedItems={pagedItems}
                  summaryMeta={summaryMeta}
                  highlightedRowKey={highlightedRowKey}
                  onDrillMonth={handleDrillMonth}
                  onDrillCustomer={(code, name) => handleDrillCustomer(code, name, "F7")}
                  onDrillSerial={(ser, target, rowKey) => handleDrillSerial(ser, target, rowKey)}
                />
              )}
              {activeTab === "F13" && (
                <Saq110ProductCostTables
                  activeTab={activeTab}
                  items={items}
                  pagedItems={pagedItems}
                  summaryMeta={summaryMeta}
                  highlightedRowKey={highlightedRowKey}
                  page={page}
                  pageSize={PAGE_SIZE}
                  onDrillMonth={handleDrillMonth}
                  onDrillProduct={(code, name, rowKey) => handleDrillProduct(code, name, "F11", rowKey)}
                  onDrillSerial={(ser, target, rowKey) => handleDrillSerial(ser, target, rowKey)}
                />
              )}
            </div>

            <div className="px-3 py-1.5 border-t border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between text-xs shrink-0">
              <div className="flex items-center gap-3">
                <span className="text-[11px] text-slate-500">
                  แสดง {items.length === 0 ? 0 : is12MonthTab ? 1 : (page - 1) * PAGE_SIZE + 1} ถึง{" "}
                  {is12MonthTab ? items.length : Math.min(page * PAGE_SIZE, items.length)} จากทั้งหมด{" "}
                  {items.length.toLocaleString()} รายการ (แสดงหน้าละ {is12MonthTab ? 12 : PAGE_SIZE} แถว)
                </span>
                {previousTab && (
                  <button
                    type="button"
                    onClick={handleBackToPreviousTab}
                    className="h-7 px-2.5 rounded border border-blue-300 dark:border-blue-700 bg-blue-50/70 dark:bg-blue-950/40 hover:bg-blue-100/80 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>กลับหน้า {previousTab}</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-6 px-2 rounded border border-slate-300 bg-white disabled:opacity-40 inline-flex items-center gap-1 text-[11px] cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> ก่อนหน้า
                </button>
                <span className="font-mono text-[11px] font-semibold">
                  หน้า {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-6 px-2 rounded border border-slate-300 bg-white disabled:opacity-40 inline-flex items-center gap-1 text-[11px] cursor-pointer"
                >
                  ถัดไป <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <Saq110Modals
        isCustModalOpen={isCustModalOpen}
        setIsCustModalOpen={setIsCustModalOpen}
        custQuery={custQuery}
        setCustQuery={setCustQuery}
        custGroup={custGroup}
        setCustGroup={setCustGroup}
        custList={custList}
        loadingCust={loadingCust}
        onSearchCust={handleOpenCustModal}
        onSelectCust={(c) => {
          lastSearchedCustRef.current = c.customer_code.trim().toUpperCase()
          setCriteriaCustomerCode(c.customer_code)
          setCriteriaCustomerName(c.customer_name)
          setIsCustModalOpen(false)
          if (activeTab) fetchInquiryData(activeTab, { customerCode: c.customer_code }, 1)
        }}
        isProdModalOpen={isProdModalOpen}
        setIsProdModalOpen={setIsProdModalOpen}
        prodQuery={prodQuery}
        setProdQuery={setProdQuery}
        prodList={prodList}
        loadingProd={loadingProd}
        onSearchProd={handleOpenProdModal}
        onSelectProd={(p) => {
          lastSearchedProdRef.current = p.product_code.trim().toUpperCase()
          setCriteriaProductCode(p.product_code)
          setCriteriaProductName(p.product_name)
          setIsProdModalOpen(false)
          if (activeTab) fetchInquiryData(activeTab, { productCode: p.product_code }, 1)
        }}
        isSerialModalOpen={isSerialModalOpen}
        setIsSerialModalOpen={setIsSerialModalOpen}
        serialQuery={serialQuery}
        setSerialQuery={setSerialQuery}
        serialList={serialList}
        loadingSerial={loadingSerial}
        onSearchSerial={handleOpenSerialModal}
        onSelectSerial={(s) => {
          lastSearchedFrameRef.current = s.serial_no.trim().toUpperCase()
          setCriteriaFrame(s.serial_no)
          setFormError(null)
          setErrorField(null)
          setIsSerialModalOpen(false)
          if (activeTab) fetchInquiryData(activeTab, { frameNo: s.serial_no }, 1)
        }}
        selectedDetailDoc={selectedDetailDoc}
        isDetailModalOpen={isDetailModalOpen}
        setIsDetailModalOpen={setIsDetailModalOpen}
        onDrillCustomer={(code, name, target) => handleDrillCustomer(code, name, target)}
        onDrillSerial={(ser, target) => handleDrillSerial(ser, target)}
      />

      <Saq110ChartModal
        open={isChartModalOpen}
        onOpenChange={setIsChartModalOpen}
        activeTab={activeTab}
        items={items}
        summaryMeta={summaryMeta}
        filterCompany={filterCompany}
        filterBranch={filterBranch}
        criteriaMonthYear={criteriaMonthYear}
        criteriaCustomerCode={criteriaCustomerCode}
        criteriaCustomerName={criteriaCustomerName}
      />
    </div>
  )
}
