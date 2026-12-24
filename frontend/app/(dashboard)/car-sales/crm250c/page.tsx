"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Wrench, Plus, LogOut, Printer, Edit3, Eye, Trash2, ChevronLeft, ChevronRight, FileSpreadsheet, RefreshCw, Save, ArrowLeft } from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import {
  LookupOption,
  VendorLookupItem,
  BookingLookupItem,
  Crm250OrderSummary,
  Crm250LineItem,
  Crm250OrderDetail,
  getFirstDayOfMonthDDMMYY,
  getTodayDDMMYY,
} from "./types"
import { Crm250FilterBar } from "./Crm250FilterBar"
import { Crm250HeaderCard } from "./Crm250HeaderCard"
import { Crm250DetailTabs } from "./Crm250DetailTabs"
import { Crm250BookingLookupModal, Crm250VendorLookupModal, Crm250CancelConfirmModal } from "./Crm250Modals"
import { Crm250PrintModal } from "./Crm250PrintModal"

const API_BASE = "/api/car/crm250c"
const PAGE_SIZE = 10

export default function CRM250CPage() {
  const router = useRouter()
  const [screen, setScreen] = useState<"list" | "entry">("list")

  // Lookups
  const [companies, setCompanies] = useState<LookupOption[]>([])
  const [branches, setBranches] = useState<LookupOption[]>([])
  const [departments, setDepartments] = useState<LookupOption[]>([])

  // Screen 1 Filter State
  const [fCompany, setFCompany] = useState("ALL")
  const [fBranch, setFBranch] = useState("ALL")
  const [fDepartment, setFDepartment] = useState("ALL")
  const [fDocType, setFDocType] = useState("ALL")
  const [fromDate, setFromDate] = useState(getFirstDayOfMonthDDMMYY)
  const [toDate, setToDate] = useState(getTodayDDMMYY)
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [actionMode, setActionMode] = useState("ALL")
  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [page, setPage] = useState(1)

  // Screen 1 Data State
  const [orders, setOrders] = useState<Crm250OrderSummary[]>([])
  const [total, setTotal] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [loadingList, setLoadingList] = useState(true)
  const [cancelTarget, setCancelTarget] = useState<Crm250OrderSummary | null>(null)
  const [cancelling, setCancelling] = useState(false)

  // Screen 2 Entry State
  const [entryMode, setEntryMode] = useState<"create" | "edit" | "view">("create")
  const [docYear, setDocYear] = useState(0)
  const [docNo, setDocNo] = useState(0)
  const [docCode, setDocCode] = useState("503")
  const [eCompany, setECompany] = useState("99")
  const [eBranch, setEBranch] = useState("00")
  const [issueType, setIssueType] = useState("1")
  const [docDate, setDocDate] = useState(getTodayDDMMYY)
  const [bookingYear, setBookingYear] = useState(0)
  const [bookingOrderNo, setBookingOrderNo] = useState("")
  const [customerName, setCustomerName] = useState("")
  const [modelName, setModelName] = useState("")
  const [colorName, setColorName] = useState("")
  const [chassisNo, setChassisNo] = useState("")
  const [engineNo, setEngineNo] = useState("")
  const [vendorCode, setVendorCode] = useState("")
  const [vendorName, setVendorName] = useState("")
  const [vendorAddress, setVendorAddress] = useState("")
  const [vatFlag, setVatFlag] = useState("N")
  const [lineItems, setLineItems] = useState<Crm250LineItem[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState("")
  const [errorField, setErrorField] = useState("")

  // Modals
  const [openBookingModal, setOpenBookingModal] = useState(false)
  const [bookingSearch, setBookingSearch] = useState("")
  const [bookingList, setBookingList] = useState<BookingLookupItem[]>([])
  const [loadingBookings, setLoadingBookings] = useState(false)

  const [openVendorModal, setOpenVendorModal] = useState(false)
  const [vendorSearch, setVendorSearch] = useState("")
  const [vendorList, setVendorList] = useState<VendorLookupItem[]>([])
  const [loadingVendors, setLoadingVendors] = useState(false)

  const [openPrintModal, setOpenPrintModal] = useState(false)
  const [printDoc, setPrintDoc] = useState<Crm250OrderDetail | null>(null)

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search)
      setPage(1)
    }, 180)
    return () => clearTimeout(t)
  }, [search])

  useEffect(() => {
    Promise.all([
      fetch(`${API_BASE}/lookups/companies`).then((r) => r.json()),
      fetch(`${API_BASE}/lookups/branches`).then((r) => r.json()),
      fetch(`${API_BASE}/lookups/departments`).then((r) => r.json()),
    ])
      .then(([cmp, brn, dep]) => {
        setCompanies(Array.isArray(cmp) ? cmp : [])
        setBranches(Array.isArray(brn) ? brn : [])
        setDepartments(Array.isArray(dep) ? dep : [])
      })
      .catch(() => {})
  }, [])

  const fetchOrders = useCallback(async () => {
    setLoadingList(true)
    try {
      const q = new URLSearchParams({
        company_code: fCompany,
        branch_code: fBranch,
        department_code: fDepartment,
        doc_type: fDocType,
        status: statusFilter,
        action_mode: actionMode,
        from_date: fromDate,
        to_date: toDate,
        search: debouncedSearch,
        page: String(page),
        limit: String(PAGE_SIZE),
      })
      const res = await fetch(`${API_BASE}/orders?${q.toString()}`)
      const data = await res.json()
      setOrders(data.items || [])
      setTotal(data.total || 0)
      setTotalAmount(data.total_amount || 0)
    } catch {
      setOrders([])
    } finally {
      setLoadingList(false)
    }
  }, [fCompany, fBranch, fDepartment, fDocType, statusFilter, actionMode, fromDate, toDate, debouncedSearch, page])

  useEffect(() => {
    if (screen === "list") fetchOrders()
  }, [screen, fetchOrders])

  // Live Booking Lookup
  useEffect(() => {
    if (!openBookingModal) return
    const t = setTimeout(async () => {
      setLoadingBookings(true)
      try {
        const q = new URLSearchParams({
          company_code: eCompany,
          branch_code: eBranch,
          issue_type: issueType,
          search: bookingSearch,
        })
        const res = await fetch(`${API_BASE}/lookups/bookings?${q.toString()}`)
        const data = await res.json()
        setBookingList(Array.isArray(data) ? data : [])
      } catch {
        setBookingList([])
      } finally {
        setLoadingBookings(false)
      }
    }, 150)
    return () => clearTimeout(t)
  }, [openBookingModal, bookingSearch, eCompany, eBranch, issueType])

  // Live Vendor Lookup
  useEffect(() => {
    if (!openVendorModal) return
    const t = setTimeout(async () => {
      setLoadingVendors(true)
      try {
        const q = new URLSearchParams({ search: vendorSearch })
        const res = await fetch(`${API_BASE}/lookups/vendors?${q.toString()}`)
        const data = await res.json()
        setVendorList(Array.isArray(data) ? data : [])
      } catch {
        setVendorList([])
      } finally {
        setLoadingVendors(false)
      }
    }, 150)
    return () => clearTimeout(t)
  }, [openVendorModal, vendorSearch])

  const loadBookingItems = useCallback(async (bYear: number, cmp: string, brn: string, bOrd: number, itype: string) => {
    try {
      const res = await fetch(`${API_BASE}/bookings/${bYear}/${cmp}/${brn}/${bOrd}/items?issue_type=${itype}`)
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.detail || "ไม่สามารถดึงรายการอุปกรณ์จากใบสั่งจองได้")
        return
      }
      const h = data.header
      setBookingYear(h.booking_year)
      setBookingOrderNo(String(h.booking_order_no))
      setCustomerName(h.customer_name || "")
      setModelName(h.model_name || "")
      setColorName(h.color_name || "")
      setChassisNo(h.chassis_no || "")
      setEngineNo(h.engine_no || "")
      setLineItems(
        (data.items || []).map((it: any) => ({
          ...it,
          selected: true,
        }))
      )
      setFormError("")
      setErrorField("")
    } catch {
      setFormError("เกิดข้อผิดพลาดในการดึงข้อมูลใบสั่งจอง")
    }
  }, [])

  const handleOpenCreate = useCallback(() => {
    setEntryMode("create")
    setDocYear(0)
    setDocNo(0)
    setDocCode("503")
    setECompany(fCompany !== "ALL" ? fCompany : "99")
    setEBranch(fBranch !== "ALL" ? fBranch : "00")
    setIssueType("1")
    setDocDate(getTodayDDMMYY())
    setBookingYear(0)
    setBookingOrderNo("")
    setCustomerName("")
    setModelName("")
    setColorName("")
    setChassisNo("")
    setEngineNo("")
    setVendorCode("")
    setVendorName("")
    setVendorAddress("")
    setVatFlag("N")
    setLineItems([])
    setFormError("")
    setErrorField("")
    setScreen("entry")
  }, [fCompany, fBranch])

  const handleOpenDetail = async (row: Crm250OrderSummary, forceView = false) => {
    try {
      const res = await fetch(`${API_BASE}/orders/${row.doc_year}/${row.company_code}/${row.branch_code}/${row.doc_code}/${row.doc_no}`)
      const d: Crm250OrderDetail = await res.json()
      if (!res.ok) return
      setEntryMode(forceView || !d.is_editable ? "view" : "edit")
      setDocYear(d.doc_year)
      setDocNo(d.doc_no)
      setDocCode(d.doc_code)
      setECompany(d.company_code)
      setEBranch(d.branch_code)
      setIssueType(d.issue_type)
      setDocDate(d.doc_date_formatted)
      setBookingYear(d.booking_year)
      setBookingOrderNo(String(d.booking_order_no))
      setCustomerName(d.customer_name)
      setModelName(d.model_name)
      setColorName(d.color_name)
      setChassisNo(d.chassis_no)
      setEngineNo(d.engine_no)
      setVendorCode(d.vendor_code)
      setVendorName(d.vendor_name)
      setVendorAddress([d.vendor_addr1, d.vendor_addr2].filter(Boolean).join(" "))
      setVatFlag(d.vat_flag)
      setLineItems(d.items.map((it) => ({ ...it, selected: true })))
      setFormError("")
      setErrorField("")
      setScreen("entry")
    } catch {}
  }

  const handleOpenPrint = async (row: Crm250OrderSummary) => {
    try {
      const res = await fetch(`${API_BASE}/orders/${row.doc_year}/${row.company_code}/${row.branch_code}/${row.doc_code}/${row.doc_no}`)
      const d: Crm250OrderDetail = await res.json()
      if (res.ok) {
        setPrintDoc(d)
        setOpenPrintModal(true)
      }
    } catch {}
  }

  const handleSave = async () => {
    setFormError("")
    setErrorField("")
    if (!bookingOrderNo) {
      setErrorField("booking")
      setFormError("กรุณาเลือกใบสั่งจองรถยนต์ก่อนบันทึก")
      return
    }
    if (!vendorCode) {
      setErrorField("vendor")
      setFormError("กรุณาระบุรหัสผู้จำหน่าย / ร้านค้าก่อนบันทึก")
      return
    }
    const chosen = lineItems.filter((i) => i.selected)
    if (chosen.length === 0) {
      setFormError("กรุณาเลือกรายการอุปกรณ์อย่างน้อย 1 รายการ")
      return
    }
    setSubmitting(true)
    try {
      const payload = {
        company_code: eCompany,
        branch_code: eBranch,
        issue_type: issueType,
        doc_date: docDate,
        booking_year: bookingYear,
        booking_order_no: Number(bookingOrderNo),
        vendor_code: vendorCode,
        vat_flag: vatFlag,
        items: chosen.map((it) => ({
          booking_seq: it.booking_seq,
          item_code: it.item_code,
          qty1: it.qty1,
          qty2: it.qty2,
          unit_cost1: it.unit_cost1,
          unit_cost2: it.unit_cost2,
          vat_flag: vatFlag,
          chassis_no: it.chassis_no || chassisNo,
          engine_no: it.engine_no || engineNo,
          color_code: it.color_code,
          booking_date: it.booking_date,
        })),
      }
      const url =
        entryMode === "edit"
          ? `${API_BASE}/orders/${docYear}/${eCompany}/${eBranch}/${docCode}/${docNo}`
          : `${API_BASE}/orders`
      const method = entryMode === "edit" ? "PUT" : "POST"
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.detail || "ไม่สามารถบันทึกข้อมูลได้")
        return
      }
      setScreen("list")
      fetchOrders()
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSubmitting(false)
    }
  }

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return
    setCancelling(true)
    try {
      const res = await fetch(
        `${API_BASE}/orders/${cancelTarget.doc_year}/${cancelTarget.company_code}/${cancelTarget.branch_code}/${cancelTarget.doc_code}/${cancelTarget.doc_no}/cancel`,
        { method: "POST" }
      )
      if (res.ok) {
        setCancelTarget(null)
        fetchOrders()
      }
    } finally {
      setCancelling(false)
    }
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (openBookingModal || openVendorModal || openPrintModal || cancelTarget) return
      if (e.key === "F1" && screen === "list") {
        e.preventDefault()
        handleOpenCreate()
      } else if (e.key === "F3" && screen === "list") {
        e.preventDefault()
        router.push("/car-sales")
      } else if (e.key === "F10" && screen === "entry" && entryMode !== "view" && !submitting) {
        e.preventDefault()
        handleSave()
      } else if ((e.key === "F12" || e.key === "Escape") && screen === "entry") {
        e.preventDefault()
        setScreen("list")
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [screen, openBookingModal, openVendorModal, openPrintModal, cancelTarget, handleOpenCreate, router])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "CRM250C",
      reportTitle: "รายการใบสั่งซื้อและติดตั้งอุปกรณ์ตกแต่ง",
      params: { สาขา: fBranch === "ALL" ? "ทั้งหมด" : fBranch },
      headers: ["สถานะ", "เลขที่เอกสาร", "วันที่", "ประเภท", "ใบจอง", "ผู้จำหน่าย/ร้านค้า", "ลูกค้า", "เลขตัวถัง", "ยอดรวมสุทธิ"],
      rows: orders.map((o) => [
        o.status === "A" ? "ปกติ" : "ยกเลิก",
        o.doc_no,
        o.doc_date_formatted,
        o.doc_type_name,
        o.booking_order_no,
        o.vendor_name,
        o.customer_name,
        o.chassis_no,
        o.grand_total,
      ]),
    })
  }

  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-slate-950 p-3 gap-2.5">
      {/* Top Title (Clean Thai UI) */}
      <div className="shrink-0 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-sm">
            <Wrench className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-800 dark:text-slate-100 leading-tight">
              บันทึก/แก้ไข ใบติดตั้ง/ใบสั่งซื้อ อุปกรณ์ตกแต่ง
            </h1>
            <p className="text-[11px] text-slate-500">
              {screen === "list"
                ? "รายการเอกสารใบสั่งซื้อ ใบสั่งติดตั้ง และของแถมอุปกรณ์ตกแต่ง"
                : entryMode === "create"
                  ? "สร้างเอกสารใบสั่งซื้อ / ใบสั่งติดตั้งอุปกรณ์ตกแต่งใหม่"
                  : entryMode === "edit"
                    ? `แก้ไขเอกสารเลขที่ ${docNo}`
                    : `ดูรายละเอียดเอกสารเลขที่ ${docNo}`}
            </p>
          </div>
        </div>
      </div>

      {screen === "list" ? (
        <>
          <Crm250FilterBar
            companies={companies}
            branches={branches}
            departments={departments}
            companyCode={fCompany}
            setCompanyCode={(v) => { setFCompany(v); setPage(1) }}
            branchCode={fBranch}
            setBranchCode={(v) => { setFBranch(v); setPage(1) }}
            departmentCode={fDepartment}
            setDepartmentCode={(v) => { setFDepartment(v); setPage(1) }}
            docType={fDocType}
            setDocType={(v) => { setFDocType(v); setPage(1) }}
            fromDate={fromDate}
            setFromDate={(v) => { setFromDate(v); setPage(1) }}
            toDate={toDate}
            setToDate={(v) => { setToDate(v); setPage(1) }}
            statusFilter={statusFilter}
            setStatusFilter={(v) => { setStatusFilter(v); setPage(1) }}
            actionMode={actionMode}
            setActionMode={(v) => { setActionMode(v); setPage(1) }}
            search={search}
            setSearch={setSearch}
          />

          {/* Table */}
          <div className="flex-1 min-h-0 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
            <Table className="w-full text-xs">
              <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                <TableRow>
                  <TableHead className="py-2 px-2 w-10 text-center font-bold">#</TableHead>
                  <TableHead className="py-2 px-2 w-20 text-center font-bold">สถานะ</TableHead>
                  <TableHead className="py-2 px-2 w-24 font-bold">เลขที่เอกสาร</TableHead>
                  <TableHead className="py-2 px-2 w-24 font-bold">วันที่</TableHead>
                  <TableHead className="py-2 px-2 font-bold">ประเภทเอกสาร</TableHead>
                  <TableHead className="py-2 px-2 w-24 font-bold">เลขที่จอง</TableHead>
                  <TableHead className="py-2 px-2 font-bold">ผู้จำหน่าย / ร้านค้า</TableHead>
                  <TableHead className="py-2 px-2 font-bold">ลูกค้า / เลขตัวถัง</TableHead>
                  <TableHead className="py-2 px-2 w-28 text-right font-bold">ยอดรวมสุทธิ</TableHead>
                  <TableHead className="py-2 px-2 w-44 text-center font-bold">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingList ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-10 text-slate-400">กำลังโหลดข้อมูล...</TableCell></TableRow>
                ) : orders.length === 0 ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-10 text-slate-400">ไม่พบข้อมูลเอกสารในช่วงที่เลือก</TableCell></TableRow>
                ) : (
                  orders.map((row, i) => (
                    <TableRow
                      key={`${row.doc_year}-${row.company_code}-${row.branch_code}-${row.doc_code}-${row.doc_no}`}
                      onDoubleClick={() => handleOpenDetail(row)}
                      className={cn("cursor-pointer hover:bg-blue-50/60 dark:hover:bg-slate-800/60", row.status !== "A" && "opacity-60 bg-slate-50/70")}
                    >
                      <TableCell className="py-1.5 px-2 text-center text-slate-500">{(page - 1) * PAGE_SIZE + i + 1}</TableCell>
                      <TableCell className="py-1.5 px-2 text-center">
                        <Badge variant={row.status === "A" ? "default" : "destructive"} className={cn("text-[10px] px-1.5 py-0", row.status === "A" ? "bg-emerald-600" : "")}>
                          {row.status === "A" ? "ปกติ" : "ยกเลิก"}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-1.5 px-2 font-mono font-bold text-blue-700 dark:text-blue-400">{row.doc_no}</TableCell>
                      <TableCell className="py-1.5 px-2 font-mono">{row.doc_date_formatted}</TableCell>
                      <TableCell className="py-1.5 px-2">{row.doc_type_name}</TableCell>
                      <TableCell className="py-1.5 px-2 font-mono">{row.booking_order_no || "-"}</TableCell>
                      <TableCell className="py-1.5 px-2">{row.vendor_name || row.vendor_code || "-"}</TableCell>
                      <TableCell className="py-1.5 px-2">
                        <div className="truncate max-w-[210px]">{row.customer_name || "-"}</div>
                        <div className="text-[10px] font-mono text-slate-500">{row.chassis_no || "-"}</div>
                      </TableCell>
                      <TableCell className="py-1.5 px-2 text-right font-mono font-semibold">{formatCurrency(row.grand_total)}</TableCell>
                      <TableCell className="py-1.5 px-2 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Button size="sm" variant="outline" onClick={() => handleOpenDetail(row)} className="h-6 px-2 text-[11px]">
                            {row.is_editable ? <><Edit3 className="w-3 h-3 mr-1" />แก้ไข</> : <><Eye className="w-3 h-3 mr-1" />ดูข้อมูล</>}
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => handleOpenPrint(row)} className="h-6 px-2 text-[11px]">
                            <Printer className="w-3 h-3" />
                          </Button>
                          {row.is_cancellable && (
                            <Button size="sm" variant="outline" onClick={() => setCancelTarget(row)} className="h-6 px-2 text-[11px] text-rose-600 hover:bg-rose-50">
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* 2-Tier Pinned Footer */}
          <div className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 space-y-2 shadow-sm text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <div className="flex items-center gap-4 text-slate-600 dark:text-slate-300">
                <span>ทั้งหมด <strong className="text-slate-900 dark:text-white">{total}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)</span>
                <span>ยอดรวมสะสม <strong className="font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(totalAmount)}</strong> บาท</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="h-7 px-2 text-xs">
                  <ChevronLeft className="w-3.5 h-3.5" />
                </Button>
                <span className="px-2 font-mono">หน้า {page} / {totalPages}</span>
                <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="h-7 px-2 text-xs">
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={fetchOrders} className="h-8 px-3 text-xs">
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5" />รีเฟรช
                </Button>
                <Button size="sm" variant="outline" onClick={handleExportExcel} className="h-8 px-3 text-xs">
                  <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" />ส่งออก Excel
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" onClick={handleOpenCreate} className="h-8 px-4 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
                  <Plus className="w-3.5 h-3.5 mr-1.5" />เพิ่มเอกสารใหม่ (F1)
                </Button>
                <Button size="sm" variant="outline" onClick={() => router.push("/car-sales")} className="h-8 px-3 text-xs">
                  <LogOut className="w-3.5 h-3.5 mr-1.5" />ออก (F3)
                </Button>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <Crm250HeaderCard
            mode={entryMode}
            companies={companies}
            branches={branches}
            docNo={docNo}
            companyCode={eCompany}
            setCompanyCode={setECompany}
            branchCode={eBranch}
            setBranchCode={setEBranch}
            issueType={issueType}
            onChangeIssueType={(v) => {
              setIssueType(v)
              setVatFlag(v === "1" ? "N" : "Y")
              if (bookingOrderNo) loadBookingItems(bookingYear, eCompany, eBranch, Number(bookingOrderNo), v)
            }}
            docDate={docDate}
            setDocDate={setDocDate}
            bookingYear={bookingYear}
            bookingOrderNo={bookingOrderNo}
            customerName={customerName}
            modelName={modelName}
            colorName={colorName}
            chassisNo={chassisNo}
            engineNo={engineNo}
            vendorCode={vendorCode}
            vendorName={vendorName}
            vendorAddress={vendorAddress}
            onClearVendor={() => { setVendorCode(""); setVendorName(""); setVendorAddress("") }}
            vatFlag={vatFlag}
            setVatFlag={setVatFlag}
            onOpenBookingLookup={() => { setBookingSearch(""); setOpenBookingModal(true) }}
            onOpenVendorLookup={() => { setVendorSearch(""); setOpenVendorModal(true) }}
            formError={formError}
            errorField={errorField}
            clearError={() => { setFormError(""); setErrorField("") }}
          />
          <Crm250DetailTabs
            mode={entryMode}
            items={lineItems}
            vatFlag={vatFlag}
            hasBooking={Boolean(bookingOrderNo)}
            onToggleSelect={(idx, checked) => setLineItems((prev) => prev.map((it, i) => (i === idx ? { ...it, selected: checked } : it)))}
            onToggleAll={(checked) => setLineItems((prev) => prev.map((it) => (it.is_locked ? it : { ...it, selected: checked })))}
            onUpdateCost={(idx, field, val) =>
              setLineItems((prev) =>
                prev.map((it, i) => {
                  if (i !== idx) return it
                  const next = { ...it, [field]: val }
                  next.line_amount = Math.round((next.qty1 * next.unit_cost1 + next.qty2 * next.unit_cost2) * 100) / 100
                  return next
                })
              )
            }
          />
          <div className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 flex items-center justify-between shadow-sm">
            <span className="text-xs text-slate-500">
              {entryMode === "view" ? "โหมดดูข้อมูลอย่างเดียว (เอกสารถูกอนุมัติ/รับเข้า หรือยกเลิกแล้ว)" : "กรอกข้อมูลให้ครบถ้วนแล้วกดบันทึก"}
            </span>
            <div className="flex items-center gap-2">
              {entryMode !== "view" && (
                <Button size="sm" disabled={submitting} onClick={handleSave} className="h-8 px-4 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
                  <Save className="w-3.5 h-3.5 mr-1.5" />{submitting ? "กำลังบันทึก..." : "บันทึกเอกสาร (F10)"}
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => setScreen("list")} className="h-8 px-3 text-xs">
                <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />กลับหน้ารายการ (F12)
              </Button>
            </div>
          </div>
        </>
      )}

      <Crm250BookingLookupModal
        open={openBookingModal}
        onOpenChange={setOpenBookingModal}
        search={bookingSearch}
        onSearchChange={setBookingSearch}
        loading={loadingBookings}
        items={bookingList}
        onSelect={(b) => {
          setOpenBookingModal(false)
          loadBookingItems(b.booking_year, b.company_code, b.branch_code, b.booking_order_no, issueType)
        }}
      />
      <Crm250VendorLookupModal
        open={openVendorModal}
        onOpenChange={setOpenVendorModal}
        search={vendorSearch}
        onSearchChange={setVendorSearch}
        loading={loadingVendors}
        items={vendorList}
        onSelect={(v) => {
          setVendorCode(v.code)
          setVendorName(v.name)
          setVendorAddress([v.addr1, v.addr2].filter(Boolean).join(" "))
          setOpenVendorModal(false)
          setFormError("")
          setErrorField("")
        }}
      />
      <Crm250CancelConfirmModal target={cancelTarget} submitting={cancelling} onClose={() => setCancelTarget(null)} onConfirm={handleConfirmCancel} />
      <Crm250PrintModal open={openPrintModal} onClose={() => setOpenPrintModal(false)} doc={printDoc} />
    </div>
  )
}
