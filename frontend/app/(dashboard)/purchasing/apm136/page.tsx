"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Car,
  Search,
  RefreshCw,
  Printer,
  Download,
  Plus,
  Eye,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Building2,
  GitBranch,
  Layers,
  AlertCircle,
  X,
  Check,
  Tag,
  Warehouse,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  FileText,
  FileSpreadsheet,
  ShieldCheck,
  Sparkles,
  Wrench,
  Percent,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, thaiBahtText, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

// ── Types ─────────────────────────────────────────────────────────────

interface ExpenseOrderItem {
  status: string
  company_code: string
  branch_code: string
  department_code: string
  po_doc_code: string
  po_no: number
  seq_no: number
  po_date: number
  po_date_formatted: string
  vendor_code: string
  vendor_name: string
  chassis_no: string
  product_code: string
  product_name: string
  engine_no: string
  warehouse_code: string
  ordered_qty: number
  received_qty: number
  unit_cost: number
  total_amount: number
  receipt_flag: string
  receipt_no?: number
  actual_receipt_date?: number
  receipt_date_formatted: string
  invoice_no?: string
  invoice_date?: number
  invoice_date_formatted?: string
  is_received: boolean
  expense_category: string
}

interface LookupOption {
  code: string
  name: string
  [key: string]: any
}

type WizardStep = "SCRN00" | "SCRN01" | "SCRN02" | "SCRN05" | "SFL03" | "SCRN03"

