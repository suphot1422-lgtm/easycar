"use client"

import React, { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  Building2,
  Package,
  Calendar,
  DollarSign,
  TrendingUp,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Eye,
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
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import {
  CustomerLookupModal,
  ProductLookupModal,
  SalVoucherModal,
} from "../components/SalLookupModals"

type TabType = "by_date" | "by_customer" | "by_product" | "ranking"
const PAGE_SIZE = 10

interface SaqNavSnapshot {
  tab: TabType
  page: number
  search: string
  customerFilter: string
  productFilter: string
}

const TAB_FKEY_LABEL: Record<TabType, string> = {
  by_date: "F3",
  by_customer: "F5",
  by_product: "F2",
  ranking: "F9",
}

export default function SAQ110CPage() {
  const router = useRouter()

  const [activeTab, setActiveTab] = useState<TabType>("by_date")
  const [navHistory, setNavHistory] = useState<SaqNavSnapshot[]>([])
  const previousSnapshot = navHistory.length > 0 ? navHistory[navHistory.length - 1] : null
  const [search, setSearch] = useState("")
  const [customerFilter, setCustomerFilter] = useState("")
  const [productFilter, setProductFilter] = useState("")
  const [page, setPage] = useState(1)

  // Data states
  const [loading, setLoading] = useState(false)
  const [dailyItems, setDailyItems] = useState<any[]>([])
  const [customerItems, setCustomerItems] = useState<any[]>([])
  const [productItems, setProductItems] = useState<any[]>([])
  const [rankingItems, setRankingItems] = useState<any[]>([])
  const [summaryKpis, setSummaryKpis] = useState({
    total_deals: 351,
    total_revenue: 62246803.84,
    total_customers: 110,
    total_products: 42,
  })

  // Modal and Selection states
  const [customerLookupOpen, setCustomerLookupOpen] = useState(false)
  const [productLookupOpen, setProductLookupOpen] = useState(false)
  const [voucherModalOpen, setVoucherModalOpen] = useState(false)
  const [selectedVoucher, setSelectedVoucher] = useState<any>(null)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  const handleOpenVoucher = (row: any) => {
    if (!row) return
    setSelectedVoucher(row)
    setVoucherModalOpen(true)
  }

  const pushSnapshot = () => {
    setNavHistory((prev) => [
      ...prev,
      {
        tab: activeTab,
        page,
        search,
        customerFilter,
        productFilter,
      },
    ])
  }

  const handleDrillDownCustomer = (custCode: string) => {
    if (!custCode) return
    pushSnapshot()
    setCustomerFilter(custCode.trim())
    setActiveTab("by_date")
    setPage(1)
  }

  const handleDrillDownProduct = (prodCode: string) => {
    if (!prodCode) return
    pushSnapshot()
    setProductFilter(prodCode.trim())
    setActiveTab("by_date")
    setPage(1)
  }

  const handleBackToPreviousTab = useCallback(
    (targetIdx?: number) => {
      if (navHistory.length === 0) return
      const idx = typeof targetIdx === "number" ? targetIdx : navHistory.length - 1
      const snap = navHistory[idx]
      if (!snap) return
      setNavHistory((prev) => prev.slice(0, idx))
      setSearch(snap.search)
      setCustomerFilter(snap.customerFilter)
      setProductFilter(snap.productFilter)
      setActiveTab(snap.tab)
      setPage(snap.page)
    },
    [navHistory]
  )

  const handleSelectTab = useCallback(
    (targetTab: TabType) => {
      const histIdx = navHistory.map((h) => h.tab).lastIndexOf(targetTab)
      if (histIdx !== -1) {
        handleBackToPreviousTab(histIdx)
        return
      }
      if (navHistory.length > 0) {
        const root = navHistory[0]
        setSearch(root.search)
        setCustomerFilter(root.customerFilter)
        setProductFilter(root.productFilter)
        setNavHistory([])
      }
      setActiveTab(targetTab)
      setPage(1)
    },
    [navHistory, handleBackToPreviousTab]
  )

  // 1. Fetch KPIs
  const fetchKpis = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/sal/kpis")
      if (res.ok) {
        const d = await res.json()
        setSummaryKpis(d)
      }
    } catch (e) {
      console.error(e)
    }
  }, [])

  // 2. Fetch Data according to activeTab
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (search.trim()) q.set("search", search.trim())
      if (customerFilter.trim()) q.set("customer_code", customerFilter.trim())
      if (productFilter.trim()) q.set("product_code", productFilter.trim())
      q.set("limit", "500")

      if (activeTab === "by_date") {
        const res = await fetch(`/api/v1/sal/inquiry?${q.toString()}`)
        if (res.ok) {
          const d = await res.json()
          setDailyItems(d.items || [])
        }
      } else if (activeTab === "by_customer") {
        const res = await fetch(`/api/v1/sal/reports/by-customer?${q.toString()}`)
        if (res.ok) {
          const d = await res.json()
          setCustomerItems(d.items || [])
        }
      } else if (activeTab === "by_product") {
        const res = await fetch(`/api/v1/sal/reports/by-product?${q.toString()}`)
        if (res.ok) {
          const d = await res.json()
          setProductItems(d.items || [])
        }
      } else if (activeTab === "ranking") {
        const res = await fetch("/api/v1/sal/reports/ranking?limit=100")
        if (res.ok) {
          const d = await res.json()
          setRankingItems(d.items || [])
        }
      }
    } catch (err) {
      console.error("Error loading SAQ110 data:", err)
    } finally {
      setLoading(false)
    }
  }, [activeTab, search, customerFilter, productFilter])

  useEffect(() => {
    fetchKpis()
  }, [fetchKpis])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Current active data list
  const currentList = useMemo(() => {
    if (activeTab === "by_date") return dailyItems
    if (activeTab === "by_customer") return customerItems
    if (activeTab === "by_product") return productItems
    return rankingItems
  }, [activeTab, dailyItems, customerItems, productItems, rankingItems])

  // Pagination
  const totalPages = Math.max(1, Math.ceil(currentList.length / PAGE_SIZE))
  const paginatedList = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return currentList.slice(start, start + PAGE_SIZE)
  }, [currentList, page])

  // Total sum
  const totalSalesSum = useMemo(() => {
    return currentList.reduce((acc, it) => {
      const val = Number(it.sales_amount || it.ytd_amount || it.revenue || 0)
      return acc + val
    }, 0)
  }, [currentList])

  // Keyboard shortcuts (F1=Cust, F2=Prod, F3=Date, F5=CustTab, F9=Ranking, F12=Refresh, Enter=Voucher)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (customerLookupOpen || productLookupOpen || voucherModalOpen) return
      if (e.key === "F1") {
        e.preventDefault()
        setCustomerLookupOpen(true)
      } else if (e.key === "F2") {
        e.preventDefault()
        setProductLookupOpen(true)
      } else if (e.key === "F3") {
        e.preventDefault()
        setActiveTab("by_date")
        setPage(1)
      } else if (e.key === "F5") {
        e.preventDefault()
        setActiveTab("by_customer")
        setPage(1)
      } else if (e.key === "F9") {
        e.preventDefault()
        setActiveTab("ranking")
        setPage(1)
      } else if (e.key === "F12") {
        e.preventDefault()
        fetchData()
        fetchKpis()
      } else if (e.key === "Enter") {
        if (selectedRowIndex !== null && paginatedList.length > 0) {
          const localIdx = selectedRowIndex - (page - 1) * PAGE_SIZE
          if (localIdx >= 0 && localIdx < paginatedList.length) {
            e.preventDefault()
            handleOpenVoucher(paginatedList[localIdx])
          }
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [customerLookupOpen, productLookupOpen, voucherModalOpen, selectedRowIndex, page, paginatedList, fetchData, fetchKpis])

  // Excel Export
  const handleExportExcel = () => {
    if (currentList.length === 0) return
    exportReportToExcel({
      reportCode: "SAQ110C",
      reportTitle: `สอบถามข้อมูลระบบวิเคราะห์ขาย (${activeTab})`,
      params: {
        "บริษัท": "99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)",
        "มุมมอง": activeTab,
        "จำนวนรายการ": `${currentList.length} รายการ`,
      },
      headers: ["ลำดับ", "รหัส", "ชื่อรายการ", "จำนวน", "ยอดขาย"],
      rows: currentList.map((it, idx) => [
        idx + 1,
        it.doc_no || it.customer_code || it.product_code || it.code,
        it.product_name || it.customer_name || it.name,
        it.qty || it.deal_count || it.unit_count || it.units_sold || 1,
        it.sales_amount || it.ytd_amount || it.revenue || 0,
      ]),
      summary: { "ยอดขายรวมทั้งสิ้น": formatCurrency(totalSalesSum) },
    })
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-6 text-slate-800 dark:text-slate-100 flex flex-col justify-between">
      <div className="space-y-3 max-w-[1700px] mx-auto w-full">

        {/* ── 1. Header Card (Gold Standard) ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold px-1.5 py-0.5 bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 rounded border border-blue-200 dark:border-blue-800">
                  SAQ110C
                </span>
                <h1 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  สอบถามข้อมูลระบบวิเคราะห์ขาย (Inquiry Sales Analysis Information)
                </h1>
                <Badge variant="outline" className="font-mono text-xs font-semibold px-2 py-0.5 bg-slate-100 text-slate-800 border-slate-300 hidden md:inline-flex">
                  99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)
                </Badge>
                <Badge variant="outline" className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-600 border-slate-300">
                  INQUIRY MODE
                </Badge>
                <span className="text-[10px] text-slate-400 font-mono hidden lg:inline">ISZLIB/SALSRC/SAQ110</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                สอบถามยอดขายรายวัน ยอดขายตามลูกค้า สินค้า และการจัดอันดับยอดขาย (iszdta.BIKSV1 / BIKPM1 / BIKCM1)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              className="border-slate-300 text-xs h-8 flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Excel</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="border-slate-300 text-xs h-8 flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              <span>พิมพ์</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={fetchData}
              disabled={loading}
              className="border-slate-300 text-xs h-8 flex items-center gap-1.5"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              <span>รีเฟรช (F12)</span>
            </Button>
          </div>
        </div>

        {/* ── 2. Metric Cards Banner ── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded p-3 flex items-center gap-3 shadow-sm">
            <div className="w-8 h-8 rounded bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <DollarSign className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] text-slate-500">ยอดขายรวมสุทธิ</div>
              <div className="text-sm font-bold font-mono text-blue-700 dark:text-blue-400">
                {formatCurrency(summaryKpis.total_revenue)}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded p-3 flex items-center gap-3 shadow-sm">
            <div className="w-8 h-8 rounded bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] text-slate-500">จำนวนการขายทั้งหมด</div>
              <div className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100">
                {summaryKpis.total_deals.toLocaleString()} ใบ
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded p-3 flex items-center gap-3 shadow-sm">
            <div className="w-8 h-8 rounded bg-purple-50 text-purple-700 flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] text-slate-500">จำนวนลูกค้าที่ซื้อ</div>
              <div className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100">
                {summaryKpis.total_customers.toLocaleString()} ราย
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded p-3 flex items-center gap-3 shadow-sm">
            <div className="w-8 h-8 rounded bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
              <Package className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] text-slate-500">จำนวนรุ่นสินค้า</div>
              <div className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100">
                {summaryKpis.total_products.toLocaleString()} รุ่น
              </div>
            </div>
          </div>
        </div>

        {/* ── 3. Inquiry Tabs (AS/400 Function Keys) ── */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-300 dark:border-slate-800 px-1 overflow-x-auto">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleSelectTab("by_date")}
              className={cn(
                "px-3.5 py-2 text-xs font-semibold rounded-t border-t border-x transition-colors flex items-center gap-1.5 whitespace-nowrap",
                activeTab === "by_date"
                  ? "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-400 border-b-white dark:border-b-slate-900 -mb-px z-10"
                  : "bg-slate-100 dark:bg-slate-800/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200/60"
              )}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>[F3] ยอดขายตามวันที่ (Sale by Date)</span>
              <span className="text-[10px] font-mono px-1 py-0.2 bg-slate-200 dark:bg-slate-700 rounded ml-1">
                {dailyItems.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab("by_customer")}
              className={cn(
                "px-3.5 py-2 text-xs font-semibold rounded-t border-t border-x transition-colors flex items-center gap-1.5 whitespace-nowrap",
                activeTab === "by_customer"
                  ? "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-400 border-b-white dark:border-b-slate-900 -mb-px z-10"
                  : "bg-slate-100 dark:bg-slate-800/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200/60"
              )}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>[F5] วิเคราะห์ตามลูกค้า (Sale by Cust)</span>
              <span className="text-[10px] font-mono px-1 py-0.2 bg-slate-200 dark:bg-slate-700 rounded ml-1">
                {customerItems.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab("by_product")}
              className={cn(
                "px-3.5 py-2 text-xs font-semibold rounded-t border-t border-x transition-colors flex items-center gap-1.5 whitespace-nowrap",
                activeTab === "by_product"
                  ? "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-400 border-b-white dark:border-b-slate-900 -mb-px z-10"
                  : "bg-slate-100 dark:bg-slate-800/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200/60"
              )}
            >
              <Package className="w-3.5 h-3.5" />
              <span>[F2] ยอดขายตามสินค้า (Sale by Prod)</span>
              <span className="text-[10px] font-mono px-1 py-0.2 bg-slate-200 dark:bg-slate-700 rounded ml-1">
                {productItems.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab("ranking")}
              className={cn(
                "px-3.5 py-2 text-xs font-semibold rounded-t border-t border-x transition-colors flex items-center gap-1.5 whitespace-nowrap",
                activeTab === "ranking"
                  ? "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-400 border-b-white dark:border-b-slate-900 -mb-px z-10"
                  : "bg-slate-100 dark:bg-slate-800/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200/60"
              )}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>[F9] อันดับยอดขาย (Ranking Analysis)</span>
              <span className="text-[10px] font-mono px-1 py-0.2 bg-slate-200 dark:bg-slate-700 rounded ml-1">
                {rankingItems.length}
              </span>
            </button>
          </div>
          {previousSnapshot && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleBackToPreviousTab()}
              className="h-7 text-xs border-blue-300 bg-blue-50/70 hover:bg-blue-100 text-blue-700 font-semibold flex items-center gap-1 shrink-0 mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>กลับหน้า {TAB_FKEY_LABEL[previousSnapshot.tab]}</span>
            </Button>
          )}
        </div>

        {/* ── 3.1 Filters Bar with F4 Lookups ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs shadow-sm">
          <div className="flex items-center gap-2 flex-1 max-w-sm">
            <div className="relative w-full">
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="ค้นหาข้อความ, เลขที่, ชื่อ, แชสซี..."
                className="h-7 text-xs pl-7 bg-white dark:bg-slate-800 border-slate-300"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Customer filter with F4 lookup */}
            <div className="flex items-center gap-1">
              <span className="text-slate-500 font-medium">ลูกค้า:</span>
              <div className="flex items-center">
                <Input
                  value={customerFilter}
                  onChange={(e) => {
                    setCustomerFilter(e.target.value)
                    setPage(1)
                  }}
                  placeholder="รหัสลูกค้า"
                  className="h-7 w-28 text-xs font-mono border-r-0 rounded-r-none border-slate-300"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCustomerLookupOpen(true)}
                  className="h-7 px-2 border-slate-300 rounded-l-none bg-slate-100 hover:bg-slate-200 text-xs font-mono"
                  title="ค้นหาลูกค้า (F1 / F4)"
                >
                  F4
                </Button>
              </div>
              {customerFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomerFilter("")
                    setPage(1)
                  }}
                  className="text-slate-400 hover:text-slate-600 text-xs ml-0.5"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Product filter with F4 lookup */}
            <div className="flex items-center gap-1 ml-2">
              <span className="text-slate-500 font-medium">สินค้า:</span>
              <div className="flex items-center">
                <Input
                  value={productFilter}
                  onChange={(e) => {
                    setProductFilter(e.target.value)
                    setPage(1)
                  }}
                  placeholder="รหัสสินค้า"
                  className="h-7 w-28 text-xs font-mono border-r-0 rounded-r-none border-slate-300"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setProductLookupOpen(true)}
                  className="h-7 px-2 border-slate-300 rounded-l-none bg-slate-100 hover:bg-slate-200 text-xs font-mono"
                  title="ค้นหาสินค้า (F2 / F4)"
                >
                  F4
                </Button>
              </div>
              {productFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setProductFilter("")
                    setPage(1)
                  }}
                  className="text-slate-400 hover:text-slate-600 text-xs ml-0.5"
                >
                  ✕
                </button>
              )}
            </div>

            {(search || customerFilter || productFilter) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("")
                  setCustomerFilter("")
                  setProductFilter("")
                  setPage(1)
                }}
                className="h-7 text-xs text-red-600 hover:bg-red-50"
              >
                ล้างตัวกรอง
              </Button>
            )}
          </div>
        </div>

        {/* ── 4. Main Data Table Container ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-100 dark:bg-slate-800/80">
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                    ลำดับ
                  </TableHead>

                  {/* Dynamic Headers */}
                  {activeTab === "by_date" && (
                    <>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700">วันที่ขาย</TableHead>
                      <TableHead className="w-32 text-center text-xs font-bold text-slate-700">เลขที่เอกสาร</TableHead>
                      <TableHead className="w-44 text-center text-xs font-bold text-slate-700">เลขคัสซี/ตัวถัง</TableHead>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700">รหัสสินค้า</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">ชื่อสินค้า/รุ่น</TableHead>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700">รหัสลูกค้า</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">ชื่อลูกค้า</TableHead>
                      <TableHead className="w-32 text-right text-xs font-bold text-slate-700">ยอดขายรวม</TableHead>
                    </>
                  )}

                  {activeTab === "by_customer" && (
                    <>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700">รหัสลูกค้า</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">ชื่อลูกค้า</TableHead>
                      <TableHead className="w-24 text-center text-xs font-bold text-slate-700">จำนวนบิล</TableHead>
                      <TableHead className="w-24 text-center text-xs font-bold text-slate-700">จำนวนคัน</TableHead>
                      <TableHead className="w-36 text-right text-xs font-bold text-slate-700">ยอดขายเดือนนี้</TableHead>
                      <TableHead className="w-36 text-right text-xs font-bold text-slate-700">ยอดขายสะสมทั้งปี</TableHead>
                      <TableHead className="w-24 text-center text-xs font-bold text-slate-700">สัดส่วน (%)</TableHead>
                    </>
                  )}

                  {activeTab === "by_product" && (
                    <>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700">รหัสสินค้า</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">ชื่อสินค้า/รุ่น</TableHead>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700">จำนวนที่ขาย</TableHead>
                      <TableHead className="w-32 text-right text-xs font-bold text-slate-700">ราคาเฉลี่ย</TableHead>
                      <TableHead className="w-36 text-right text-xs font-bold text-slate-700">ยอดขายเดือนนี้</TableHead>
                      <TableHead className="w-36 text-right text-xs font-bold text-slate-700">ยอดขายสะสมทั้งปี</TableHead>
                      <TableHead className="w-24 text-center text-xs font-bold text-slate-700">สัดส่วน (%)</TableHead>
                    </>
                  )}

                  {activeTab === "ranking" && (
                    <>
                      <TableHead className="w-20 text-center text-xs font-bold text-slate-700">อันดับ</TableHead>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700">รหัส</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">ชื่อรายการ</TableHead>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700">จำนวนหน่วย</TableHead>
                      <TableHead className="w-36 text-right text-xs font-bold text-slate-700">ยอดขายรวม</TableHead>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700">ส่วนแบ่ง (%)</TableHead>
                      <TableHead className="w-28 text-center text-xs font-bold text-slate-700">ส่วนแบ่งสะสม</TableHead>
                    </>
                  )}
                </TableRow>
              </TableHeader>

              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-12 text-xs text-slate-400">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                      กำลังโหลดข้อมูล...
                    </TableCell>
                  </TableRow>
                ) : paginatedList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-12 text-xs text-slate-400">
                      ไม่พบข้อมูลตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedList.map((it, idx) => {
                    const globalIdx = (page - 1) * PAGE_SIZE + idx
                    const isSelected = selectedRowIndex === globalIdx
                    return (
                      <TableRow
                        key={idx}
                        onClick={() => setSelectedRowIndex(globalIdx)}
                        onDoubleClick={(e) => {
                          e.stopPropagation()
                          setSelectedRowIndex(globalIdx)
                          handleOpenVoucher(it)
                        }}
                        title="ดับเบิลคลิก หรือกด Enter เพื่อดูรายละเอียดและพิมพ์เอกสาร"
                        className={cn(
                          "h-8 py-1 cursor-pointer transition-colors border-b border-slate-200 dark:border-slate-800 text-xs",
                          isSelected
                            ? "bg-blue-50/90 dark:bg-blue-950/60 font-medium"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        )}
                      >
                        <TableCell className="text-center text-slate-400 py-1">
                          {globalIdx + 1}
                        </TableCell>

                        {activeTab === "by_date" && (
                          <>
                            <TableCell className="text-center font-mono py-1">{it.sale_date}</TableCell>
                            <TableCell className="text-center font-mono font-medium py-1">{it.doc_no}</TableCell>
                            <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400 py-1">
                              {it.chassis_no}
                            </TableCell>
                            <TableCell className="text-center font-mono py-1">{it.product_code}</TableCell>
                            <TableCell className="py-1">{it.product_name}</TableCell>
                            <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400 py-1">
                              {it.customer_code}
                            </TableCell>
                            <TableCell className="py-1">{it.customer_name}</TableCell>
                            <TableCell className="text-right font-mono font-bold py-1">
                              {formatCurrency(it.sales_amount)}
                            </TableCell>
                          </>
                        )}

                        {activeTab === "by_customer" && (
                          <>
                            <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleDrillDownCustomer(it.customer_code)
                                }}
                                className="underline hover:text-blue-900 cursor-pointer"
                                title="คลิกเพื่อดูรายการขายของลูกค้ารายนี้ (F3)"
                              >
                                {it.customer_code}
                              </button>
                            </TableCell>
                            <TableCell className="font-medium py-1">{it.customer_name}</TableCell>
                            <TableCell className="text-center font-mono py-1">{it.deal_count}</TableCell>
                            <TableCell className="text-center font-mono py-1">{it.total_qty}</TableCell>
                            <TableCell className="text-right font-mono py-1">{formatCurrency(it.mtd_amount)}</TableCell>
                            <TableCell className="text-right font-mono font-bold text-blue-700 dark:text-blue-400 py-1">
                              {formatCurrency(it.ytd_amount)}
                            </TableCell>
                            <TableCell className="text-center font-mono text-emerald-600 font-medium py-1">
                              {it.contribution_pct}
                            </TableCell>
                          </>
                        )}

                        {activeTab === "by_product" && (
                          <>
                            <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleDrillDownProduct(it.product_code)
                                }}
                                className="underline hover:text-blue-900 cursor-pointer"
                                title="คลิกเพื่อดูรายการขายของสินค้ารุ่นนี้ (F3)"
                              >
                                {it.product_code}
                              </button>
                            </TableCell>
                            <TableCell className="font-medium py-1">{it.product_name}</TableCell>
                            <TableCell className="text-center font-mono py-1">{it.unit_count}</TableCell>
                            <TableCell className="text-right font-mono py-1">{formatCurrency(it.avg_price)}</TableCell>
                            <TableCell className="text-right font-mono py-1">{formatCurrency(it.mtd_amount)}</TableCell>
                            <TableCell className="text-right font-mono font-bold text-blue-700 dark:text-blue-400 py-1">
                              {formatCurrency(it.ytd_amount)}
                            </TableCell>
                            <TableCell className="text-center font-mono text-emerald-600 font-medium py-1">
                              {it.contribution_pct}
                            </TableCell>
                          </>
                        )}

                        {activeTab === "ranking" && (
                          <>
                            <TableCell className="text-center font-mono font-bold text-sm text-slate-800 dark:text-slate-100 py-1">
                              {it.rank}
                            </TableCell>
                            <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400 py-1">
                              {it.code}
                            </TableCell>
                            <TableCell className="font-medium py-1">{it.name}</TableCell>
                            <TableCell className="text-center font-mono py-1">{it.units_sold}</TableCell>
                            <TableCell className="text-right font-mono font-bold text-blue-700 dark:text-blue-400 py-1">
                              {formatCurrency(it.revenue)}
                            </TableCell>
                            <TableCell className="text-center font-mono text-emerald-600 font-medium py-1">
                              {it.market_share_pct}
                            </TableCell>
                            <TableCell className="text-center font-mono text-slate-500 py-1">
                              {it.cumulative_pct}
                            </TableCell>
                          </>
                        )}
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Footer */}
          <div className="bg-slate-100 dark:bg-slate-800/90 border-t border-slate-300 dark:border-slate-700 px-4 py-2.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              จำนวน: {currentList.length} รายการ
            </span>
            <div className="flex items-center gap-6">
              <div>
                <span className="text-slate-500 mr-2">ยอดรวม:</span>
                <strong className="font-mono text-blue-700 dark:text-blue-400 text-sm">
                  {formatCurrency(totalSalesSum)}
                </strong>{" "}
                บาท
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (selectedRowIndex !== null) {
                      const localIdx = selectedRowIndex - (page - 1) * PAGE_SIZE
                      if (localIdx >= 0 && localIdx < paginatedList.length) {
                        handleOpenVoucher(paginatedList[localIdx])
                        return
                      }
                    }
                    if (paginatedList.length > 0) {
                      handleOpenVoucher(paginatedList[0])
                    }
                  }}
                  className="h-7 text-xs border-blue-300 text-blue-700 hover:bg-blue-50 flex items-center gap-1 mr-1"
                >
                  <Eye className="w-3.5 h-3.5 text-blue-600" />
                  <span>ดูรายละเอียด (Enter)</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-6 w-6 p-0"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </Button>
                <span className="font-mono px-2 text-xs">
                  {page} / {totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-6 w-6 p-0"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* ── 5. AS/400 Function Keys Bar ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded px-4 py-2 flex flex-wrap items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              F1=ค้นหาลูกค้า
            </span>
            <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              F2=ค้นหาสินค้า
            </span>
            <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              F3=ยอดขายตามวันที่
            </span>
            <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              F5=ยอดขายตามลูกค้า
            </span>
            <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              F9=จัดอันดับยอดขาย
            </span>
            <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              F12=รีเฟรช
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-[11px] text-slate-400">
              IBM AS/400 (iSeries) ISZLIB/SALSRC/SAQ110 Modernized
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push("/sales-analysis")}
              className="h-7 text-xs text-slate-600 dark:text-slate-300 border-slate-300 hover:bg-slate-100"
            >
              ออก (F3)
            </Button>
          </div>
        </div>

      </div>

      {/* F4 Lookup Modals & Voucher Dialog */}
      <CustomerLookupModal
        open={customerLookupOpen}
        onOpenChange={setCustomerLookupOpen}
        onSelect={(cust) => {
          setCustomerFilter(cust.customer_code)
          setPage(1)
        }}
      />

      <ProductLookupModal
        open={productLookupOpen}
        onOpenChange={setProductLookupOpen}
        onSelect={(prod) => {
          setProductFilter(prod.product_code)
          setPage(1)
        }}
      />

      <SalVoucherModal
        open={voucherModalOpen}
        onOpenChange={setVoucherModalOpen}
        data={selectedVoucher}
        programCode="SAQ110C"
      />
    </div>
  )
}
