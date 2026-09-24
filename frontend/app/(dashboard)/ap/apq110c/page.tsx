"use client"

import React, { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ArrowLeft,
  ChevronLeft, ChevronRight,
  FileText, Printer, FileSpreadsheet,
  Building2, Receipt, Clock, DollarSign,
  TrendingUp, CreditCard, UserCheck, ShieldCheck
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"
const PAGE_SIZE = 10

type TabType = "vendors" | "outstanding" | "statement" | "summary" | "profile"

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

interface OutstandingItem {
  status: string
  vendor_code: string
  account_type: string
  doc_code: string
  doc_no: string
  doc_date: number
  po_no: number
  payment_type: string | null
  bank_code: string | null
  cheque_no: string | null
  cheque_due_date: number
  doc_due_date: number
  doc_amount: number
  balance_amount: number
  doc_date_formatted: string
  cheque_due_date_formatted: string
  doc_due_date_formatted: string
}

interface StatementItem {
  status: string
  vendor_code: string
  account_type: string
  doc_code: string
  doc_no: string
  doc_date: number
  po_no: number
  payment_type: string | null
  bank_code: string | null
  cheque_no: string | null
  cheque_due_date: number
  doc_due_date: number
  dr_cr_amount: number
  balance_amount: number
  running_balance: number
  doc_date_formatted: string
  cheque_due_date_formatted: string
  doc_due_date_formatted: string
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

export default function APQ110CPage() {
  const router = useRouter()

  // ── States ──
  const [activeTab, setActiveTab] = useState<TabType>("vendors")
  const [vendors, setVendors] = useState<VendorItem[]>([])
  const [loadingVendors, setLoadingVendors] = useState(true)
  const [totalVendors, setTotalVendors] = useState(0)
  const [selectedVendorIndex, setSelectedVendorIndex] = useState<number>(0)
  const [page, setPage] = useState(1)

  // Search filter
  const [filterSearch, setFilterSearch] = useState("")
  const [filterVendorType, setFilterVendorType] = useState("ALL")

  // Selected Vendor details
  const selectedVendor = useMemo(() => {
    return vendors[selectedVendorIndex] || null
  }, [vendors, selectedVendorIndex])

  // Sub-inquiry states
  const [outstandingItems, setOutstandingItems] = useState<OutstandingItem[]>([])
  const [loadingOutstanding, setLoadingOutstanding] = useState(false)
  const [outstandingTotal, setOutstandingTotal] = useState(0)

  const [statementItems, setStatementItems] = useState<StatementItem[]>([])
  const [loadingStatement, setLoadingStatement] = useState(false)

  const [summaryData, setSummaryData] = useState<SummaryData | null>(null)
  const [loadingSummary, setLoadingSummary] = useState(false)

  const [profileData, setProfileData] = useState<VendorProfile | null>(null)
  const [loadingProfile, setLoadingProfile] = useState(false)

  // ── Fetch Vendors (F1 - Search Name / SCRDA01) ──
  const fetchVendors = useCallback(async () => {
    setLoadingVendors(true)
    try {
      const params = new URLSearchParams()
      if (filterSearch) params.append("search", filterSearch)
      if (filterVendorType && filterVendorType !== "ALL") params.append("vendor_type", filterVendorType)
      params.append("limit", "500")

      const res = await fetch(`${API_BASE}/api/v1/ap/vendors?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setVendors(data.items || [])
        setTotalVendors(data.total || 0)
        setSelectedVendorIndex(0)
      }
    } catch (err) {
      console.error("Failed to fetch vendors", err)
    } finally {
      setLoadingVendors(false)
    }
  }, [filterSearch, filterVendorType])

  useEffect(() => {
    fetchVendors()
  }, [fetchVendors])

  // ── Fetch Sub-Inquiries when Selected Vendor or Tab changes ──
  useEffect(() => {
    if (!selectedVendor) return
    const code = selectedVendor.vendor_code

    if (activeTab === "outstanding") {
      setLoadingOutstanding(true)
      fetch(`${API_BASE}/api/v1/ap/vendors/${code}/outstanding`)
        .then(r => r.ok ? r.json() : null)
        .then(data => {
          if (data) {
            setOutstandingItems(data.items || [])
            setOutstandingTotal(data.total_balance_amount || 0)
          }
        })
        .finally(() => setLoadingOutstanding(false))
    } else if (activeTab === "statement") {
      setLoadingStatement(true)
      fetch(`${API_BASE}/api/v1/ap/vendors/${code}/statement`)
        .then(r => r.ok ? r.json() : null)
        .then(data => {
          if (data) {
            setStatementItems(data.items || [])
          }
        })
        .finally(() => setLoadingStatement(false))
    } else if (activeTab === "summary") {
      setLoadingSummary(true)
      fetch(`${API_BASE}/api/v1/ap/vendors/${code}/summary`)
        .then(r => r.ok ? r.json() : null)
        .then(data => {
          if (data) setSummaryData(data)
        })
        .finally(() => setLoadingSummary(false))
    } else if (activeTab === "profile") {
      setLoadingProfile(true)
      fetch(`${API_BASE}/api/v1/ap/vendors/${code}/fix-info`)
        .then(r => r.ok ? r.json() : null)
        .then(data => {
          if (data) setProfileData(data)
        })
        .finally(() => setLoadingProfile(false))
    }
  }, [selectedVendor, activeTab])

  // ── Pagination for Main Table ──
  const totalPages = Math.max(1, Math.ceil(vendors.length / PAGE_SIZE))
  const paginatedVendors = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return vendors.slice(start, start + PAGE_SIZE)
  }, [vendors, page])

  // ── Keyboard Shortcuts (F1, F3, F5, F6, F7, F8, F12) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/ap")
      } else if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("vendors")
      } else if (e.key === "F5") {
        e.preventDefault()
        setActiveTab("profile")
      } else if (e.key === "F6") {
        e.preventDefault()
        setActiveTab("outstanding")
      } else if (e.key === "F7") {
        e.preventDefault()
        setActiveTab("statement")
      } else if (e.key === "F8") {
        e.preventDefault()
        setActiveTab("summary")
      } else if (e.key === "F12") {
        e.preventDefault()
        fetchVendors()
      } else if (activeTab === "vendors") {
        if (e.key === "ArrowDown") {
          e.preventDefault()
          setSelectedVendorIndex(prev => Math.min(prev + 1, vendors.length - 1))
        } else if (e.key === "ArrowUp") {
          e.preventDefault()
          setSelectedVendorIndex(prev => Math.max(prev - 1, 0))
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [activeTab, fetchVendors, router, vendors.length])

  // ── Export Handlers ──
  const handleExportExcel = () => {
    if (activeTab === "vendors") {
      exportReportToExcel({
        reportCode: "APQ110C",
        reportTitle: "สอบถามข้อมูลเจ้าหนี้การค้า (Inquiry A/P Vendors List)",
        params: { "ค้นหา": filterSearch || "ทั้งหมด" },
        headers: ["ลำดับ", "สถานะ", "รหัสเจ้าหนี้", "ชื่อภาษาไทย", "ชื่อภาษาอังกฤษ", "ที่อยู่", "รหัสไปรษณีย์", "ประเภท", "ผู้ติดต่อ", "วันที่เริ่ม"],
        rows: vendors.map((v, idx) => [
          idx + 1,
          v.status === "A" ? "ใช้งาน" : "ยกเลิก",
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
    } else if (activeTab === "outstanding") {
      exportReportToExcel({
        reportCode: "APQ110C_OUT",
        reportTitle: `ยอดหนี้คงค้างเจ้าหนี้ ${selectedVendor?.vendor_code} ${selectedVendor?.thai_name}`,
        params: { "รหัสเจ้าหนี้": selectedVendor?.vendor_code || "-" },
        headers: ["ลำดับ", "เลขที่ใบกำกับ", "วันที่ใบกำกับ", "วันครบกำหนด", "เลขที่เช็ค", "วันที่เช็ค", "ยอดหนี้", "ยอดคงค้าง"],
        rows: outstandingItems.map((it, idx) => [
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

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-6 text-slate-800 dark:text-slate-100 flex flex-col justify-between">
      <div className="space-y-3 max-w-[1700px] mx-auto w-full">

        {/* ── 1. Header Card (APM120 Gold Standard) ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push("/ap")}
              className="border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs h-8 flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>กลับเมนูหลัก</span>
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold px-1.5 py-0.5 bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 rounded border border-blue-200 dark:border-blue-800">
                  APQ110C
                </span>
                <h1 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  สอบถามข้อมูลระบบเจ้าหนี้ (Inquiry A/P Information By Vendor)
                </h1>
                <Badge variant="outline" className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-600 border-slate-300">
                  INQUIRY MODE
                </Badge>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                สอบถามข้อมูลหลัก หนี้คงค้าง ความเคลื่อนไหว และสรุปยอดบัญชีเจ้าหนี้ (iszdta.BIKVM1 / BIKYM1 / BIKYM3)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={fetchVendors}
              disabled={loadingVendors}
              className="border-slate-300 dark:border-slate-700 text-xs h-8 flex items-center gap-1.5"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loadingVendors && "animate-spin")} />
              <span>รีเฟรช (F12)</span>
            </Button>
          </div>
        </div>

        {/* ── 2. Filter Bar & Search ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-2.5 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div className="md:col-span-2 flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">ค้นหารหัส / ชื่อเจ้าหนี้ / ที่อยู่:</label>
              <div className="relative">
                <Input
                  value={filterSearch}
                  onChange={(e) => { setFilterSearch(e.target.value); setPage(1); }}
                  placeholder="พิมพ์รหัสเจ้าหนี้, ชื่อบริษัท หรือ ที่อยู่..."
                  className="h-8 text-xs pl-7 bg-white dark:bg-slate-800 border-slate-300"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2.5" />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">ประเภทเจ้าหนี้ (Vendor Type):</label>
              <select
                value={filterVendorType}
                onChange={(e) => { setFilterVendorType(e.target.value); setPage(1); }}
                className="h-8 text-xs border border-slate-300 rounded px-2 bg-white dark:bg-slate-800"
              >
                <option value="ALL">-- ทุกประเภท --</option>
                <option value="01">01 ผู้ผลิต / จำหน่ายหลัก</option>
                <option value="02">02 อะไหล่และอุปกรณ์</option>
                <option value="03">03 อู่ซ่อมสีและตัวถัง</option>
                <option value="04">04 บริการทั่วไป / อื่นๆ</option>
              </select>
            </div>

            <div>
              <Button type="button" size="sm" onClick={fetchVendors} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-8 font-medium">
                ค้นหา (F5)
              </Button>
            </div>
          </div>
        </div>

        {/* ── 3. Inquiry Tabs (AS/400 Function Keys) ── */}
        <div className="flex items-center gap-1 border-b border-slate-300 dark:border-slate-800 px-1">
          <button
            type="button"
            onClick={() => setActiveTab("vendors")}
            className={cn(
              "px-3.5 py-2 text-xs font-semibold rounded-t border-t border-x transition-colors flex items-center gap-1.5",
              activeTab === "vendors"
                ? "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-400 border-b-white dark:border-b-slate-900 -mb-px z-10"
                : "bg-slate-100 dark:bg-slate-800/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200/60"
            )}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>[F1] รายชื่อเจ้าหนี้การค้า</span>
            <span className="text-[10px] font-mono px-1 py-0.2 bg-slate-200 dark:bg-slate-700 rounded ml-1">
              {vendors.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("outstanding")}
            className={cn(
              "px-3.5 py-2 text-xs font-semibold rounded-t border-t border-x transition-colors flex items-center gap-1.5",
              activeTab === "outstanding"
                ? "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-400 border-b-white dark:border-b-slate-900 -mb-px z-10"
                : "bg-slate-100 dark:bg-slate-800/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200/60"
            )}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>[F6] หนี้คงค้าง</span>
            {selectedVendor && (
              <span className="text-[10px] font-mono px-1.5 py-0.2 bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 rounded ml-1">
                {selectedVendor.vendor_code}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("statement")}
            className={cn(
              "px-3.5 py-2 text-xs font-semibold rounded-t border-t border-x transition-colors flex items-center gap-1.5",
              activeTab === "statement"
                ? "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-400 border-b-white dark:border-b-slate-900 -mb-px z-10"
                : "bg-slate-100 dark:bg-slate-800/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200/60"
            )}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>[F7] รายการเคลื่อนไหวบัญชี</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("summary")}
            className={cn(
              "px-3.5 py-2 text-xs font-semibold rounded-t border-t border-x transition-colors flex items-center gap-1.5",
              activeTab === "summary"
                ? "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-400 border-b-white dark:border-b-slate-900 -mb-px z-10"
                : "bg-slate-100 dark:bg-slate-800/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200/60"
            )}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>[F8] สรุปยอดบัญชี</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("profile")}
            className={cn(
              "px-3.5 py-2 text-xs font-semibold rounded-t border-t border-x transition-colors flex items-center gap-1.5",
              activeTab === "profile"
                ? "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-400 border-b-white dark:border-b-slate-900 -mb-px z-10"
                : "bg-slate-100 dark:bg-slate-800/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200/60"
            )}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>[F5] ข้อมูลทั่วไปเจ้าหนี้</span>
          </button>
        </div>

        {/* ── 4. Main Tab Content ── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm overflow-hidden flex flex-col">

          {/* Tab 1: Vendor List (F1) */}
          {activeTab === "vendors" && (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                    <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                      <TableHead className="py-1 px-2.5 w-12 text-center">ลำดับ</TableHead>
                      <TableHead className="py-1 px-2 w-16 text-center">สถานะ</TableHead>
                      <TableHead className="py-1 px-2.5 w-24 text-center">รหัสเจ้าหนี้</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[220px]">ชื่อภาษาไทย</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[200px]">ชื่อภาษาอังกฤษ</TableHead>
                      <TableHead className="py-1 px-2.5 min-w-[300px]">ที่อยู่เจ้าหนี้</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-center">รหัส ปณ.</TableHead>
                      <TableHead className="py-1 px-2 w-20 text-center">ประเภท</TableHead>
                      <TableHead className="py-1 px-2 w-24 text-center">ผู้ติดต่อ</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {loadingVendors ? (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center py-10 text-slate-500">
                          กำลังค้นหาข้อมูลเจ้าหนี้การค้า...
                        </TableCell>
                      </TableRow>
                    ) : vendors.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center py-10 text-slate-500">
                          ไม่พบข้อมูลเจ้าหนี้ตามเงื่อนไข
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedVendors.map((v, idx) => {
                        const globalIdx = (page - 1) * PAGE_SIZE + idx
                        const isSelected = globalIdx === selectedVendorIndex
                        const rowNum = globalIdx + 1
                        return (
                          <TableRow
                            key={v.vendor_code}
                            onClick={() => setSelectedVendorIndex(globalIdx)}
                            onDoubleClick={() => setActiveTab("outstanding")}
                            className={cn(
                              "cursor-pointer transition-colors divide-x divide-slate-100 dark:divide-slate-800/60 h-8",
                              isSelected
                                ? "bg-blue-50/90 dark:bg-blue-950/50 ring-1 ring-blue-500/50"
                                : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                            )}
                          >
                            <TableCell className="py-1 px-2.5 text-center font-mono text-slate-500">{rowNum}</TableCell>
                            <TableCell className="py-1 px-2 text-center">
                              <Badge variant="outline" className={cn(
                                "text-[10px] px-1 py-0",
                                v.status === "A" ? "bg-emerald-50 text-emerald-700 border-emerald-300" : "bg-rose-50 text-rose-700 border-rose-300"
                              )}>
                                {v.status === "A" ? "ใช้งาน" : "ยกเลิก"}
                              </Badge>
                            </TableCell>
                            <TableCell className="py-1 px-2.5 text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                              {v.vendor_code}
                            </TableCell>
                            <TableCell className="py-1 px-2.5 font-medium truncate max-w-[240px]" title={v.thai_name}>
                              {v.thai_name}
                            </TableCell>
                            <TableCell className="py-1 px-2.5 truncate max-w-[220px] text-slate-600 dark:text-slate-400" title={v.eng_name}>
                              {v.eng_name || "-"}
                            </TableCell>
                            <TableCell className="py-1 px-2.5 truncate max-w-[320px] text-slate-600 dark:text-slate-400" title={v.full_address}>
                              {v.full_address || "-"}
                            </TableCell>
                            <TableCell className="py-1 px-2 text-center font-mono text-slate-600">{v.zip_code || "-"}</TableCell>
                            <TableCell className="py-1 px-2 text-center font-mono">{v.vendor_type || "-"}</TableCell>
                            <TableCell className="py-1 px-2 text-center text-slate-600">{v.contact_person || "-"}</TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination */}
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="text-slate-600">
                  แสดง {vendors.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง {Math.min(page * PAGE_SIZE, vendors.length)} จากทั้งหมด <span className="font-bold">{vendors.length}</span> ราย
                  {selectedVendor && (
                    <span className="ml-3 font-semibold text-blue-700">
                      (เลือก: {selectedVendor.vendor_code} — {selectedVendor.thai_name})
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))} className="h-7 text-xs">
                    <ChevronLeft className="w-3.5 h-3.5" /> ก่อนหน้า
                  </Button>
                  <span className="px-2 font-medium font-mono text-slate-700">หน้า {page} / {totalPages}</span>
                  <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))} className="h-7 text-xs">
                    ถัดไป <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </>
          )}

          {/* Tab 2: A/P Outstanding (F6) */}
          {activeTab === "outstanding" && (
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between bg-blue-50/70 dark:bg-blue-950/40 p-3 rounded border border-blue-200 dark:border-blue-900">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-blue-600 text-white rounded">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      หนี้คงค้างของเจ้าหนี้: <span className="font-mono text-blue-700 dark:text-blue-400">{selectedVendor?.vendor_code}</span> — {selectedVendor?.thai_name}
                    </h2>
                    <p className="text-xs text-slate-500">
                      รายการใบแจ้งหนี้และเช็คล่วงหน้าที่ยังไม่ตัดชำระครบ (iszdta.BIKYM1)
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-500">ยอดหนี้คงค้างรวม</span>
                  <div className="text-lg font-mono font-bold text-rose-700 dark:text-rose-400">
                    {formatCurrency(outstandingTotal)} บาท
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded">
                <Table>
                  <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                    <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                      <TableHead className="py-1 px-2.5 w-12 text-center">ลำดับ</TableHead>
                      <TableHead className="py-1 px-2 w-16 text-center">ประเภท</TableHead>
                      <TableHead className="py-1 px-2.5 w-32 text-center">เลขที่ใบกำกับ</TableHead>
                      <TableHead className="py-1 px-2 w-24 text-center">วันที่ใบกำกับ</TableHead>
                      <TableHead className="py-1 px-2 w-24 text-center">วันครบกำหนด</TableHead>
                      <TableHead className="py-1 px-2.5 w-28 text-center">เลขที่เช็ค</TableHead>
                      <TableHead className="py-1 px-2 w-24 text-center">วันที่เช็ค</TableHead>
                      <TableHead className="py-1 px-2.5 w-32 text-right">ยอดหนี้ตามเอกสาร</TableHead>
                      <TableHead className="py-1 px-2.5 w-32 text-right">ยอดคงค้างสุทธิ</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {loadingOutstanding ? (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center py-8 text-slate-500">
                          กำลังดึงข้อมูลหนี้คงค้าง...
                        </TableCell>
                      </TableRow>
                    ) : outstandingItems.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center py-8 text-slate-500">
                          ไม่มีหนี้คงค้างสำหรับเจ้าหนี้รายนี้ (ชำระครบถ้วน)
                        </TableCell>
                      </TableRow>
                    ) : (
                      outstandingItems.map((it, idx) => (
                        <TableRow key={idx} className="h-8 hover:bg-slate-50 divide-x divide-slate-100">
                          <TableCell className="py-1 px-2.5 text-center font-mono text-slate-500">{idx + 1}</TableCell>
                          <TableCell className="py-1 px-2 text-center font-mono">{it.doc_code || "-"}</TableCell>
                          <TableCell className="py-1 px-2.5 text-center font-mono font-medium">{it.doc_no}</TableCell>
                          <TableCell className="py-1 px-2 text-center font-mono">{it.doc_date_formatted || "-"}</TableCell>
                          <TableCell className="py-1 px-2 text-center font-mono text-rose-600">{it.doc_due_date_formatted || "-"}</TableCell>
                          <TableCell className="py-1 px-2.5 text-center font-mono">{it.cheque_no || "-"}</TableCell>
                          <TableCell className="py-1 px-2 text-center font-mono">{it.cheque_due_date_formatted || "-"}</TableCell>
                          <TableCell className="py-1 px-2.5 text-right font-mono text-slate-700">{formatCurrency(it.doc_amount)}</TableCell>
                          <TableCell className="py-1 px-2.5 text-right font-mono font-bold text-rose-700">{formatCurrency(it.balance_amount)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* Tab 3: A/P Statement (F7) */}
          {activeTab === "statement" && (
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-800/60 p-3 rounded border border-slate-200 dark:border-slate-700">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-indigo-600 text-white rounded">
                    <Receipt className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      รายการเคลื่อนไหวบัญชีเจ้าหนี้: <span className="font-mono text-blue-700 dark:text-blue-400">{selectedVendor?.vendor_code}</span> — {selectedVendor?.thai_name}
                    </h2>
                    <p className="text-xs text-slate-500">
                      ประวัติการตั้งหนี้และการชำระเงินตามลำดับเวลา (Statement Ledger)
                    </p>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded">
                <Table>
                  <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                    <TableRow className="h-8 text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                      <TableHead className="py-1 px-2.5 w-12 text-center">ลำดับ</TableHead>
                      <TableHead className="py-1 px-2 w-24 text-center">วันที่เอกสาร</TableHead>
                      <TableHead className="py-1 px-2 w-16 text-center">รหัสเอกสาร</TableHead>
                      <TableHead className="py-1 px-2.5 w-32 text-center">เลขที่เอกสาร</TableHead>
                      <TableHead className="py-1 px-2.5 w-28 text-center">เลขที่เช็ค</TableHead>
                      <TableHead className="py-1 px-2 w-24 text-center">วันครบกำหนด</TableHead>
                      <TableHead className="py-1 px-2.5 w-32 text-right">เดบิต / เครดิต</TableHead>
                      <TableHead className="py-1 px-2.5 w-32 text-right">ยอดคงเหลือสะสม</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {loadingStatement ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-8 text-slate-500">
                          กำลังดึงรายการเคลื่อนไหว...
                        </TableCell>
                      </TableRow>
                    ) : statementItems.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-8 text-slate-500">
                          ไม่พบประวัติรายการเคลื่อนไหวสำหรับเจ้าหนี้รายนี้
                        </TableCell>
                      </TableRow>
                    ) : (
                      statementItems.map((it, idx) => (
                        <TableRow key={idx} className="h-8 hover:bg-slate-50 divide-x divide-slate-100">
                          <TableCell className="py-1 px-2.5 text-center font-mono text-slate-500">{idx + 1}</TableCell>
                          <TableCell className="py-1 px-2 text-center font-mono">{it.doc_date_formatted || "-"}</TableCell>
                          <TableCell className="py-1 px-2 text-center font-mono">{it.doc_code || "-"}</TableCell>
                          <TableCell className="py-1 px-2.5 text-center font-mono font-medium">{it.doc_no}</TableCell>
                          <TableCell className="py-1 px-2.5 text-center font-mono">{it.cheque_no || "-"}</TableCell>
                          <TableCell className="py-1 px-2 text-center font-mono">{it.doc_due_date_formatted || "-"}</TableCell>
                          <TableCell className="py-1 px-2.5 text-right font-mono font-medium text-slate-900">{formatCurrency(it.dr_cr_amount)}</TableCell>
                          <TableCell className="py-1 px-2.5 text-right font-mono font-bold text-rose-700">{formatCurrency(it.running_balance)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* Tab 4: A/P Summary (F8 - SCRN03) */}
          {activeTab === "summary" && (
            <div className="p-4 space-y-4">
              <div className="flex items-center justify-between bg-emerald-50/70 dark:bg-emerald-950/40 p-3 rounded border border-emerald-200 dark:border-emerald-900">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-emerald-600 text-white rounded">
                    <TrendingUp className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      สรุปยอดบัญชีเจ้าหนี้ (SCRN03): <span className="font-mono text-emerald-700 dark:text-emerald-400">{selectedVendor?.vendor_code}</span> — {selectedVendor?.thai_name}
                    </h2>
                    <p className="text-xs text-slate-500">
                      ตัวเลขภาพรวมประจำงวดและสะสมปี (iszdta.BIKYM3)
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-500">ยอดคงค้างสุทธิ</span>
                  <div className="text-lg font-mono font-bold text-emerald-800 dark:text-emerald-400">
                    {formatCurrency(summaryData?.total_balance || 0)} บาท
                  </div>
                </div>
              </div>

              {loadingSummary ? (
                <div className="py-12 text-center text-slate-500 text-xs">
                  กำลังประมวลผลตัวเลขสรุปบัญชี...
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  {/* กล่อง 1: ประจำเดือน (M.T.D.) */}
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded border border-slate-200 dark:border-slate-700 space-y-2.5">
                    <h3 className="font-bold text-slate-800 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700 pb-1 flex items-center gap-1.5">
                      <Receipt className="w-4 h-4 text-blue-600" />
                      <span>รายการประจำงวดเดือน (M.T.D.)</span>
                    </h3>
                    <div className="flex justify-between items-center py-1 border-b border-dashed border-slate-200 dark:border-slate-700">
                      <span className="text-slate-600">ยอดยกมา (Balance Forward):</span>
                      <span className="font-mono font-semibold">{formatCurrency(summaryData?.balance_forward || 0)}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-dashed border-slate-200 dark:border-slate-700">
                      <span className="text-slate-600">ตั้งหนี้งวดนี้ (+) M.T.D. Invoices:</span>
                      <span className="font-mono font-semibold text-blue-700">{formatCurrency(summaryData?.mtd_receipt_voucher || 0)}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-dashed border-slate-200 dark:border-slate-700">
                      <span className="text-slate-600">ชำระเงินงวดนี้ (-) M.T.D. Payment:</span>
                      <span className="font-mono font-semibold text-emerald-600">{formatCurrency(summaryData?.mtd_payment || 0)}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-dashed border-slate-200 dark:border-slate-700">
                      <span className="text-slate-600">ใบเพิ่มหนี้ (+) Debit Note:</span>
                      <span className="font-mono font-semibold">{formatCurrency(summaryData?.mtd_debit_note || 0)}</span>
                    </div>
                    <div className="flex justify-between items-center py-1">
                      <span className="text-slate-600">ใบลดหนี้ (-) Credit Note:</span>
                      <span className="font-mono font-semibold text-rose-600">{formatCurrency(summaryData?.mtd_credit_note || 0)}</span>
                    </div>
                  </div>

                  {/* กล่อง 2: เช็คและเงินมัดจำ */}
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded border border-slate-200 dark:border-slate-700 space-y-2.5">
                    <h3 className="font-bold text-slate-800 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700 pb-1 flex items-center gap-1.5">
                      <CreditCard className="w-4 h-4 text-purple-600" />
                      <span>สถานะเช็คและการปรับปรุง</span>
                    </h3>
                    <div className="flex justify-between items-center py-1 border-b border-dashed border-slate-200 dark:border-slate-700">
                      <span className="text-slate-600">เช็คล่วงหน้าคงค้าง (P.D.C. Balance):</span>
                      <span className="font-mono font-semibold text-purple-700">{formatCurrency(summaryData?.post_date_cheque_bal || 0)}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-dashed border-slate-200 dark:border-slate-700">
                      <span className="text-slate-600">เช็คระหว่างเรียกเก็บ (Unclear Cheque):</span>
                      <span className="font-mono font-semibold">{formatCurrency(summaryData?.unclear_cheque_bal || 0)}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-dashed border-slate-200 dark:border-slate-700">
                      <span className="text-slate-600">เช็คคืน (Cheque Return):</span>
                      <span className="font-mono font-semibold text-rose-600">{formatCurrency(summaryData?.cheque_return_bal || 0)}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-dashed border-slate-200 dark:border-slate-700">
                      <span className="text-slate-600">ใบลดหนี้ล่วงหน้า (Advance C/N):</span>
                      <span className="font-mono font-semibold">{formatCurrency(summaryData?.advance_credit_note || 0)}</span>
                    </div>
                    <div className="flex justify-between items-center py-1">
                      <span className="text-slate-600">เงินจ่ายล่วงหน้า (Advance Payment):</span>
                      <span className="font-mono font-semibold">{formatCurrency(summaryData?.advance_payment_bal || 0)}</span>
                    </div>
                  </div>

                  {/* กล่อง 3: สะสมประจำปี (Y.T.D.) */}
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded border border-slate-200 dark:border-slate-700 space-y-2.5">
                    <h3 className="font-bold text-slate-800 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700 pb-1 flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-emerald-600" />
                      <span>ยอดสะสมประจำปี (Y.T.D.)</span>
                    </h3>
                    <div className="flex justify-between items-center py-1 border-b border-dashed border-slate-200 dark:border-slate-700">
                      <span className="text-slate-600">ยอดสั่งซื้อสะสมปี (Y.T.D. P.O.):</span>
                      <span className="font-mono font-semibold">{formatCurrency(summaryData?.ytd_po || 0)}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-dashed border-slate-200 dark:border-slate-700">
                      <span className="text-slate-600">ยอดชำระสะสมปี (Y.T.D. Payment):</span>
                      <span className="font-mono font-semibold text-emerald-600">{formatCurrency(summaryData?.ytd_payment || 0)}</span>
                    </div>
                    <div className="pt-4 flex flex-col gap-1">
                      <span className="text-xs text-slate-500 font-semibold">ยอดคงค้างสุทธิทั้งหมด:</span>
                      <span className="font-mono text-xl font-bold text-rose-700 dark:text-rose-400">
                        {formatCurrency(summaryData?.total_balance || 0)} บาท
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tab 5: Profile Fix Info (F5 - SCRN02) */}
          {activeTab === "profile" && (
            <div className="p-4 space-y-3">
              <div className="flex items-center gap-3 bg-slate-50 dark:bg-slate-800/60 p-3 rounded border border-slate-200 dark:border-slate-700">
                <div className="p-2 bg-blue-600 text-white rounded">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    ข้อมูลทั่วไปเจ้าหนี้ (SCRN02): <span className="font-mono text-blue-700 dark:text-blue-400">{profileData?.vendor_code || selectedVendor?.vendor_code}</span> — {profileData?.thai_name || selectedVendor?.thai_name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    ข้อมูลที่อยู่ ภูมิภาค ผู้ติดต่อ และเงื่อนไขการค้าตามต้นฉบับ AS/400 (iszdta.BIKVM1)
                  </p>
                </div>
              </div>

              {loadingProfile ? (
                <div className="py-12 text-center text-slate-500 text-xs">กำลังโหลดข้อมูลทั่วไป...</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded border border-slate-200 dark:border-slate-700 space-y-3">
                    <h3 className="font-bold text-slate-800 dark:text-slate-200 border-b pb-1">ข้อมูลที่อยู่และสถานที่ตั้ง</h3>
                    <div className="grid grid-cols-3 gap-2">
                      <span className="text-slate-500 font-medium">ชื่อภาษาไทย:</span>
                      <span className="col-span-2 font-semibold text-slate-900 dark:text-slate-100">{profileData?.thai_name || "-"}</span>

                      <span className="text-slate-500 font-medium">ชื่อภาษาอังกฤษ:</span>
                      <span className="col-span-2 text-slate-700 dark:text-slate-300">{profileData?.eng_name || "-"}</span>

                      <span className="text-slate-500 font-medium">ที่อยู่บรรทัด 1:</span>
                      <span className="col-span-2">{profileData?.address1 || "-"}</span>

                      <span className="text-slate-500 font-medium">ที่อยู่บรรทัด 2:</span>
                      <span className="col-span-2">{profileData?.address2 || "-"}</span>

                      <span className="text-slate-500 font-medium">ที่อยู่บรรทัด 3:</span>
                      <span className="col-span-2">{profileData?.address3 || "-"}</span>

                      <span className="text-slate-500 font-medium">รหัสไปรษณีย์:</span>
                      <span className="col-span-2 font-mono font-semibold">{profileData?.zip_code || "-"}</span>
                    </div>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded border border-slate-200 dark:border-slate-700 space-y-3">
                    <h3 className="font-bold text-slate-800 dark:text-slate-200 border-b pb-1">การจัดกลุ่มและเงื่อนไขการค้า</h3>
                    <div className="grid grid-cols-3 gap-2">
                      <span className="text-slate-500 font-medium">สถานะข้อมูล:</span>
                      <span className="col-span-2">
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border-emerald-300">
                          {profileData?.status === "A" ? "A - ปกติ (Active)" : "I - ยกเลิก (Inactive)"}
                        </Badge>
                      </span>

                      <span className="text-slate-500 font-medium">ภาค (Region):</span>
                      <span className="col-span-2">{profileData?.region_code ? `${profileData.region_code} ${profileData.region_name}` : "-"}</span>

                      <span className="text-slate-500 font-medium">เขต (Area):</span>
                      <span className="col-span-2">{profileData?.area_code ? `${profileData.area_code} ${profileData.area_name}` : "-"}</span>

                      <span className="text-slate-500 font-medium">ประเภทเจ้าหนี้:</span>
                      <span className="col-span-2 font-semibold text-blue-700">{profileData?.vendor_type ? `${profileData.vendor_type} ${profileData.vendor_type_name}` : "-"}</span>

                      <span className="text-slate-500 font-medium">ผู้ติดต่อ (Contact):</span>
                      <span className="col-span-2">{profileData?.contact_person || "-"}</span>

                      <span className="text-slate-500 font-medium">วิธีการสั่งซื้อ (Order):</span>
                      <span className="col-span-2">{profileData?.order_type_desc || "-"}</span>

                      <span className="text-slate-500 font-medium">วันที่เริ่มติดต่อ:</span>
                      <span className="col-span-2 font-mono">{profileData?.start_date_formatted || "-"}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

        </div>

        {/* ── 5. Locked Sticky Footer (Rule 10) ── */}
        <div className="sticky bottom-0 z-20 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-md px-4 py-2 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-4">
            <span className="text-slate-600">
              เจ้าหนี้ที่เลือก: <span className="font-mono font-bold text-blue-700">{selectedVendor?.vendor_code || "-"}</span> — <span className="font-medium text-slate-900 dark:text-slate-100">{selectedVendor?.thai_name || "-"}</span>
            </span>
            <span className="text-slate-400">|</span>
            <span className="text-slate-500 text-[11px] font-mono hidden md:inline">
              [F1] รายชื่อ | [F5] ข้อมูลทั่วไป | [F6] หนี้คงค้าง | [F7] เคลื่อนไหว | [F8] สรุปยอด | [F12] รีเฟรช
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleExportExcel} className="border-slate-300 text-xs h-8 px-3 flex items-center gap-1.5">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> <span>ส่งออก Excel</span>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => router.push("/ap")} className="border-slate-300 text-xs h-8 px-4 font-medium">
              ออก (F3)
            </Button>
          </div>
        </div>

      </div>
    </div>
  )
}