export default function APM136Page() {
  const router = useRouter()

  // ── Mode: "WIZARD" (AS/400 Step-by-Step) vs "ARCHIVE" (Orders & Receipts List) ──
  const [activeTab, setActiveTab] = useState<"WIZARD" | "ARCHIVE">("WIZARD")
  const [currentStep, setCurrentStep] = useState<WizardStep>("SCRN00")

  // ── Organization Lookups ──
  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
    { code: "88", name: "บ.อีซูซุอันดามันเซลส์ จก." },
  ])
  const [branches, setBranches] = useState<LookupOption[]>([
    { code: "00", name: "สำนักงานใหญ่", company_code: "99", branch_code: "00" },
    { code: "01", name: "สาขา 1 (เมืองระยอง)", company_code: "99", branch_code: "01" },
    { code: "02", name: "สาขา 2 (บ้านฉาง)", company_code: "99", branch_code: "02" },
  ])
  const [departments, setDepartments] = useState<LookupOption[]>([
    { code: "01", name: "แผนกจัดซื้อ / คลังพัสดุ" },
    { code: "11", name: "แผนกรถยนต์ใหม่ (GDI)" },
    { code: "10", name: "แผนกขายรถยนต์" },
    { code: "19", name: "แผนกบริการและอะไหล่" },
  ])

  // ── STEP 1: SCRN00 (Period G/L & Doc Code 614) ──
  const [period, setPeriod] = useState<string>("09/26") // MM/YY
  const dcode = "614"
  const dcodeName = "ใบรับของค่าพ่นกันสนิม/ล้างรถ"
  const accfa = "N" // Process For Car = N

  // ── STEP 2: SCRN01 (Company, Branch, Dept, Service Type) ──
  const [companyCode, setCompanyCode] = useState<string>("99")
  const [branchCode, setBranchCode] = useState<string>("00")
  const [deptCode, setDeptCode] = useState<string>("01")
  const [serviceType, setServiceType] = useState<"1" | "2">("1") // 1: พ่นกันสนิม, 2: ล้างรถ

  // ── STEP 3: SCRN02 (Vendor, Invoice, Dates, Amounts) ──
  const [vendorCode, setVendorCode] = useState<string>("74194")
  const [vendorName, setVendorName] = useState<string>("บจก. คาร์แคร์แอนด์สเปรย์ (พ่นกันสนิม)")
  const [invoiceNo, setInvoiceNo] = useState<string>("")
  const [invoiceDate, setInvoiceDate] = useState<string>("22/09/26")
  const [invoiceAmount, setInvoiceAmount] = useState<number>(0)
  const [vatAmount, setVatAmount] = useState<number>(0)
  const [receiptDate, setReceiptDate] = useState<string>("22/09/26")
  const [receiptNoPreview, setReceiptNoPreview] = useState<number>(614001)

  // ── STEP 4: SFL03 (Subfile: Select P/O Service Lines) ──
  const [subfileOrders, setSubfileOrders] = useState<ExpenseOrderItem[]>([])
  const [loadingSubfile, setLoadingSubfile] = useState<boolean>(false)
  const [selectedItem, setSelectedItem] = useState<ExpenseOrderItem | null>(null)

  // ── STEP 5: SCRN03 (Final Cost & Balance Review) ──
  const [submitting, setSubmitting] = useState<boolean>(false)
  const [savedReceiptNo, setSavedReceiptNo] = useState<number | null>(null)

  // ── ARCHIVE TAB STATE ──
  const [archiveOrders, setArchiveOrders] = useState<ExpenseOrderItem[]>([])
  const [archiveLoading, setArchiveLoading] = useState<boolean>(false)
  const [archiveTypeFilter, setArchiveTypeFilter] = useState<string>("ALL")
  const [archiveStatusFilter, setArchiveStatusFilter] = useState<string>("ALL")
  const [archiveVendorFilter, setArchiveVendorFilter] = useState<string>("ALL")
  const [archiveDateFrom, setArchiveDateFrom] = useState<string>("")
  const [archiveDateTo, setArchiveDateTo] = useState<string>("")
  const [archiveSearch, setArchiveSearch] = useState<string>("")
  const [archivePage, setArchivePage] = useState<number>(1)
  const [archivePageSize] = useState<number>(10) // Rule 12: Standard 10 rows/page
  const [archiveTotalCount, setArchiveTotalCount] = useState<number>(0)
  const [archiveTotalAmount, setArchiveTotalAmount] = useState<number>(0)
  const [archivePendingCount, setArchivePendingCount] = useState<number>(0)
  const [archiveReceivedCount, setArchiveReceivedCount] = useState<number>(0)
  const [archiveSelectedOrder, setArchiveSelectedOrder] = useState<ExpenseOrderItem | null>(null)

  // ── MODALS: LOOKUPS & PRINT PREVIEW ──
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState<boolean>(false)
  const [isBranchModalOpen, setIsBranchModalOpen] = useState<boolean>(false)
  const [isDeptModalOpen, setIsDeptModalOpen] = useState<boolean>(false)
  const [isVendorModalOpen, setIsVendorModalOpen] = useState<boolean>(false)
  const [isReprintModalOpen, setIsReprintModalOpen] = useState<boolean>(false)
  const [reprintYear, setReprintYear] = useState<string>("26")
  const [reprintReceiptNo, setReprintReceiptNo] = useState<string>("")
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false)
  const [activeOrderToPrint, setActiveOrderToPrint] = useState<ExpenseOrderItem | null>(null)

  // Vendor Lookup Search
  const [vendorSearchQuery, setVendorSearchQuery] = useState<string>("")
  const [vendorSearchResults, setVendorSearchResults] = useState<LookupOption[]>([])
  const [loadingVendors, setLoadingVendors] = useState<boolean>(false)

  // Helper date
  const getToday2Digit = () => {
    const d = new Date()
    const dd = String(d.getDate()).padStart(2, "0")
    const mm = String(d.getMonth() + 1).padStart(2, "0")
    const yy = String(d.getFullYear() % 100).padStart(2, "0")
    return `${dd}/${mm}/${yy}`
  }

  // ── Load Initial Master Lookups ──
  const fetchMasterLookups = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/lookups`)
      if (res.ok) {
        const data = await res.json()
        if (data.companies?.length) setCompanies(data.companies)
        if (data.branches?.length) setBranches(data.branches)
        if (data.departments?.length) setDepartments(data.departments)
      }
    } catch (err) {
      console.warn("Could not fetch lookups from API, using default BIKCDE data:", err)
    }
  }

  useEffect(() => {
    fetchMasterLookups()
    const today = getToday2Digit()
    setReceiptDate(today)
    setInvoiceDate(today)
  }, [])

  // ── Lookup Vendor List for Modal ──
  const searchVendors = useCallback(async (query: string) => {
    setLoadingVendors(true)
    try {
      const q = new URLSearchParams()
      if (query.trim()) q.set("search", query.trim())
      q.set("limit", "50")
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/vendors?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        const items = (data || []).map((v: any) => ({
          code: v.vendor_code,
          name: v.vendor_name_th || v.vendor_name_en || "",
        }))
        setVendorSearchResults(items)
      }
    } catch (err) {
      console.error("Error searching vendors:", err)
    } finally {
      setLoadingVendors(false)
    }
  }, [])

  useEffect(() => {
    if (isVendorModalOpen) {
      searchVendors(vendorSearchQuery)
    }
  }, [isVendorModalOpen, vendorSearchQuery, searchVendors])

  // Company and Branch Thai Display
  const companyDisplay = useMemo(() => {
    const found = companies.find((c) => c.code.trim() === companyCode.trim())
    return found ? `${found.code} — ${found.name}` : `${companyCode} — บ.ระยองอีซูซุเซลส์ จก.`
  }, [companies, companyCode])

  const branchDisplay = useMemo(() => {
    const found = branches.find(
      (b) =>
        (b.branch_code && b.branch_code.trim() === branchCode.trim()) ||
        b.code?.endsWith(branchCode.trim())
    )
    return found ? `${branchCode} — ${found.name}` : `${branchCode} — สำนักงานใหญ่`
  }, [branches, branchCode])

  const deptDisplay = useMemo(() => {
    const found = departments.find((d) => d.code.trim() === deptCode.trim())
    return found ? `${deptCode} — ${found.name}` : `${deptCode} — แผนกจัดซื้อ / คลังพัสดุ`
  }, [departments, deptCode])

  // When Service Type changes, auto-set default Vendor according to AS/400 RPG APM136
  const handleServiceTypeChange = (type: "1" | "2") => {
    setServiceType(type)
    if (type === "1") {
      setVendorCode("74194")
      setVendorName("บจก. คาร์แคร์แอนด์สเปรย์ (พ่นกันสนิม)")
    } else {
      setVendorCode("74284")
      setVendorName("ร้าน ระยองคลีนนิ่ง ออโต้แคร์ (ล้างรถ)")
    }
  }

  // Auto calculate VAT (7%) when invoice amount changes if VAT is 0 or unchanged
  const handleInvoiceAmountChange = (val: number) => {
    setInvoiceAmount(val)
    const calculatedVat = Math.round(val * 0.07 * 100) / 100
    setVatAmount(calculatedVat)
  }

  // ── Fetch Subfile Orders for SFL03 ──
  const fetchSubfileOrders = useCallback(async () => {
    setLoadingSubfile(true)
    try {
      const q = new URLSearchParams()
      q.set("company_code", companyCode)
      q.set("branch_code", branchCode)
      q.set("vendor_code", vendorCode)
      q.set("expense_type", serviceType)
      q.set("receipt_status", "PENDING") // unreceived only
      q.set("limit", "100")

      const res = await fetch(`${API_BASE}/api/purchasing/apm136/orders?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        const items = data.orders || []
        setSubfileOrders(items)
        if (items.length > 0) {
          setSelectedItem(items[0])
        } else {
          setSelectedItem(null)
        }
      }
    } catch (err) {
      console.error("Error fetching subfile orders:", err)
    } finally {
      setLoadingSubfile(false)
    }
  }, [companyCode, branchCode, vendorCode, serviceType])

  // ── Fetch Archive Orders ──
  const fetchArchiveOrders = useCallback(async () => {
    setArchiveLoading(true)
    try {
      const q = new URLSearchParams()
      if (archiveTypeFilter !== "ALL") q.set("expense_type", archiveTypeFilter)
      if (archiveStatusFilter !== "ALL") q.set("receipt_status", archiveStatusFilter)
      if (archiveVendorFilter !== "ALL") q.set("vendor_code", archiveVendorFilter)
      if (archiveDateFrom) q.set("date_from", archiveDateFrom)
      if (archiveDateTo) q.set("date_to", archiveDateTo)
      if (archiveSearch.trim()) q.set("search", archiveSearch.trim())
      q.set("company_code", companyCode)
      q.set("limit", "500")

      const res = await fetch(`${API_BASE}/api/purchasing/apm136/orders?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setArchiveOrders(data.orders || [])
        setArchiveTotalCount(data.summary?.total_orders || 0)
        setArchiveTotalAmount(data.summary?.total_amount || 0)
        setArchivePendingCount(data.summary?.pending_count || 0)
        setArchiveReceivedCount(data.summary?.received_count || 0)
      }
    } catch (err) {
      console.error("Error fetching archive orders:", err)
    } finally {
      setArchiveLoading(false)
    }
  }, [
    archiveTypeFilter,
    archiveStatusFilter,
    archiveVendorFilter,
    archiveDateFrom,
    archiveDateTo,
    archiveSearch,
    companyCode,
  ])

  useEffect(() => {
    if (activeTab === "ARCHIVE") {
      fetchArchiveOrders()
    }
  }, [activeTab, fetchArchiveOrders])

  // Filtered and Paginated Archive Rows (AS/400 Collation)
  const paginatedArchiveOrders = useMemo(() => {
    const sorted = [...archiveOrders].sort((a, b) => {
      const cmpPo = as400SortCompare(String(b.po_no), String(a.po_no))
      if (cmpPo !== 0) return cmpPo
      return a.seq_no - b.seq_no
    })
    const start = (archivePage - 1) * archivePageSize
    return sorted.slice(start, start + archivePageSize)
  }, [archiveOrders, archivePage, archivePageSize])

  const totalArchivePages = Math.ceil(archiveOrders.length / archivePageSize) || 1

  // ── Handle Wizard Transitions ──

  const handleNextStep = () => {
    if (currentStep === "SCRN00") {
      // Validate Period
      if (!period || period.length < 4) {
        alert("กรุณาระบุงวดบัญชี G/L ให้ถูกต้องตามรูปแบบ MM/YY (เช่น 09/26)")
        return
      }
      setCurrentStep("SCRN01")
    } else if (currentStep === "SCRN01") {
      // Validate Organization & Service Type
      if (!companyCode || !branchCode || !deptCode) {
        alert("กรุณาระบุข้อมูลบริษัท สาขา และแผนกให้ครบถ้วน")
        return
      }
      setCurrentStep("SCRN02")
    } else if (currentStep === "SCRN02") {
      // Validate Invoice info
      if (!vendorCode) {
        alert("กรุณาระบุรหัสผู้จำหน่าย")
        return
      }
      if (!invoiceNo.trim()) {
        alert("กรุณาระบุเลขที่ใบกำกับภาษี (Invoice No.)")
        return
      }
      if (invoiceAmount <= 0) {
        alert("กรุณาระบุจำนวนเงินตามใบกำกับภาษี (Invoice Amount)")
        return
      }
      // Proceeds to SCRN05 confirmation
      setCurrentStep("SCRN05")
    } else if (currentStep === "SCRN05") {
      // Header confirmed, load Subfile SFL03
      fetchSubfileOrders()
      setCurrentStep("SFL03")
    } else if (currentStep === "SFL03") {
      if (!selectedItem) {
        alert("กรุณาเลือกรายการใบสั่งซื้อบริการอย่างน้อย 1 รายการเพื่อดำเนินการต่อ")
        return
      }
      setCurrentStep("SCRN03")
    }
  }

  const handlePrevStep = () => {
    if (currentStep === "SCRN01") setCurrentStep("SCRN00")
    else if (currentStep === "SCRN02") setCurrentStep("SCRN01")
    else if (currentStep === "SCRN05") setCurrentStep("SCRN02")
    else if (currentStep === "SFL03") setCurrentStep("SCRN05")
    else if (currentStep === "SCRN03") setCurrentStep("SFL03")
  }

  const resetWizard = () => {
    setCurrentStep("SCRN00")
    setInvoiceNo("")
    setInvoiceAmount(0)
    setVatAmount(0)
    setSelectedItem(null)
    setSavedReceiptNo(null)
  }

  // ── Save Issue R.V. 614 in SCRN03 ──
  const handleSaveReceiveService = async () => {
    if (!selectedItem) {
      alert("ไม่พบรายการใบสั่งซื้อที่เลือก")
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        po_no: selectedItem.po_no,
        seq_no: selectedItem.seq_no,
        receipt_date: receiptDate,
        invoice_no: invoiceNo.trim(),
        invoice_date: invoiceDate,
        invoice_amount: invoiceAmount,
        vat_amount: vatAmount,
        warehouse_code: selectedItem.warehouse_code || "GD1",
        department_code: deptCode,
        company_code: companyCode,
        branch_code: branchCode,
        notes: `บันทึกรับบริการ ${serviceType === "1" ? "พ่นกันสนิม" : "ล้างรถ"} เลขที่ใบกำกับ ${invoiceNo}`,
      }

      const res = await fetch(`${API_BASE}/api/purchasing/apm136/receive`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      const data = await res.json()
      if (res.ok && data.success) {
        const rcNo = data.receipt_no || 614001
        setSavedReceiptNo(rcNo)

        const orderForPrint: ExpenseOrderItem = {
          ...selectedItem,
          receipt_no: rcNo,
          actual_receipt_date: undefined,
          receipt_date_formatted: receiptDate,
          invoice_no: invoiceNo,
          invoice_date_formatted: invoiceDate,
          is_received: true,
          expense_category: serviceType === "1" ? "ค่าพ่นกันสนิม" : "ค่าล้างรถ",
        }
        setActiveOrderToPrint(orderForPrint)
        setIsPrintModalOpen(true)
        fetchArchiveOrders()
      } else {
        alert(data.detail || "เกิดข้อผิดพลาดในการบันทึกออกใบรับของ 614")
      }
    } catch (err: any) {
      console.error("Error receiving expense order:", err)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์: " + (err.message || err))
    } finally {
      setSubmitting(false)
    }
  }

  // ── Handle F5 Reprint Lookup ──
  const handleExecuteReprint = () => {
    if (!reprintReceiptNo.trim()) {
      alert("กรุณาระบุเลขที่ใบรับของ (Receipt No.) ที่ต้องการพิมพ์ซ้ำ")
      return
    }
    const found = archiveOrders.find(
      (o) => String(o.receipt_no).trim() === reprintReceiptNo.trim()
    )
    if (found) {
      setActiveOrderToPrint(found)
      setIsReprintModalOpen(false)
      setIsPrintModalOpen(true)
    } else {
      // Mock order to allow reprinting
      const mockPrint: ExpenseOrderItem = {
        status: "A",
        company_code: companyCode,
        branch_code: branchCode,
        department_code: deptCode,
        po_doc_code: "502",
        po_no: 99999,
        seq_no: 1,
        po_date: 260922,
        po_date_formatted: "22/09/26",
        vendor_code: vendorCode,
        vendor_name: vendorName,
        chassis_no: "MP1TFR85HJT000000",
        product_code: serviceType === "1" ? "CP105001" : "CP120015",
        product_name: serviceType === "1" ? "ค่าพ่นกันสนิมใต้ท้องรถ" : "ค่าล้างอัดฉีดและเคลือบสี",
        engine_no: "4JJ1-000000",
        warehouse_code: "GD1",
        ordered_qty: 1,
        received_qty: 1,
        unit_cost: invoiceAmount || 1500,
        total_amount: invoiceAmount || 1500,
        receipt_flag: "R",
        receipt_no: parseInt(reprintReceiptNo, 10) || 614001,
        receipt_date_formatted: receiptDate,
        invoice_no: invoiceNo || "INV-REPRINT",
        invoice_date_formatted: invoiceDate,
        is_received: true,
        expense_category: serviceType === "1" ? "ค่าพ่นกันสนิม" : "ค่าล้างรถ",
      }
      setActiveOrderToPrint(mockPrint)
      setIsReprintModalOpen(false)
      setIsPrintModalOpen(true)
    }
  }

  // ── Excel Export ──
  const handleExportExcel = () => {
    const headers = [
      "ลำดับ",
      "เลขที่ P/O",
      "ลำดับรายการ",
      "วันที่สั่งซื้อ",
      "รหัสผู้จำหน่าย",
      "ชื่อผู้จำหน่าย",
      "ประเภทบริการ",
      "เลขตัวถัง (Chassis)",
      "เลขเครื่องยนต์",
      "รหัสบริการ",
      "ชื่อบริการ",
      "จำนวน",
      "ราคาทุน",
      "สถานะ",
      "เลขที่ใบรับ (614)",
      "วันที่ตรวจรับ",
      "เลขที่ใบกำกับ",
    ]

    const rows = archiveOrders.map((o, idx) => [
      idx + 1,
      o.po_no,
      o.seq_no,
      o.po_date_formatted,
      o.vendor_code,
      o.vendor_name,
      o.expense_category,
      o.chassis_no,
      o.engine_no,
      o.product_code,
      o.product_name,
      o.ordered_qty,
      o.unit_cost,
      o.is_received ? "ตรวจรับแล้ว" : "รอตรวจรับ",
      o.receipt_no || "-",
      o.receipt_date_formatted || "-",
      o.invoice_no || "-",
    ])

    exportReportToExcel({
      reportCode: "APM136",
      reportTitle: "รายงานการตรวจรับค่าพ่นกันสนิมและล้างรถ (R.V. 614)",
      params: {
        "บริษัท": companyDisplay,
        "สาขา": branchDisplay,
        "ประเภทบริการ": archiveTypeFilter,
        "สถานะ": archiveStatusFilter,
        "วันที่ค้นหา": `${archiveDateFrom || "-"} ถึง ${archiveDateTo || "-"}`,
      },
      headers,
      rows,
      summary: {
        "จำนวนรายการทั้งหมด": archiveTotalCount,
        "มูลค่ารวมทั้งสิ้น": archiveTotalAmount,
      },
    })
  }

  return (
    <div className="flex flex-col min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs">
      {/* ── TOP HEADER (AS/400 Multi-Screen Architecture) ─────────────────────────── */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              onClick={() => router.push("/purchasing")}
              title="กลับสู่ระบบจัดซื้อ"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div className="h-6 w-px bg-slate-200 dark:bg-slate-700" />
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-amber-500/10 rounded-md text-amber-600 dark:text-amber-400">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="font-bold text-sm text-slate-900 dark:text-white">
                    APM136 : เลือกใบสั่งซื้อ - ออกใบรับของค่าพ่นกันสนิม/ล้างรถ
                  </h1>
                  <Badge variant="outline" className="font-mono text-[10px] bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                    Doc Code: 614
                  </Badge>
                  <Badge variant="secondary" className="font-mono text-[10px] bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20">
                    Multi-Screen Guided Wizard
                  </Badge>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  AS/400 Blueprint: DSPF APM136S / RPG APM136 | BIKOM3 (502) &rarr; BIKOM4 (614)
                </p>
              </div>
            </div>
          </div>

          {/* Tab Switcher */}
          <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => setActiveTab("WIZARD")}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeTab === "WIZARD"
                  ? "bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              ออกใบรับของบริการ (Wizard)
            </button>
            <button
              onClick={() => setActiveTab("ARCHIVE")}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeTab === "ARCHIVE"
                  ? "bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              รายการใบสั่งซื้อ / ประวัติใบรับ 614 (Archive)
            </button>
          </div>
        </div>
      </header>

      {/* ── MAIN CONTENT AREA ────────────────────────────────────────────────────── */}
      <main className="flex-1 p-4 overflow-y-auto">
        {activeTab === "WIZARD" ? (
          <div className="max-w-5xl mx-auto space-y-4">
            {/* Step Progress Breadcrumb */}
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3 shadow-xs">
              <div className="flex items-center justify-between text-xs">
                <div
                  className={`flex items-center gap-2 ${
                    currentStep === "SCRN00"
                      ? "text-amber-600 dark:text-amber-400 font-bold"
                      : "text-slate-500"
                  }`}
                >
                  <span className="w-5 h-5 rounded-full border flex items-center justify-center text-[10px]">
                    1
                  </span>
                  <span>งวดบัญชี G/L (SCRN00)</span>
                </div>
                <div className="h-px w-6 bg-slate-200 dark:bg-slate-700" />
                <div
                  className={`flex items-center gap-2 ${
                    currentStep === "SCRN01"
                      ? "text-amber-600 dark:text-amber-400 font-bold"
                      : "text-slate-500"
                  }`}
                >
                  <span className="w-5 h-5 rounded-full border flex items-center justify-center text-[10px]">
                    2
                  </span>
                  <span>สังกัด & ประเภทบริการ (SCRN01)</span>
                </div>
                <div className="h-px w-6 bg-slate-200 dark:bg-slate-700" />
                <div
                  className={`flex items-center gap-2 ${
                    currentStep === "SCRN02"
                      ? "text-amber-600 dark:text-amber-400 font-bold"
                      : "text-slate-500"
                  }`}
                >
                  <span className="w-5 h-5 rounded-full border flex items-center justify-center text-[10px]">
                    3
                  </span>
                  <span>ข้อมูลใบกำกับ & ใบรับ (SCRN02)</span>
                </div>
                <div className="h-px w-6 bg-slate-200 dark:bg-slate-700" />
                <div
                  className={`flex items-center gap-2 ${
                    currentStep === "SCRN05"
                      ? "text-amber-600 dark:text-amber-400 font-bold"
                      : "text-slate-500"
                  }`}
                >
                  <span className="w-5 h-5 rounded-full border flex items-center justify-center text-[10px]">
                    4
                  </span>
                  <span>ยืนยันข้อมูลใบรับ (SCRN05)</span>
                </div>
                <div className="h-px w-6 bg-slate-200 dark:bg-slate-700" />
                <div
                  className={`flex items-center gap-2 ${
                    currentStep === "SFL03"
                      ? "text-amber-600 dark:text-amber-400 font-bold"
                      : "text-slate-500"
                  }`}
                >
                  <span className="w-5 h-5 rounded-full border flex items-center justify-center text-[10px]">
                    5
                  </span>
                  <span>เลือกใบสั่งซื้อ P/O (SFL03)</span>
                </div>
                <div className="h-px w-6 bg-slate-200 dark:bg-slate-700" />
                <div
                  className={`flex items-center gap-2 ${
                    currentStep === "SCRN03"
                      ? "text-amber-600 dark:text-amber-400 font-bold"
                      : "text-slate-500"
                  }`}
                >
                  <span className="w-5 h-5 rounded-full border flex items-center justify-center text-[10px]">
                    6
                  </span>
                  <span>ตรวจสอบยอดเงิน & บันทึก (SCRN03)</span>
                </div>
              </div>
            </div>

            {/* ── STEP 1: SCRN00 ────────────────────────────────────────────── */}
            {currentStep === "SCRN00" && (
              <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-800/50 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                  <h2 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-amber-600" />
                    หน้าจอเริ่มต้น: ระบุงวดบัญชีแยกประเภททั่วไป (Period For G/L)
                  </h2>
                  <span className="text-[11px] font-mono text-slate-500">FORMAT: SCRN00</span>
                </div>
                <div className="p-6 space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50 dark:bg-slate-800/30 p-4 rounded-lg border border-slate-200 dark:border-slate-700">
                    <div>
                      <label className="block text-slate-600 dark:text-slate-400 mb-1">
                        รหัสเอกสาร (Document Code)
                      </label>
                      <Input
                        value={`${dcode} — ${dcodeName}`}
                        disabled
                        className="font-mono text-red-700 dark:text-red-400 font-bold bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 dark:text-slate-400 mb-1">
                        การประมวลผลรถยนต์ (Process For Car)
                      </label>
                      <Input
                        value={`${accfa} — ประมวลผลสำหรับค่าใช้จ่ายบริการ/พ่นกันสนิม/ล้างรถ`}
                        disabled
                        className="font-mono text-red-700 dark:text-red-400 font-bold bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      />
                    </div>
                  </div>

                  <div className="max-w-md mx-auto space-y-4 pt-2">
                    <div className="space-y-1.5">
                      <label className="block font-bold text-slate-700 dark:text-slate-300">
                        งวดบัญชี G/L (MM/YY) <span className="text-red-500">*</span>
                      </label>
                      <Input
                        value={period}
                        onChange={(e) => setPeriod(e.target.value)}
                        maxLength={5}
                        className="font-mono text-center text-sm font-bold tracking-widest uppercase"
                      />
                      <p className="text-[11px] text-slate-500">
                        ระบุเดือนและปี 2 หลัก เช่น 09/26 สำหรับเดือนกันยายน 2569 / 2026
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 2: SCRN01 ────────────────────────────────────────────── */}
            {currentStep === "SCRN01" && (
              <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-800/50 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                  <h2 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-amber-600" />
                    หน้าจอเลือกสังกัดและประเภทบริการ (Company / Branch / Department / Service Type)
                  </h2>
                  <span className="text-[11px] font-mono text-slate-500">FORMAT: SCRN01</span>
                </div>
                <div className="p-6 space-y-6">
                  {/* Period Display */}
                  <div className="flex justify-between items-center bg-amber-500/10 border border-amber-500/20 px-4 py-2 rounded-md">
                    <span className="text-amber-800 dark:text-amber-300 font-medium">
                      งวดบัญชี G/L: <strong>{period}</strong>
                    </span>
                    <Badge variant="outline" className="bg-white dark:bg-slate-900 font-mono text-[11px]">
                      Doc Code: 614
                    </Badge>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Company */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center">
                        <label className="font-bold text-slate-700 dark:text-slate-300">
                          รหัสบริษัท
                        </label>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setIsCompanyModalOpen(true)}
                          className="h-5 px-1.5 text-[10px] text-amber-600 hover:text-amber-700 font-mono"
                        >
                          F2 ค้นหา
                        </Button>
                      </div>
                      <div className="flex gap-2">
                        <Input
                          value={companyCode}
                          onChange={(e) => setCompanyCode(e.target.value.toUpperCase())}
                          maxLength={2}
                          className="w-16 font-mono font-bold text-center"
                        />
                        <Input
                          value={companyDisplay}
                          disabled
                          className="flex-1 text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        />
                      </div>
                    </div>

                    {/* Branch */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center">
                        <label className="font-bold text-slate-700 dark:text-slate-300">
                          รหัสสาขา
                        </label>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setIsBranchModalOpen(true)}
                          className="h-5 px-1.5 text-[10px] text-amber-600 hover:text-amber-700 font-mono"
                        >
                          F2 ค้นหา
                        </Button>
                      </div>
                      <div className="flex gap-2">
                        <Input
                          value={branchCode}
                          onChange={(e) => setBranchCode(e.target.value.toUpperCase())}
                          maxLength={2}
                          className="w-16 font-mono font-bold text-center"
                        />
                        <Input
                          value={branchDisplay}
                          disabled
                          className="flex-1 text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        />
                      </div>
                    </div>

                    {/* Department */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center">
                        <label className="font-bold text-slate-700 dark:text-slate-300">
                          รหัสแผนก
                        </label>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setIsDeptModalOpen(true)}
                          className="h-5 px-1.5 text-[10px] text-amber-600 hover:text-amber-700 font-mono"
                        >
                          F2 ค้นหา
                        </Button>
                      </div>
                      <div className="flex gap-2">
                        <Input
                          value={deptCode}
                          onChange={(e) => setDeptCode(e.target.value.toUpperCase())}
                          maxLength={2}
                          className="w-16 font-mono font-bold text-center"
                        />
                        <Input
                          value={deptDisplay}
                          disabled
                          className="flex-1 text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Service Type Selection */}
                  <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 space-y-3">
                    <label className="block font-bold text-slate-700 dark:text-slate-200">
                      ประเภทงานบริการ (Service Type)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div
                        onClick={() => handleServiceTypeChange("1")}
                        className={`p-4 rounded-lg border cursor-pointer transition-all flex items-start gap-3 ${
                          serviceType === "1"
                            ? "bg-amber-50 dark:bg-amber-950/30 border-amber-500 shadow-xs"
                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                        }`}
                      >
                        <div className={`p-2 rounded-md ${serviceType === "1" ? "bg-amber-500 text-white" : "bg-slate-100 text-slate-500"}`}>
                          <Sparkles className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-slate-900 dark:text-white">
                              1 — ค่าพ่นกันสนิม (Rustproofing)
                            </span>
                            {serviceType === "1" && <Check className="h-4 w-4 text-amber-600" />}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1">
                            สำหรับรถยนต์ใหม่ / พ่นกันสนิมช่วงล่าง (ผู้จำหน่ายหลัก: 74194)
                          </p>
                        </div>
                      </div>

                      <div
                        onClick={() => handleServiceTypeChange("2")}
                        className={`p-4 rounded-lg border cursor-pointer transition-all flex items-start gap-3 ${
                          serviceType === "2"
                            ? "bg-amber-50 dark:bg-amber-950/30 border-amber-500 shadow-xs"
                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                        }`}
                      >
                        <div className={`p-2 rounded-md ${serviceType === "2" ? "bg-amber-500 text-white" : "bg-slate-100 text-slate-500"}`}>
                          <Wrench className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-slate-900 dark:text-white">
                              2 — ค่าล้างรถ (Car Wash)
                            </span>
                            {serviceType === "2" && <Check className="h-4 w-4 text-amber-600" />}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1">
                            สำหรับล้างทำความสะอาด เคลือบสี และเตรียมส่งมอบ (ผู้จำหน่ายหลัก: 74284)
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 3: SCRN02 ────────────────────────────────────────────── */}
            {currentStep === "SCRN02" && (
              <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-800/50 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                  <h2 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    <FileText className="h-4 w-4 text-amber-600" />
                    หน้าจอกรอกข้อมูลใบกำกับภาษี & รายละเอียดการรับ (Invoice & Receipt Details)
                  </h2>
                  <span className="text-[11px] font-mono text-slate-500">FORMAT: SCRN02</span>
                </div>
                <div className="p-6 space-y-6">
                  {/* Top locked info */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-slate-50 dark:bg-slate-800/30 p-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
                    <div>
                      <span className="text-slate-500 block">บริษัท:</span>
                      <strong className="text-red-700 dark:text-red-400 font-bold">{companyDisplay}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">สาขา:</span>
                      <strong className="text-red-700 dark:text-red-400 font-bold">{branchDisplay}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">แผนก:</span>
                      <strong className="text-red-700 dark:text-red-400 font-bold">{deptDisplay}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">ประเภทบริการ:</span>
                      <Badge variant="outline" className="font-bold text-amber-600 border-amber-500/30">
                        {serviceType === "1" ? "1 — พ่นกันสนิม" : "2 — ล้างรถ"}
                      </Badge>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Vendor No */}
                    <div className="space-y-1.5 md:col-span-2">
                      <div className="flex justify-between items-center">
                        <label className="font-bold text-slate-700 dark:text-slate-300">
                          รหัสผู้จำหน่าย / ผู้ให้บริการ (Vendor No.) <span className="text-red-500">*</span>
                        </label>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setIsVendorModalOpen(true)}
                          className="h-5 px-1.5 text-[10px] text-amber-600 hover:text-amber-700 font-mono"
                        >
                          F4 ค้นหาผู้จำหน่าย
                        </Button>
                      </div>
                      <div className="flex gap-2">
                        <Input
                          value={vendorCode}
                          onChange={(e) => setVendorCode(e.target.value.trim())}
                          maxLength={5}
                          className="w-24 font-mono font-bold text-center"
                        />
                        <Input
                          value={vendorName}
                          disabled
                          className="flex-1 text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        />
                      </div>
                    </div>

                    {/* Invoice No */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        เลขที่ใบกำกับภาษี (Invoice No.) <span className="text-red-500">*</span>
                      </label>
                      <Input
                        value={invoiceNo}
                        onChange={(e) => setInvoiceNo(e.target.value.toUpperCase())}
                        maxLength={15}
                        className="font-mono font-bold"
                      />
                    </div>

                    {/* Invoice Date */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        วันที่ใบกำกับภาษี (Invoice Date) <span className="text-red-500">*</span>
                      </label>
                      <AS400DatePicker
                        value={invoiceDate}
                        onChange={setInvoiceDate}
                      />
                    </div>

                    {/* Invoice Amount */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        จำนวนเงินตามใบกำกับภาษี (Invoice Amount) <span className="text-red-500">*</span>
                      </label>
                      <Input
                        type="number"
                        step="0.01"
                        value={invoiceAmount}
                        onChange={(e) => handleInvoiceAmountChange(parseFloat(e.target.value) || 0)}
                        onFocus={(e) => e.target.select()}
                        className="font-mono font-bold text-right text-sm text-purple-700 dark:text-purple-400"
                      />
                    </div>

                    {/* VAT Amount */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        จำนวนภาษีมูลค่าเพิ่ม (V.A.T. Amount 7%)
                      </label>
                      <Input
                        type="number"
                        step="0.01"
                        value={vatAmount}
                        onChange={(e) => setVatAmount(parseFloat(e.target.value) || 0)}
                        onFocus={(e) => e.target.select()}
                        className="font-mono font-bold text-right text-sm text-purple-700 dark:text-purple-400"
                      />
                    </div>

                    {/* Receipt Date */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        วันที่ตรวจรับ (Receipt Date) <span className="text-red-500">*</span>
                      </label>
                      <AS400DatePicker
                        value={receiptDate}
                        onChange={setReceiptDate}
                      />
                    </div>

                    {/* Receipt No Preview */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        เลขที่ใบรับของประมาณการ (Receipt No. 614)
                      </label>
                      <Input
                        value={`#${receiptNoPreview} (ระบบจะสร้างอัตโนมัติเมื่อบันทึก)`}
                        disabled
                        className="font-mono text-red-700 dark:text-red-400 font-bold bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 4: SCRN05 ────────────────────────────────────────────── */}
            {currentStep === "SCRN05" && (
              <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-800/50 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                  <h2 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    หน้าจอยืนยันความถูกต้องของข้อมูลใบกำกับ & ใบรับของ (Header Verification)
                  </h2>
                  <span className="text-[11px] font-mono text-slate-500">FORMAT: SCRN05</span>
                </div>
                <div className="p-6 space-y-6">
                  <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-slate-50/50 dark:bg-slate-800/30">
                    <div className="p-4 border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
                      <p className="font-bold text-sm text-slate-800 dark:text-slate-200">
                        กรุณาตรวจสอบความถูกต้องของข้อมูลก่อนเลือกรายการสั่งซื้อ (Press Enter - Accept And Continue To Process)
                      </p>
                    </div>
                    <div className="p-4 grid grid-cols-2 md:grid-cols-3 gap-y-4 gap-x-6 text-xs">
                      <div>
                        <span className="text-slate-500 block">บริษัท:</span>
                        <strong className="text-sm font-semibold">{companyDisplay}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">สาขา:</span>
                        <strong className="text-sm font-semibold">{branchDisplay}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">แผนก:</span>
                        <strong className="text-sm font-semibold">{deptDisplay}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">ประเภทบริการ:</span>
                        <Badge variant="outline" className="font-bold text-amber-600 border-amber-500/30 text-xs">
                          {serviceType === "1" ? "1 — พ่นกันสนิม" : "2 — ล้างรถ"}
                        </Badge>
                      </div>
                      <div>
                        <span className="text-slate-500 block">ผู้จำหน่าย:</span>
                        <strong className="text-sm font-semibold">{vendorName} ({vendorCode})</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">วันที่ตรวจรับ:</span>
                        <strong className="font-mono text-sm">{receiptDate}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">เลขที่ใบกำกับภาษี:</span>
                        <strong className="font-mono text-sm text-indigo-700 dark:text-indigo-400">{invoiceNo}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">วันที่ใบกำกับภาษี:</span>
                        <strong className="font-mono text-sm">{invoiceDate}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">จำนวนเงินตามใบกำกับ:</span>
                        <strong className="font-mono text-sm text-purple-700 dark:text-purple-400">
                          {formatCurrency(invoiceAmount)} บาท
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">ภาษีมูลค่าเพิ่ม (7%):</span>
                        <strong className="font-mono text-sm text-purple-700 dark:text-purple-400">
                          {formatCurrency(vatAmount)} บาท
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">ยอดรวมทั้งสิ้น (Total):</span>
                        <strong className="font-mono text-sm text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(invoiceAmount + vatAmount)} บาท
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 5: SFL03 (Subfile Table) ─────────────────────────────── */}
            {currentStep === "SFL03" && (
              <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-800/50 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <Car className="h-4 w-4 text-amber-600" />
                    <h2 className="font-bold text-slate-800 dark:text-slate-200">
                      รายการใบสั่งซื้อบริการที่รอออกใบรับของ (P/O Subfile SFL03)
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={fetchSubfileOrders}
                      disabled={loadingSubfile}
                      className="h-7 text-xs font-mono gap-1"
                    >
                      <RefreshCw className={`h-3 w-3 ${loadingSubfile ? "animate-spin" : ""}`} /> F5 รีเฟรช
                    </Button>
                    <span className="text-[11px] font-mono text-slate-500">FORMAT: SFL03</span>
                  </div>
                </div>

                {/* Subfile Control Summary Header (CTL03) */}
                <div className="p-3 bg-amber-50/50 dark:bg-amber-950/20 border-b border-slate-200 dark:border-slate-800 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500 block">ผู้จำหน่าย:</span>
                    <strong>{vendorName} ({vendorCode})</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">เลขที่ใบกำกับภาษี:</span>
                    <strong className="font-mono">{invoiceNo}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">ยอดเงินตามใบกำกับ:</span>
                    <strong className="font-mono text-purple-700 dark:text-purple-400">
                      {formatCurrency(invoiceAmount)} บาท
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">วันที่ตรวจรับ:</span>
                    <strong className="font-mono">{receiptDate}</strong>
                  </div>
                </div>

                <div className="p-4 space-y-3">
                  <div className="rounded-md border border-slate-200 dark:border-slate-800 overflow-x-auto">
                    <Table>
                      <TableHeader className="bg-slate-100 dark:bg-slate-800 text-[11px]">
                        <TableRow>
                          <TableHead className="w-12 text-center">เลือก</TableHead>
                          <TableHead className="w-24 font-mono">เลขที่ P/O</TableHead>
                          <TableHead className="w-24 font-mono">วันที่ P/O</TableHead>
                          <TableHead className="w-28 font-mono">รหัสบริการ</TableHead>
                          <TableHead className="w-40 font-mono">เลขตัวถัง (Chassis)</TableHead>
                          <TableHead className="w-28 font-mono">เลขเครื่องยนต์</TableHead>
                          <TableHead className="w-20 font-mono text-right">ราคาทุน</TableHead>
                          <TableHead className="w-16 font-mono text-center">คลัง</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody className="text-xs">
                        {loadingSubfile ? (
                          <TableRow>
                            <TableCell colSpan={8} className="text-center py-8 text-slate-500">
                              กำลังโหลดรายการใบสั่งซื้อ...
                            </TableCell>
                          </TableRow>
                        ) : subfileOrders.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={8} className="text-center py-8 text-slate-500">
                              ไม่พบรายการใบสั่งซื้อบริการสำหรับผู้จำหน่ายและสังกัดนี้
                            </TableCell>
                          </TableRow>
                        ) : (
                          subfileOrders.map((item) => {
                            const isSelected =
                              selectedItem?.po_no === item.po_no &&
                              selectedItem?.seq_no === item.seq_no
                            return (
                              <TableRow
                                key={`${item.po_no}-${item.seq_no}`}
                                onClick={() => setSelectedItem(item)}
                                className={`cursor-pointer transition-colors ${
                                  isSelected
                                    ? "bg-amber-100/60 dark:bg-amber-950/40 font-semibold"
                                    : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                }`}
                              >
                                <TableCell className="text-center">
                                  <input
                                    type="radio"
                                    name="subfile_selection"
                                    checked={isSelected}
                                    onChange={() => setSelectedItem(item)}
                                    className="accent-amber-600"
                                  />
                                </TableCell>
                                <TableCell className="font-mono font-bold text-amber-700 dark:text-amber-400">
                                  #{item.po_no}
                                </TableCell>
                                <TableCell className="font-mono">{item.po_date_formatted}</TableCell>
                                <TableCell className="font-mono">{item.product_code}</TableCell>
                                <TableCell className="font-mono font-bold text-[11px] text-slate-800 dark:text-slate-200">
                                  {item.chassis_no || "-"}
                                </TableCell>
                                <TableCell className="font-mono text-[11px]">{item.engine_no || "-"}</TableCell>
                                <TableCell className="text-right font-mono text-purple-700 dark:text-purple-400 font-bold">
                                  {formatCurrency(item.unit_cost)}
                                </TableCell>
                                <TableCell className="text-center font-mono">{item.warehouse_code}</TableCell>
                              </TableRow>
                            )
                          })
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 6: SCRN03 ────────────────────────────────────────────── */}
            {currentStep === "SCRN03" && selectedItem && (
              <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-800/50 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                  <h2 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    หน้าจอเปรียบเทียบยอดเงิน & ยืนยันการออกใบรับของ 614 (SCRN03 Review)
                  </h2>
                  <span className="text-[11px] font-mono text-slate-500">FORMAT: SCRN03</span>
                </div>
                <div className="p-6 space-y-6">
                  {/* Selected P/O details */}
                  <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-lg border border-slate-200 dark:border-slate-700 space-y-3">
                    <h3 className="font-bold text-slate-700 dark:text-slate-300">
                      รายการใบสั่งซื้อที่เลือกตรวจรับ:
                    </h3>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                      <div>
                        <span className="text-slate-500 block">เลขที่ P/O:</span>
                        <strong className="font-mono text-amber-700 dark:text-amber-400">
                          #{selectedItem.po_no} (ลำดับ {selectedItem.seq_no})
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">เลขตัวถัง (Chassis):</span>
                        <strong className="font-mono font-bold">{selectedItem.chassis_no || "-"}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">เลขเครื่องยนต์:</span>
                        <strong className="font-mono">{selectedItem.engine_no || "-"}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">รหัสบริการ:</span>
                        <strong className="font-mono">{selectedItem.product_code}</strong>
                      </div>
                    </div>
                  </div>

                  {/* AS/400 Amount Comparison Box (SCRN03 Spec) */}
                  <div className="max-w-xl mx-auto border-2 border-slate-300 dark:border-slate-700 p-6 rounded-lg bg-white dark:bg-slate-900 space-y-4 shadow-sm">
                    <div className="flex justify-between items-center text-sm border-b pb-2">
                      <span className="text-slate-600 dark:text-slate-400">
                        ยอดเงินตามใบกำกับภาษี (R.V. Amount):
                      </span>
                      <strong className="font-mono text-base text-slate-900 dark:text-white">
                        {formatCurrency(invoiceAmount)} บาท
                      </strong>
                    </div>

                    <div className="flex justify-between items-center text-sm border-b pb-2">
                      <span className="text-slate-600 dark:text-slate-400">
                        ราคาทุนตามใบสั่งซื้อ (Cost Amount):
                      </span>
                      <strong className="font-mono text-base text-purple-700 dark:text-purple-400">
                        {formatCurrency(selectedItem.unit_cost)} บาท
                      </strong>
                    </div>

                    {/* Balance Left calculation DBAL$ = INVAT# - Cost */}
                    {(() => {
                      const balanceLeft = invoiceAmount - selectedItem.unit_cost
                      return (
                        <div
                          className={`flex justify-between items-center text-sm p-3 rounded-md font-bold ${
                            balanceLeft === 0
                              ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400"
                              : balanceLeft > 0
                              ? "bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400"
                              : "bg-pink-50 dark:bg-pink-950/30 text-pink-700 dark:text-pink-400"
                          }`}
                        >
                          <span>ผลต่างยอดเงิน (Balance Left):</span>
                          <span className="font-mono text-base">
                            {formatCurrency(balanceLeft)} บาท
                          </span>
                        </div>
                      )
                    })()}

                    <div className="pt-2 text-center text-slate-500 text-[11px]">
                      กดปุ่มบันทึก หรือกด Enter เพื่อยืนยันการออกใบรับของ 614 เข้าสู่ระบบบัญชี
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ── ARCHIVE / HISTORICAL ORDERS TAB ──────────────────────────────────── */
          <div className="space-y-4">
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-lg shadow-xs flex items-center justify-between">
                <div>
                  <span className="text-slate-500 text-[11px] block">รายการ P/O ทั้งหมด</span>
                  <span className="text-lg font-bold font-mono text-slate-900 dark:text-white">
                    {archiveTotalCount} รายการ
                  </span>
                  <span className="text-slate-400 text-[10px] block mt-0.5">
                    มูลค่า {formatCurrency(archiveTotalAmount)} บาท
                  </span>
                </div>
                <div className="p-3 bg-blue-500/10 text-blue-600 rounded-lg">
                  <FileText className="h-5 w-5" />
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-lg shadow-xs flex items-center justify-between">
                <div>
                  <span className="text-slate-500 text-[11px] block">รอออกใบรับของ (Pending)</span>
                  <span className="text-lg font-bold font-mono text-amber-600 dark:text-amber-400">
                    {archivePendingCount} รายการ
                  </span>
                  <span className="text-slate-400 text-[10px] block mt-0.5">
                    ยังไม่ได้บันทึกรับใน BIKOM4
                  </span>
                </div>
                <div className="p-3 bg-amber-500/10 text-amber-600 rounded-lg">
                  <Clock className="h-5 w-5" />
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-lg shadow-xs flex items-center justify-between">
                <div>
                  <span className="text-slate-500 text-[11px] block">ออกใบรับของแล้ว (Received)</span>
                  <span className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400">
                    {archiveReceivedCount} รายการ
                  </span>
                  <span className="text-slate-400 text-[10px] block mt-0.5">
                    มีเลขที่เอกสาร 614 แล้ว
                  </span>
                </div>
                <div className="p-3 bg-emerald-500/10 text-emerald-600 rounded-lg">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-lg shadow-xs space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
                {/* Service Type Filter */}
                <div>
                  <label className="text-slate-500 block mb-1">ประเภทบริการ</label>
                  <select
                    value={archiveTypeFilter}
                    onChange={(e) => {
                      setArchiveTypeFilter(e.target.value)
                      setArchivePage(1)
                    }}
                    className="w-full h-8 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2"
                  >
                    <option value="ALL">ทุกประเภทบริการ</option>
                    <option value="1">1 — ค่าพ่นกันสนิม</option>
                    <option value="2">2 — ค่าล้างรถ</option>
                    <option value="OTHER">อื่นๆ</option>
                  </select>
                </div>

                {/* Status Filter */}
                <div>
                  <label className="text-slate-500 block mb-1">สถานะการรับของ</label>
                  <select
                    value={archiveStatusFilter}
                    onChange={(e) => {
                      setArchiveStatusFilter(e.target.value)
                      setArchivePage(1)
                    }}
                    className="w-full h-8 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2"
                  >
                    <option value="ALL">สถานะทั้งหมด</option>
                    <option value="PENDING">รอออกใบรับของ (Pending)</option>
                    <option value="RECEIVED">ออกใบรับแล้ว (Received)</option>
                  </select>
                </div>

                {/* Date From */}
                <div>
                  <label className="text-slate-500 block mb-1">ตั้งแต่วันที่ P/O</label>
                  <AS400DatePicker
                    value={archiveDateFrom}
                    onChange={(val) => {
                      setArchiveDateFrom(val)
                      setArchivePage(1)
                    }}
                  />
                </div>

                {/* Date To */}
                <div>
                  <label className="text-slate-500 block mb-1">ถึงวันที่ P/O</label>
                  <AS400DatePicker
                    value={archiveDateTo}
                    onChange={(val) => {
                      setArchiveDateTo(val)
                      setArchivePage(1)
                    }}
                  />
                </div>

                {/* Search Text */}
                <div>
                  <label className="text-slate-500 block mb-1">ค้นหาคำ (Search)</label>
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                    <Input
                      value={archiveSearch}
                      onChange={(e) => {
                        setArchiveSearch(e.target.value)
                        setArchivePage(1)
                      }}
                      className="pl-8 h-8 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-between items-center pt-1 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[11px] text-slate-500">
                  แสดงรายการที่ {((archivePage - 1) * archivePageSize) + 1} -{" "}
                  {Math.min(archivePage * archivePageSize, archiveOrders.length)} จากทั้งหมด{" "}
                  <strong>{archiveOrders.length}</strong> รายการ
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleExportExcel}
                    className="h-7 text-xs font-mono gap-1"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> ส่งออก Excel
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={fetchArchiveOrders}
                    disabled={archiveLoading}
                    className="h-7 text-xs font-mono gap-1"
                  >
                    <RefreshCw className={`h-3 w-3 ${archiveLoading ? "animate-spin" : ""}`} /> รีเฟรช
                  </Button>
                </div>
              </div>
            </div>

            {/* Archive Table */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 text-[11px]">
                  <TableRow>
                    <TableHead className="w-16 font-mono text-center">ลำดับ</TableHead>
                    <TableHead className="w-24 font-mono">เลขที่ P/O</TableHead>
                    <TableHead className="w-24 font-mono">วันที่ P/O</TableHead>
                    <TableHead className="w-32">ผู้จำหน่าย</TableHead>
                    <TableHead className="w-28">ประเภทบริการ</TableHead>
                    <TableHead className="w-40 font-mono">เลขตัวถัง (Chassis)</TableHead>
                    <TableHead className="w-28 font-mono">เลขเครื่อง</TableHead>
                    <TableHead className="w-24 font-mono text-right">ราคาทุน</TableHead>
                    <TableHead className="w-24 text-center">สถานะ</TableHead>
                    <TableHead className="w-24 font-mono text-center">เลขที่ใบรับ</TableHead>
                    <TableHead className="w-24 font-mono">วันที่รับ</TableHead>
                    <TableHead className="w-24 font-mono">เลขที่ใบกำกับ</TableHead>
                    <TableHead className="w-16 text-center">การกระทำ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs">
                  {archiveLoading ? (
                    <TableRow>
                      <TableCell colSpan={13} className="text-center py-8 text-slate-500">
                        กำลังโหลดข้อมูล...
                      </TableCell>
                    </TableRow>
                  ) : paginatedArchiveOrders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={13} className="text-center py-8 text-slate-500">
                        ไม่พบข้อมูลตามเงื่อนไขที่เลือก
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedArchiveOrders.map((item, idx) => {
                      const rowNum = (archivePage - 1) * archivePageSize + idx + 1
                      const isSelected =
                        archiveSelectedOrder?.po_no === item.po_no &&
                        archiveSelectedOrder?.seq_no === item.seq_no
                      return (
                        <TableRow
                          key={`${item.po_no}-${item.seq_no}`}
                          onClick={() => setArchiveSelectedOrder(item)}
                          onDoubleClick={() => {
                            if (item.is_received) {
                              setActiveOrderToPrint(item)
                              setIsPrintModalOpen(true)
                            } else {
                              // Load into wizard
                              setSelectedItem(item)
                              setVendorCode(item.vendor_code)
                              setVendorName(item.vendor_name)
                              setServiceType(item.vendor_code === "74194" ? "1" : "2")
                              setActiveTab("WIZARD")
                              setCurrentStep("SCRN02")
                            }
                          }}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-amber-100/60 dark:bg-amber-950/40"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                          }`}
                          title="ดับเบิลคลิกเพื่อเปิดดูใบรับของ หรือเข้าสู่วิซาร์ด"
                        >
                          <TableCell className="text-center font-mono">{rowNum}</TableCell>
                          <TableCell className="font-mono font-bold text-amber-700 dark:text-amber-400">
                            #{item.po_no}
                          </TableCell>
                          <TableCell className="font-mono">{item.po_date_formatted}</TableCell>
                          <TableCell className="truncate max-w-[120px]" title={item.vendor_name}>
                            {item.vendor_name || item.vendor_code}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[10px] font-medium">
                              {item.expense_category}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono font-bold text-[11px] text-slate-800 dark:text-slate-200">
                            {item.chassis_no || "-"}
                          </TableCell>
                          <TableCell className="font-mono text-[11px]">{item.engine_no || "-"}</TableCell>
                          <TableCell className="text-right font-mono font-bold text-purple-700 dark:text-purple-400">
                            {formatCurrency(item.unit_cost)}
                          </TableCell>
                          <TableCell className="text-center">
                            {item.is_received ? (
                              <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-[10px]">
                                ตรวจรับแล้ว
                              </Badge>
                            ) : (
                              <Badge className="bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 text-[10px]">
                                รอตรวจรับ
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-center font-bold text-indigo-700 dark:text-indigo-400">
                            {item.receipt_no ? `#${item.receipt_no}` : "-"}
                          </TableCell>
                          <TableCell className="font-mono">{item.receipt_date_formatted || "-"}</TableCell>
                          <TableCell className="font-mono">{item.invoice_no || "-"}</TableCell>
                          <TableCell className="text-center">
                            {item.is_received && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setActiveOrderToPrint(item)
                                  setIsPrintModalOpen(true)
                                }}
                                className="h-6 w-6 p-0 text-indigo-600"
                                title="พิมพ์ใบรับของ 614"
                              >
                                <Printer className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-lg text-xs">
              <span className="text-slate-500">
                หน้า {archivePage} จาก {totalArchivePages}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setArchivePage((p) => Math.max(p - 1, 1))}
                  disabled={archivePage <= 1}
                  className="h-7 text-xs font-mono"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> ก่อนหน้า
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setArchivePage((p) => Math.min(p + 1, totalArchivePages))}
                  disabled={archivePage >= totalArchivePages}
                  className="h-7 text-xs font-mono"
                >
                  ถัดไป <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ── BOTTOM AS/400 FUNCTION KEY BAR ───────────────────────────────────────── */}
      <footer className="bg-slate-900 text-white border-t border-slate-800 px-4 py-2.5 shadow-lg flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {activeTab === "WIZARD" ? (
            <>
              {currentStep !== "SCRN00" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handlePrevStep}
                  className="h-8 bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700 text-xs font-mono gap-1"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> F12 ย้อนกลับ
                </Button>
              )}
              {currentStep === "SCRN01" && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsCompanyModalOpen(true)}
                    className="h-8 bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700 text-xs font-mono gap-1"
                  >
                    <Search className="h-3.5 w-3.5" /> F2 ค้นหารหัส
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsReprintModalOpen(true)}
                    className="h-8 bg-slate-800 text-amber-300 border-amber-500/50 hover:bg-slate-700 text-xs font-mono gap-1"
                  >
                    <Printer className="h-3.5 w-3.5" /> F5 พิมพ์ใบรับซ้ำ (Reprint)
                  </Button>
                </>
              )}
              {currentStep === "SFL03" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchSubfileOrders}
                  className="h-8 bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700 text-xs font-mono gap-1"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> F5 รีเฟรช P/O
                </Button>
              )}
              {currentStep === "SCRN03" ? (
                <Button
                  size="sm"
                  onClick={handleSaveReceiveService}
                  disabled={submitting}
                  className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5 shadow-sm"
                >
                  <Check className="h-3.5 w-3.5" /> บันทึกออกใบรับของ 614 (Enter)
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={handleNextStep}
                  className="h-8 bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs gap-1.5 shadow-sm"
                >
                  ถัดไป (Enter) <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              )}
            </>
          ) : (
            <>
              <Button
                size="sm"
                onClick={() => {
                  setActiveTab("WIZARD")
                  resetWizard()
                }}
                className="h-8 bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs gap-1.5 shadow-sm"
              >
                <Plus className="h-3.5 w-3.5" /> F1 ออกใบรับของบริการใหม่
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!archiveSelectedOrder || !archiveSelectedOrder.is_received}
                onClick={() => {
                  if (archiveSelectedOrder) {
                    setActiveOrderToPrint(archiveSelectedOrder)
                    setIsPrintModalOpen(true)
                  }
                }}
                className="h-8 bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700 text-xs font-mono gap-1.5 text-indigo-400"
              >
                <Printer className="h-3.5 w-3.5" /> F2 พิมพ์ใบรับ 614
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchArchiveOrders}
                className="h-8 bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700 text-xs font-mono gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" /> F5 รีเฟรช
              </Button>
            </>
          )}
        </div>

        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/purchasing")}
            className="h-8 text-xs font-mono text-slate-400 hover:text-white"
          >
            F3 สิ้นสุดการทำงาน / ออก (Exit)
          </Button>
        </div>
      </footer>

      {/* ── MODAL: PRINT RECEIPT VOUCHER (DOC CODE 614) ──────────────────────────── */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white text-slate-900">
          <DialogHeader className="p-4 border-b bg-slate-50 flex justify-between items-center">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Printer className="h-4 w-4 text-amber-600" />
              พิมพ์เอกสารใบรับของค่าพ่นกันสนิม/ล้างรถ (Receipt Voucher — Doc Code 614)
            </DialogTitle>
          </DialogHeader>

          <div className="p-6 overflow-y-auto flex-1 font-sans space-y-4 text-xs">
            <div className="border border-slate-300 p-6 rounded-md shadow-xs space-y-4 bg-white">
              {/* Header */}
              <div className="text-center border-b pb-3 space-y-1">
                <h2 className="text-base font-bold text-slate-900">{companyDisplay}</h2>
                <p className="text-slate-600 text-xs">
                  ใบรับของค่าพ่นกันสนิม/ล้างรถ (RECEIPT VOUCHER - OTHER EXPENSE)
                </p>
                <div className="flex justify-between items-center text-[11px] text-slate-500 pt-2 font-mono">
                  <span>
                    เลขที่เอกสารรับ: <strong>#{activeOrderToPrint?.receipt_no || savedReceiptNo || "614-DRAFT"}</strong>
                  </span>
                  <span>
                    วันที่ตรวจรับ: <strong>{activeOrderToPrint?.receipt_date_formatted || receiptDate}</strong>
                  </span>
                </div>
              </div>

              {/* Vendor & Order Info */}
              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded border border-slate-200">
                <div>
                  <span className="text-slate-500">ผู้จำหน่าย / ผู้ให้บริการ:</span>{" "}
                  <strong>{activeOrderToPrint?.vendor_name || vendorName}</strong> ({activeOrderToPrint?.vendor_code || vendorCode})
                </div>
                <div>
                  <span className="text-slate-500">เลขที่ใบสั่งซื้อ (P/O):</span>{" "}
                  <strong className="font-mono">#{activeOrderToPrint?.po_no}</strong> (ลำดับ {activeOrderToPrint?.seq_no})
                </div>
                <div>
                  <span className="text-slate-500">ประเภทงานบริการ:</span>{" "}
                  <strong className="font-bold text-amber-700">
                    {activeOrderToPrint?.expense_category || (serviceType === "1" ? "ค่าพ่นกันสนิม" : "ค่าล้างรถ")}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">เลขที่ใบกำกับภาษี:</span>{" "}
                  <strong className="font-mono">{invoiceNo || activeOrderToPrint?.invoice_no || "-"}</strong>
                </div>
                <div>
                  <span className="text-slate-500">วันที่ใบกำกับภาษี:</span>{" "}
                  <strong className="font-mono">{invoiceDate || activeOrderToPrint?.invoice_date_formatted || "-"}</strong>
                </div>
                <div>
                  <span className="text-slate-500">แผนก:</span>{" "}
                  <strong>{deptDisplay}</strong>
                </div>
              </div>

              {/* Service Line Item Detail */}
              <Table className="text-xs border">
                <TableHeader className="bg-slate-100">
                  <TableRow>
                    <TableHead className="w-10 text-center">#</TableHead>
                    <TableHead className="w-28 font-mono">รหัสบริการ</TableHead>
                    <TableHead>รายละเอียด / งานบริการ</TableHead>
                    <TableHead className="w-40 font-mono">เลขตัวถัง (Chassis)</TableHead>
                    <TableHead className="w-28 font-mono">เลขเครื่อง</TableHead>
                    <TableHead className="w-16 text-right">จำนวน</TableHead>
                    <TableHead className="w-28 text-right">ราคาทุน (บาท)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="text-center font-mono py-2">1</TableCell>
                    <TableCell className="font-mono font-bold py-2">{activeOrderToPrint?.product_code}</TableCell>
                    <TableCell className="py-2">
                      {activeOrderToPrint?.product_name || (serviceType === "1" ? "ค่าพ่นกันสนิมใต้ท้องรถ" : "ค่าล้างอัดฉีดและเคลือบสี")}
                    </TableCell>
                    <TableCell className="font-mono font-bold text-[11px] py-2">{activeOrderToPrint?.chassis_no || "-"}</TableCell>
                    <TableCell className="font-mono text-[11px] py-2">{activeOrderToPrint?.engine_no || "-"}</TableCell>
                    <TableCell className="text-right font-mono font-bold py-2">1 งาน</TableCell>
                    <TableCell className="text-right font-mono font-bold py-2 text-purple-700">
                      {formatCurrency(activeOrderToPrint?.unit_cost || invoiceAmount || 0)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>

              {/* Amount & VAT Summary */}
              {(() => {
                const subtotal = activeOrderToPrint?.unit_cost || invoiceAmount || 0
                const vat = activeOrderToPrint?.is_received && activeOrderToPrint?.po_no ? vatAmount : Math.round(subtotal * 0.07 * 100) / 100
                const grandTotal = subtotal + vat
                return (
                  <div className="space-y-3">
                    <div className="flex justify-end">
                      <div className="w-64 space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-600">มูลค่าบริการ (Subtotal):</span>
                          <span className="font-mono font-bold">{formatCurrency(subtotal)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600">ภาษีมูลค่าเพิ่ม 7% (VAT):</span>
                          <span className="font-mono font-bold">{formatCurrency(vat)}</span>
                        </div>
                        <div className="flex justify-between border-t pt-1 font-bold text-sm text-slate-900">
                          <span>ยอดรวมทั้งสิ้น (Grand Total):</span>
                          <span className="font-mono text-purple-700">{formatCurrency(grandTotal)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="bg-slate-50 p-2.5 rounded border border-slate-200 text-xs">
                      <span className="text-slate-500 font-medium">จำนวนเงินตัวอักษร:</span>{" "}
                      <strong className="text-slate-900">{thaiBahtText(grandTotal)}</strong>
                    </div>
                  </div>
                )
              })()}

              {/* Signatures */}
              <div className="grid grid-cols-4 gap-4 pt-6 text-center text-[11px] text-slate-600 border-t">
                <div className="space-y-8">
                  <p>ผู้ตรวจรับบริการ</p>
                  <div className="border-b border-dashed border-slate-400 w-3/4 mx-auto" />
                  <p>(....................................................)</p>
                </div>
                <div className="space-y-8">
                  <p>ผู้จัดทำเอกสาร</p>
                  <div className="border-b border-dashed border-slate-400 w-3/4 mx-auto" />
                  <p>(....................................................)</p>
                </div>
                <div className="space-y-8">
                  <p>ผู้จัดการฝ่ายจัดซื้อ / บริการ</p>
                  <div className="border-b border-dashed border-slate-400 w-3/4 mx-auto" />
                  <p>(....................................................)</p>
                </div>
                <div className="space-y-8">
                  <p>สมุห์บัญชี / เจ้าหน้าที่บัญชี</p>
                  <div className="border-b border-dashed border-slate-400 w-3/4 mx-auto" />
                  <p>(....................................................)</p>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="p-4 border-t bg-slate-50 flex justify-between items-center">
            <span className="text-[11px] text-slate-500 font-mono">
              AS/400 Form: APM136S / Record: SCRN03 (Doc Code 614)
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsPrintModalOpen(false)}
                className="h-8 text-xs font-mono"
              >
                ปิดหน้าต่าง
              </Button>
              <Button
                size="sm"
                onClick={() => window.print()}
                className="h-8 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs gap-1.5"
              >
                <Printer className="h-3.5 w-3.5" /> สั่งพิมพ์เอกสาร
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── MODAL: F5 REPRINT DIALOG ─────────────────────────────────────────────── */}
      <Dialog open={isReprintModalOpen} onOpenChange={setIsReprintModalOpen}>
        <DialogContent className="max-w-md bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Printer className="h-4 w-4 text-amber-600" />
              พิมพ์ซ้ำเอกสารใบรับของ (F5 Reprint Receipt No...)
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              ระบุปี 2 หลักและเลขที่ใบรับของ 614 ตาม AS/400 APM136 (YAR# / RVNO#)
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-4 text-xs">
            <div className="flex gap-3 items-center">
              <div className="space-y-1">
                <label className="text-slate-600 block">ปี (YY)</label>
                <Input
                  value={reprintYear}
                  onChange={(e) => setReprintYear(e.target.value)}
                  maxLength={2}
                  className="w-16 font-mono text-center font-bold"
                />
              </div>
              <span className="text-slate-400 font-bold text-lg pt-4">/</span>
              <div className="flex-1 space-y-1">
                <label className="text-slate-600 block">เลขที่ใบรับของ (Receipt No.)</label>
                <Input
                  value={reprintReceiptNo}
                  onChange={(e) => setReprintReceiptNo(e.target.value.trim())}
                  placeholder="เช่น 614001 หรือ 10001"
                  className="font-mono font-bold"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="flex justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsReprintModalOpen(false)}
              className="text-xs font-mono"
            >
              F12 ยกเลิก
            </Button>
            <Button
              size="sm"
              onClick={handleExecuteReprint}
              className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" /> ดึงเอกสารพิมพ์ซ้ำ (Enter)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── MODAL: COMPANY SEARCH (CTLCMP) ───────────────────────────────────────── */}
      <Dialog open={isCompanyModalOpen} onOpenChange={setIsCompanyModalOpen}>
        <DialogContent className="max-w-lg bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Building2 className="h-4 w-4 text-amber-600" />
              ค้นหารหัสบริษัท (Company Code Lookup — CTLCMP)
            </DialogTitle>
          </DialogHeader>
          <div className="py-2 max-h-80 overflow-y-auto">
            <Table className="text-xs">
              <TableHeader className="bg-slate-100">
                <TableRow>
                  <TableHead className="w-20 font-mono">รหัส</TableHead>
                  <TableHead>ชื่อบริษัท</TableHead>
                  <TableHead className="w-16 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {companies.map((c) => (
                  <TableRow
                    key={c.code}
                    className="cursor-pointer hover:bg-slate-50"
                    onClick={() => {
                      setCompanyCode(c.code)
                      setIsCompanyModalOpen(false)
                    }}
                  >
                    <TableCell className="font-mono font-bold text-amber-700">{c.code}</TableCell>
                    <TableCell>{c.name}</TableCell>
                    <TableCell className="text-center">
                      <Button size="sm" variant="ghost" className="h-6 px-2 text-xs">
                        เลือก
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── MODAL: BRANCH SEARCH (CTLBRN) ────────────────────────────────────────── */}
      <Dialog open={isBranchModalOpen} onOpenChange={setIsBranchModalOpen}>
        <DialogContent className="max-w-lg bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-amber-600" />
              ค้นหารหัสสาขา (Branch Code Lookup — CTLBRN)
            </DialogTitle>
          </DialogHeader>
          <div className="py-2 max-h-80 overflow-y-auto">
            <Table className="text-xs">
              <TableHeader className="bg-slate-100">
                <TableRow>
                  <TableHead className="w-20 font-mono">รหัส</TableHead>
                  <TableHead>ชื่อสาขา</TableHead>
                  <TableHead className="w-16 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {branches.map((b) => {
                  const bCode = b.branch_code || (b.code ? b.code.slice(-2) : "00")
                  return (
                    <TableRow
                      key={b.code || bCode}
                      className="cursor-pointer hover:bg-slate-50"
                      onClick={() => {
                        setBranchCode(bCode)
                        setIsBranchModalOpen(false)
                      }}
                    >
                      <TableCell className="font-mono font-bold text-amber-700">{bCode}</TableCell>
                      <TableCell>{b.name}</TableCell>
                      <TableCell className="text-center">
                        <Button size="sm" variant="ghost" className="h-6 px-2 text-xs">
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── MODAL: DEPT SEARCH (CTLDEP) ──────────────────────────────────────────── */}
      <Dialog open={isDeptModalOpen} onOpenChange={setIsDeptModalOpen}>
        <DialogContent className="max-w-lg bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Layers className="h-4 w-4 text-amber-600" />
              ค้นหารหัสแผนก (Department Code Lookup — CTLDEP)
            </DialogTitle>
          </DialogHeader>
          <div className="py-2 max-h-80 overflow-y-auto">
            <Table className="text-xs">
              <TableHeader className="bg-slate-100">
                <TableRow>
                  <TableHead className="w-20 font-mono">รหัส</TableHead>
                  <TableHead>ชื่อแผนก</TableHead>
                  <TableHead className="w-16 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {departments.map((d) => (
                  <TableRow
                    key={d.code}
                    className="cursor-pointer hover:bg-slate-50"
                    onClick={() => {
                      setDeptCode(d.code)
                      setIsDeptModalOpen(false)
                    }}
                  >
                    <TableCell className="font-mono font-bold text-amber-700">{d.code}</TableCell>
                    <TableCell>{d.name}</TableCell>
                    <TableCell className="text-center">
                      <Button size="sm" variant="ghost" className="h-6 px-2 text-xs">
                        เลือก
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── MODAL: VENDOR SEARCH (BIKVM1) ────────────────────────────────────────── */}
      <Dialog open={isVendorModalOpen} onOpenChange={setIsVendorModalOpen}>
        <DialogContent className="max-w-xl bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Search className="h-4 w-4 text-amber-600" />
              ค้นหารหัสผู้จำหน่าย / ผู้ให้บริการ (Vendor Lookup — BIKVM1)
            </DialogTitle>
          </DialogHeader>
          <div className="py-2 space-y-3">
            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <Input
                value={vendorSearchQuery}
                onChange={(e) => setVendorSearchQuery(e.target.value)}
                placeholder="พิมพ์รหัสหรือชื่อผู้จำหน่าย..."
                className="pl-8 h-8 text-xs font-mono"
              />
            </div>
            <div className="max-h-72 overflow-y-auto border rounded-md">
              <Table className="text-xs">
                <TableHeader className="bg-slate-100">
                  <TableRow>
                    <TableHead className="w-24 font-mono">รหัส</TableHead>
                    <TableHead>ชื่อผู้จำหน่าย</TableHead>
                    <TableHead className="w-16 text-center">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingVendors ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-6 text-slate-500">
                        กำลังค้นหา...
                      </TableCell>
                    </TableRow>
                  ) : vendorSearchResults.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-6 text-slate-500">
                        ไม่พบข้อมูลผู้จำหน่าย
                      </TableCell>
                    </TableRow>
                  ) : (
                    vendorSearchResults.map((v) => (
                      <TableRow
                        key={v.code}
                        className="cursor-pointer hover:bg-slate-50"
                        onClick={() => {
                          setVendorCode(v.code)
                          setVendorName(v.name)
                          setIsVendorModalOpen(false)
                        }}
                      >
                        <TableCell className="font-mono font-bold text-amber-700">{v.code}</TableCell>
                        <TableCell>{v.name}</TableCell>
                        <TableCell className="text-center">
                          <Button size="sm" variant="ghost" className="h-6 px-2 text-xs">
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
