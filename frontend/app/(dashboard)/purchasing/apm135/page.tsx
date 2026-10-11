"use client"

import React, { useState, useEffect, useMemo } from "react"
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
  Trash2,
  FileSpreadsheet,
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

interface CarOrderItem {
  po_no: number
  seq_no: number
  po_date: number
  po_date_formatted: string
  company_code: string
  branch_code: string
  dept_code: string
  vendor_code: string
  vendor_name: string
  model_code: string
  model_name: string
  color_code: string
  chassis_no: string
  engine_no: string
  order_qty: number
  balance_qty: number
  unit_cost: number
  total_amount: number
  warehouse_code: string
  is_received: boolean
  receipt_no: number
  receipt_date?: number
  receipt_date_formatted?: string
  delivery_no?: string
}

interface LookupOption {
  code: string
  name: string
  [key: string]: any
}

type WizardStep = "SCRN00" | "SCRN01" | "SCRN02" | "SFL03" | "SCRN03"

export default function APM135Page() {
  const router = useRouter()

  // ── Mode: "WIZARD" (AS/400 Guided Workflow) vs "ARCHIVE" (Car Orders List) ──
  const [activeTab, setActiveTab] = useState<"WIZARD" | "ARCHIVE">("WIZARD")
  const [currentStep, setCurrentStep] = useState<WizardStep>("SCRN00")

  // ── Organization Lookups ──
  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
    { code: "88", name: "บ.อีซูซุอันดามันเซลส์ จก." },
  ])
  const [branches, setBranches] = useState<LookupOption[]>([
    { code: "00", name: "สำนักงานใหญ่" },
    { code: "01", name: "สาขา 1 (เมืองระยอง)" },
    { code: "02", name: "สาขา 2 (บ้านฉาง)" },
  ])
  const [departments, setDepartments] = useState<LookupOption[]>([
    { code: "11", name: "แผนกรถยนต์ใหม่ (GDI)" },
    { code: "01", name: "แผนกจัดซื้อ / คลังพัสดุ" },
    { code: "10", name: "แผนกขายรถยนต์" },
    { code: "19", name: "แผนกบริการและอะไหล่" },
  ])

  // ── STEP 1: SCRN00 (Period G/L & Car Option) ──
  const [period, setPeriod] = useState<string>("09/26") // MM/YY
  const dcode = "611"
  const accfa = "Y" // Always Y for Car

  // ── STEP 2: SCRN01 (Company, Branch, Dept) ──
  const [companyCode, setCompanyCode] = useState<string>("99")
  const [branchCode, setBranchCode] = useState<string>("00")
  const [deptCode, setDeptCode] = useState<string>("11")

  // ── STEP 3: SCRN02 (Vendor & R.V. Date) ──
  const [vendorCode, setVendorCode] = useState<string>("")
  const [vendorName, setVendorName] = useState<string>("")
  const [receiptDate, setReceiptDate] = useState<string>("22/09/26") // DD/MM/YY

  // ── STEP 4: SFL03 (Subfile: Select Car Items) ──
  const [subfileCars, setSubfileCars] = useState<CarOrderItem[]>([])
  const [loadingSubfile, setLoadingSubfile] = useState<boolean>(false)
  const [selectedCar, setSelectedCar] = useState<CarOrderItem | null>(null)

  // ── STEP 5: SCRN03 (Final Review & Confirm Issue R.V. into GD1) ──
  const [deliveryNoteNo, setDeliveryNoteNo] = useState<string>("")
  const [deliveryDate, setDeliveryDate] = useState<string>("22/09/26")
  const [targetWarehouse, setTargetWarehouse] = useState<string>("GD1")
  const [notes, setNotes] = useState<string>("")
  const [submitting, setSubmitting] = useState<boolean>(false)
  const [savedReceiptNo, setSavedReceiptNo] = useState<number | null>(null)

  // ── ARCHIVE TAB (All Car Orders List) ──
  const [cars, setCars] = useState<CarOrderItem[]>([])
  const [loadingCars, setLoadingCars] = useState<boolean>(false)
  const [archiveSearch, setArchiveSearch] = useState<string>("")
  const [archiveStatus, setArchiveStatus] = useState<string>("ALL") // ALL, PENDING, RECEIVED
  const [archiveVendor, setArchiveVendor] = useState<string>("ALL")
  const [archiveWarehouse, setArchiveWarehouse] = useState<string>("ALL")
  const [archiveDateFrom, setArchiveDateFrom] = useState<string>("")
  const [archiveDateTo, setArchiveDateTo] = useState<string>("")
  const [archivePage, setArchivePage] = useState<number>(1)
  const archivePageSize = 10
  const [archiveSelectedCar, setArchiveSelectedCar] = useState<CarOrderItem | null>(null)

  // ── MODALS (F-Keys / Lookups) ──
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false)
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState<boolean>(false)
  const [isBranchModalOpen, setIsBranchModalOpen] = useState<boolean>(false)
  const [isDeptModalOpen, setIsDeptModalOpen] = useState<boolean>(false)

  // Vendor Lookup Modal
  const [isVendorModalOpen, setIsVendorModalOpen] = useState<boolean>(false)
  const [vendorSearch, setVendorSearch] = useState<string>("")
  const [vendorList, setVendorList] = useState<LookupOption[]>([])
  const [loadingVendors, setLoadingVendors] = useState<boolean>(false)

  // ── Initial Lookups Load ──
  useEffect(() => {
    async function loadLookups() {
      try {
        const res = await fetch(`${API_BASE}/api/purchasing/apm110/lookups`)
        if (res.ok) {
          const data = await res.json()
          if (data.companies?.length) setCompanies(data.companies)
          if (data.branches?.length) setBranches(data.branches)
          if (data.departments?.length) setDepartments(data.departments)
        }
      } catch (err) {
        console.error("Failed to load lookups", err)
      }
    }
    loadLookups()
  }, [])

  // ── Auto-fill Vendor Name on Blur ──
  const handleVendorCodeBlur = async () => {
    const clean = vendorCode.trim()
    if (!clean) {
      setVendorName("")
      return
    }
    try {
      const res = await fetch(
        `${API_BASE}/api/purchasing/apm110/vendor-info?vendor_code=${encodeURIComponent(
          clean
        )}&company_code=${companyCode}&dept_code=${deptCode}`
      )
      if (res.ok) {
        const data = await res.json()
        setVendorName(data.vendor_name || "")
      } else {
        const sRes = await fetch(
          `${API_BASE}/api/purchasing/apm110/vendors?search=${encodeURIComponent(clean)}&limit=1`
        )
        if (sRes.ok) {
          const sData = await sRes.json()
          if (sData.items?.length > 0) {
            setVendorName(sData.items[0].name)
          }
        }
      }
    } catch (err) {
      console.error(err)
    }
  }

  // ── Search Vendors Modal ──
  const openVendorModal = async () => {
    setIsVendorModalOpen(true)
    setLoadingVendors(true)
    try {
      const res = await fetch(
        `${API_BASE}/api/purchasing/apm110/vendors?search=${encodeURIComponent(vendorSearch)}&limit=50`
      )
      if (res.ok) {
        const data = await res.json()
        setVendorList(data.items || [])
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoadingVendors(false)
    }
  }

  const handleSearchVendors = async () => {
    setLoadingVendors(true)
    try {
      const res = await fetch(
        `${API_BASE}/api/purchasing/apm110/vendors?search=${encodeURIComponent(vendorSearch)}&limit=50`
      )
      if (res.ok) {
        const data = await res.json()
        setVendorList(data.items || [])
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoadingVendors(false)
    }
  }

  // ── Fetch Subfile Car Orders (SFL03) ──
  const fetchSubfileCars = async () => {
    setLoadingSubfile(true)
    try {
      const q = new URLSearchParams()
      q.append("company_code", companyCode)
      q.append("branch_code", branchCode)
      if (vendorCode.trim()) q.append("vendor_code", vendorCode.trim())
      q.append("receipt_status", "PENDING") // Show cars waiting to be received
      q.append("limit", "100")

      const res = await fetch(`${API_BASE}/api/purchasing/apm135/car-orders?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        const items = data.items || []
        setSubfileCars(items)
        if (items.length > 0 && !selectedCar) {
          setSelectedCar(items[0])
        }
      }
    } catch (err) {
      console.error("Failed to load subfile cars", err)
    } finally {
      setLoadingSubfile(false)
    }
  }

  // ── Fetch Archive Cars List ──
  const fetchArchiveCars = async () => {
    setLoadingCars(true)
    try {
      const q = new URLSearchParams()
      if (archiveWarehouse !== "ALL") q.append("warehouse", archiveWarehouse)
      if (archiveStatus !== "ALL") q.append("receipt_status", archiveStatus)
      if (archiveVendor !== "ALL") q.append("vendor_code", archiveVendor)
      if (archiveDateFrom) q.append("date_from", archiveDateFrom)
      if (archiveDateTo) q.append("date_to", archiveDateTo)
      if (archiveSearch) q.append("search", archiveSearch)
      q.append("limit", "200")

      const res = await fetch(`${API_BASE}/api/purchasing/apm135/car-orders?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        const items = data.items || []
        setCars(items)
        if (items.length > 0 && !archiveSelectedCar) {
          setArchiveSelectedCar(items[0])
        }
      }
    } catch (err) {
      console.error("Failed to load archive cars", err)
    } finally {
      setLoadingCars(false)
    }
  }

  // ── Submit Car Receipt to GD1 (SCRN03) ──
  const handleSaveReceiveCar = async () => {
    if (!selectedCar) {
      alert("กรุณาเลือกรายการรถยนต์จากใบสั่งซื้อก่อนทำการบันทึก")
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        po_no: selectedCar.po_no,
        seq_no: selectedCar.seq_no,
        receipt_date: receiptDate,
        delivery_no: deliveryNoteNo.trim(),
        delivery_date: deliveryDate,
        warehouse_code: targetWarehouse,
        department_code: deptCode,
        notes: notes.trim(),
      }

      const res = await fetch(`${API_BASE}/api/purchasing/apm135/receive-car`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (res.ok) {
        const data = await res.json()
        const rvNo = data.receipt_no || 10001
        setSavedReceiptNo(rvNo)
        // Refresh archive list
        fetchArchiveCars()
      } else {
        const err = await res.json()
        alert(`เกิดข้อผิดพลาดในการบันทึก: ${err.detail || "ไม่สามารถบันทึกได้"}`)
      }
    } catch (err) {
      console.error(err)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSubmitting(false)
    }
  }

  // ── Step Navigation Handlers ──
  const handleNextStep = () => {
    if (currentStep === "SCRN00") {
      if (!period.trim()) {
        alert("กรุณาระบุงวดบัญชี G/L (MM/YY)")
        return
      }
      setCurrentStep("SCRN01")
    } else if (currentStep === "SCRN01") {
      if (!companyCode || !branchCode) {
        alert("กรุณาระบุรหัสบริษัทและสาขา")
        return
      }
      setCurrentStep("SCRN02")
    } else if (currentStep === "SCRN02") {
      if (!vendorCode.trim()) {
        alert("กรุณาระบุรหัสผู้จำหน่าย/เจ้าหนี้")
        return
      }
      if (!receiptDate.trim()) {
        alert("กรุณาระบุวันที่ตรวจรับของ")
        return
      }
      fetchSubfileCars()
      setCurrentStep("SFL03")
    } else if (currentStep === "SFL03") {
      if (!selectedCar) {
        alert("กรุณาเลือกรายการรถยนต์จากใบสั่งซื้อ")
        return
      }
      setCurrentStep("SCRN03")
    }
  }

  const handleBackStep = () => {
    if (currentStep === "SCRN03") setCurrentStep("SFL03")
    else if (currentStep === "SFL03") setCurrentStep("SCRN02")
    else if (currentStep === "SCRN02") setCurrentStep("SCRN01")
    else if (currentStep === "SCRN01") setCurrentStep("SCRN00")
    else if (currentStep === "SCRN00") setActiveTab("ARCHIVE")
  }

  const resetWizard = () => {
    setCurrentStep("SCRN00")
    setVendorCode("")
    setVendorName("")
    setSelectedCar(null)
    setDeliveryNoteNo("")
    setNotes("")
    setSavedReceiptNo(null)
  }

  // ── Keyboard Shortcuts (AS/400 Function Keys) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (activeTab === "WIZARD" && currentStep !== "SCRN00") {
          setCurrentStep("SCRN00")
        } else {
          router.push("/purchasing")
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        handleBackStep()
      } else if (e.key === "F1") {
        e.preventDefault()
        if (activeTab === "ARCHIVE") {
          setActiveTab("WIZARD")
          resetWizard()
        }
      } else if (e.key === "F2") {
        e.preventDefault()
        if (currentStep === "SCRN01") {
          setIsCompanyModalOpen(true)
        } else if (currentStep === "SCRN02") {
          openVendorModal()
        } else if (savedReceiptNo || archiveSelectedCar) {
          setIsPrintModalOpen(true)
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (activeTab === "ARCHIVE") fetchArchiveCars()
        else if (currentStep === "SFL03") fetchSubfileCars()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [activeTab, currentStep, savedReceiptNo, archiveSelectedCar])

  // Lookup names resolvers
  const companyObj = companies.find((c) => c.code === companyCode)
  const branchObj = branches.find((b) => b.code === branchCode)
  const deptObj = departments.find((d) => d.code === deptCode)

  const companyDisplay = companyObj ? `${companyObj.code} — ${companyObj.name}` : companyCode
  const branchDisplay = branchObj ? `${branchObj.code} — ${branchObj.name}` : branchCode
  const deptDisplay = deptObj ? `${deptObj.code} — ${deptObj.name}` : deptCode

  // Pagination for Archive Tab
  const paginatedArchiveCars = useMemo(() => {
    const start = (archivePage - 1) * archivePageSize
    return cars.slice(start, start + archivePageSize)
  }, [cars, archivePage])
  const totalArchivePages = Math.ceil(cars.length / archivePageSize) || 1

  const activeCarToPrint = selectedCar || archiveSelectedCar

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      
      {/* ── TOP HEADER / BREADCRUMB BANNER ─────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-3 shrink-0 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.push("/purchasing")}
              className="h-8 w-8 p-0 text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 px-2 py-0.5 rounded border border-purple-200 dark:border-purple-900">
                APM135
              </span>
              <div>
                <h1 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Car className="h-4 w-4 text-purple-600" />
                  เลือกใบสั่งซื้อรถยนต์ (Online Select P/O - Issue R.V. Car into Warehouse GD1)
                </h1>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  AS/400 PURSRC: APM135S / Database: iszdta.BIKOT3 & BIKOM4
                </p>
              </div>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => {
                setActiveTab("WIZARD")
                if (savedReceiptNo) resetWizard()
              }}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
                activeTab === "WIZARD"
                  ? "bg-white dark:bg-slate-900 text-purple-600 dark:text-purple-400 shadow-xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              บันทึกตรวจรับรถยนต์ (Step Wizard)
            </button>
            <button
              onClick={() => {
                setActiveTab("ARCHIVE")
                fetchArchiveCars()
              }}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
                activeTab === "ARCHIVE"
                  ? "bg-white dark:bg-slate-900 text-purple-600 dark:text-purple-400 shadow-xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              รายการรถยนต์ทั้งหมด ({cars.length})
            </button>
          </div>
        </div>

        {/* Guided Step Navigator Bar (when in WIZARD mode) */}
        {activeTab === "WIZARD" && (
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                Screen Flow:
              </span>

              {/* Step 1: SCRN00 */}
              <button
                onClick={() => setCurrentStep("SCRN00")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-mono text-[11px] transition-colors ${
                  currentStep === "SCRN00"
                    ? "bg-purple-600 text-white font-bold shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                }`}
              >
                <span>1. SCRN00</span>
                <span className="hidden sm:inline font-sans text-[10px]">งวดบัญชี G/L</span>
              </button>
              <span className="text-slate-300 dark:text-slate-700">›</span>

              {/* Step 2: SCRN01 */}
              <button
                onClick={() => setCurrentStep("SCRN01")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-mono text-[11px] transition-colors ${
                  currentStep === "SCRN01"
                    ? "bg-purple-600 text-white font-bold shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                }`}
              >
                <span>2. SCRN01</span>
                <span className="hidden sm:inline font-sans text-[10px]">บริษัท / สาขา / แผนก</span>
              </button>
              <span className="text-slate-300 dark:text-slate-700">›</span>

              {/* Step 3: SCRN02 */}
              <button
                onClick={() => setCurrentStep("SCRN02")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-mono text-[11px] transition-colors ${
                  currentStep === "SCRN02"
                    ? "bg-purple-600 text-white font-bold shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                }`}
              >
                <span>3. SCRN02</span>
                <span className="hidden sm:inline font-sans text-[10px]">เจ้าหนี้ & วันที่รับ</span>
              </button>
              <span className="text-slate-300 dark:text-slate-700">›</span>

              {/* Step 4: SFL03 */}
              <button
                onClick={() => {
                  fetchSubfileCars()
                  setCurrentStep("SFL03")
                }}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-mono text-[11px] transition-colors ${
                  currentStep === "SFL03"
                    ? "bg-purple-600 text-white font-bold shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                }`}
              >
                <span>4. SFL03</span>
                <span className="hidden sm:inline font-sans text-[10px]">
                  เลือกคันรถ ({selectedCar ? `#${selectedCar.po_no}` : "ยังไม่เลือก"})
                </span>
              </button>
              <span className="text-slate-300 dark:text-slate-700">›</span>

              {/* Step 5: SCRN03 */}
              <button
                onClick={() => setCurrentStep("SCRN03")}
                disabled={!selectedCar}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-mono text-[11px] transition-colors disabled:opacity-50 ${
                  currentStep === "SCRN03"
                    ? "bg-purple-600 text-white font-bold shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                }`}
              >
                <span>5. SCRN03</span>
                <span className="hidden sm:inline font-sans text-[10px]">ออกใบรับ R.V. เข้า GD1</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
              <span>รหัสเอกสาร: <strong>{dcode}</strong></span>
              <span>•</span>
              <span>งวด: <strong>{period}</strong></span>
            </div>
          </div>
        )}
      </div>

      {/* ── MAIN CONTENT AREA ──────────────────────────────────────────────────────── */}
      <div className="flex-1 p-6 max-w-7xl w-full mx-auto pb-24">

        {/* ══════════════════════════════════════════════════════════════════════════════
            MODE A: AS/400 GUIDED MULTI-SCREEN WIZARD (APM135 ENTRY FLOW)
        ══════════════════════════════════════════════════════════════════════════════ */}
        {activeTab === "WIZARD" && (
          <div className="space-y-6">

            {/* Success Banner */}
            {savedReceiptNo && (
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-lg flex items-center justify-between gap-4 shadow-sm animate-in fade-in duration-300">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-900 flex items-center justify-center text-emerald-600">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-emerald-900 dark:text-emerald-100">
                      บันทึกรับรถยนต์เข้าคลัง GD1 สำเร็จเรียบร้อยแล้ว
                    </h3>
                    <p className="text-xs text-emerald-700 dark:text-emerald-300 font-mono">
                      เลขที่เอกสารรับ (R.V. No.): <strong>#{savedReceiptNo}</strong> — เลขตัวถัง: {selectedCar?.chassis_no}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => setIsPrintModalOpen(true)}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs gap-1.5 shadow-sm"
                  >
                    <Printer className="h-4 w-4" />
                    พิมพ์เอกสาร R.V. (F2)
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={resetWizard}
                    className="text-xs gap-1.5"
                  >
                    <RotateCcw className="h-4 w-4" />
                    ตรวจรับรถยนต์คันใหม่
                  </Button>
                </div>
              </div>
            )}

            {/* ─── SCREEN 1: SCRN00 (Period For G/L) ─────────────────────────────── */}
            {currentStep === "SCRN00" && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 shadow-xs max-w-2xl mx-auto space-y-6">
                <div className="border-b pb-4">
                  <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400 font-mono text-xs font-bold mb-1">
                    <span>RECORD FORMAT: SCRN00</span>
                    <span>•</span>
                    <span>ONLINE SELECT P/O - ISSUE R.V. (CAR)</span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    ระบุงวดบัญชีแยกประเภททั่วไป (Period For G/L)
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    โปรแกรมจะดำเนินการสำหรับรถยนต์ (Process For Car) โดยเฉพาะ เข้าคลังสินค้า GD1
                  </p>
                </div>

                <div className="space-y-4 text-xs">
                  {/* Context Info */}
                  <div className="bg-purple-50/50 dark:bg-purple-950/20 p-4 rounded-lg border border-purple-200 dark:border-purple-900 grid grid-cols-2 gap-4">
                    <div>
                      <span className="text-slate-400 block text-[10px]">รหัสเอกสาร (DCODE):</span>
                      <strong className="font-mono text-purple-700 dark:text-purple-300">
                        611 — ใบรับรถยนต์เข้าคลัง GD1
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">ประเภทสินค้า (ACCFA):</span>
                      <strong className="font-mono text-emerald-600">
                        Y — รถยนต์ (Car Only)
                      </strong>
                    </div>
                  </div>

                  {/* Period Input */}
                  <div className="space-y-1.5 pt-2">
                    <label className="font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                      <span>งวดบัญชี (Period For G/L):</span>
                      <span className="text-slate-400 font-mono text-[11px]">(รูปแบบ MM/YY เช่น 09/26, 10/26)</span>
                    </label>
                    <Input
                      maxLength={5}
                      value={period}
                      onChange={(e) => setPeriod(e.target.value)}
                      onFocus={(e) => e.target.select()}
                      className="font-mono font-bold text-sm h-10 max-w-xs text-purple-700 dark:text-purple-400"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t flex items-center justify-between">
                  <span className="text-slate-400 font-mono text-xs">
                    กด Enter หรือคลิกปุ่มเพื่อดำเนินการต่อ
                  </span>
                  <Button
                    onClick={handleNextStep}
                    className="bg-purple-600 hover:bg-purple-700 text-white px-5 gap-1.5 text-xs font-semibold shadow-sm"
                  >
                    ยอมรับและดำเนินการต่อ (Enter)
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* ─── SCREEN 2: SCRN01 (Company, Branch & Department) ───────────────── */}
            {currentStep === "SCRN01" && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 shadow-xs max-w-2xl mx-auto space-y-6">
                <div className="border-b pb-4">
                  <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400 font-mono text-xs font-bold mb-1">
                    <span>RECORD FORMAT: SCRN01</span>
                    <span>•</span>
                    <span>ORGANIZATION CONTEXT</span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    ระบุรหัสบริษัท สาขา และแผนก (Company, Branch & Dept)
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    เลือกรหัสองค์กรที่จะตรวจรับรถยนต์ใหม่เข้าคลังสินค้า
                  </p>
                </div>

                <div className="space-y-4 text-xs">
                  {/* Company */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                      <span>รหัสบริษัท (Company Code):</span>
                      <button
                        type="button"
                        onClick={() => setIsCompanyModalOpen(true)}
                        className="text-purple-600 hover:underline flex items-center gap-1 text-[11px]"
                      >
                        <Search className="h-3 w-3" /> ค้นหาบริษัท (F2)
                      </button>
                    </label>
                    <select
                      value={companyCode}
                      onChange={(e) => setCompanyCode(e.target.value)}
                      className="w-full h-9 px-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                    >
                      {companies.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} — {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Branch */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                      <span>รหัสสาขา (Branch Code):</span>
                      <button
                        type="button"
                        onClick={() => setIsBranchModalOpen(true)}
                        className="text-purple-600 hover:underline flex items-center gap-1 text-[11px]"
                      >
                        <Search className="h-3 w-3" /> ค้นหาสาขา (F2)
                      </button>
                    </label>
                    <select
                      value={branchCode}
                      onChange={(e) => setBranchCode(e.target.value)}
                      className="w-full h-9 px-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                    >
                      {branches.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.code} — {b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Department */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                      <span>รหัสแผนก (Department Code):</span>
                      <button
                        type="button"
                        onClick={() => setIsDeptModalOpen(true)}
                        className="text-purple-600 hover:underline flex items-center gap-1 text-[11px]"
                      >
                        <Search className="h-3 w-3" /> ค้นหาแผนก (F2)
                      </button>
                    </label>
                    <select
                      value={deptCode}
                      onChange={(e) => setDeptCode(e.target.value)}
                      className="w-full h-9 px-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                    >
                      {departments.map((d) => (
                        <option key={d.code} value={d.code}>
                          {d.code} — {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="pt-4 border-t flex items-center justify-between">
                  <Button
                    variant="outline"
                    onClick={handleBackStep}
                    className="text-xs gap-1.5"
                  >
                    <ArrowLeft className="h-4 w-4" /> ย้อนกลับ (F12)
                  </Button>
                  <Button
                    onClick={handleNextStep}
                    className="bg-purple-600 hover:bg-purple-700 text-white px-5 gap-1.5 text-xs font-semibold shadow-sm"
                  >
                    ยอมรับและดำเนินการต่อ (Enter)
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* ─── SCREEN 3: SCRN02 (Vendor No. & R.V. Date) ─────────────────────── */}
            {currentStep === "SCRN02" && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 shadow-xs max-w-2xl mx-auto space-y-6">
                <div className="border-b pb-4">
                  <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400 font-mono text-xs font-bold mb-1">
                    <span>RECORD FORMAT: SCRN02</span>
                    <span>•</span>
                    <span>VENDOR SELECTION & RECEIPT DATE</span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    ระบุรหัสผู้จำหน่าย/เจ้าหนี้ และวันที่ตรวจรับรถยนต์
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    โปรแกรมจะค้นหาใบสั่งซื้อรถยนต์ (BIKOT3) ที่ค้างรับจากผู้จำหน่ายนี้
                  </p>
                </div>

                {/* Organization summary */}
                <div className="bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg border border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-400 block text-[10px]">บริษัท:</span>
                    <strong className="text-slate-800 dark:text-slate-200">{companyDisplay}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">สาขา / แผนก:</span>
                    <strong className="text-slate-800 dark:text-slate-200">{branchDisplay} | {deptDisplay}</strong>
                  </div>
                </div>

                <div className="space-y-4 text-xs">
                  {/* Vendor Code with 2-way lookup */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                      <span>รหัสผู้จำหน่าย / เจ้าหนี้ (Vendor No.):</span>
                      <button
                        type="button"
                        onClick={openVendorModal}
                        className="text-purple-600 hover:underline flex items-center gap-1 text-[11px]"
                      >
                        <Search className="h-3 w-3" /> ค้นหาผู้จำหน่าย (F2)
                      </button>
                    </label>
                    <div className="flex gap-2">
                      <Input
                        maxLength={5}
                        value={vendorCode}
                        onChange={(e) => setVendorCode(e.target.value)}
                        onBlur={handleVendorCodeBlur}
                        onFocus={(e) => e.target.select()}
                        className="font-mono font-bold text-sm w-36 h-9"
                      />
                      <Input
                        disabled
                        value={vendorName}
                        className="flex-1 h-9 font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      />
                    </div>
                  </div>

                  {/* R.V. Date */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200">
                      วันที่ตรวจรับของ (R.V. Date DD/MM/YY):
                    </label>
                    <AS400DatePicker
                      value={receiptDate}
                      onChange={setReceiptDate}
                      className="w-full"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t flex items-center justify-between">
                  <Button
                    variant="outline"
                    onClick={handleBackStep}
                    className="text-xs gap-1.5"
                  >
                    <ArrowLeft className="h-4 w-4" /> ย้อนกลับ (F12)
                  </Button>
                  <Button
                    onClick={handleNextStep}
                    className="bg-purple-600 hover:bg-purple-700 text-white px-5 gap-1.5 text-xs font-semibold shadow-sm"
                  >
                    ค้นหาใบสั่งซื้อรถยนต์ (Enter)
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* ─── SCREEN 4: SFL03 / CTL03 (Select Car Items Subfile) ────────────── */}
            {currentStep === "SFL03" && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xs space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
                  <div>
                    <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400 font-mono text-xs font-bold mb-1">
                      <span>RECORD FORMAT: CTL03 / SFL03</span>
                      <span>•</span>
                      <span>SELECT P/O CAR ITEMS SUBFILE</span>
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Car className="h-5 w-5 text-purple-600" />
                      เลือกรายการรถยนต์ตามใบสั่งซื้อที่จะรับเข้าคลัง GD1
                    </h2>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={fetchSubfileCars}
                    disabled={loadingSubfile}
                    className="h-8 text-xs gap-1.5"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingSubfile ? "animate-spin" : ""}`} />
                    รีเฟรช (F5)
                  </Button>
                </div>

                {/* Subfile Table */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      รายการรถยนต์ที่สั่งซื้อค้างรับ (BIKOT3):
                    </span>
                    <span className="font-mono text-slate-500">
                      พบ {subfileCars.length} คัน | เลือกแล้ว:{" "}
                      <strong className="text-purple-600 font-bold">
                        {selectedCar ? `PO #${selectedCar.po_no} (${selectedCar.chassis_no})` : "ยังไม่เลือก"}
                      </strong>
                    </span>
                  </div>

                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                    <Table className="text-xs">
                      <TableHeader className="bg-slate-100 dark:bg-slate-800/60 font-semibold">
                        <TableRow>
                          <TableHead className="w-12 text-center">เลือก</TableHead>
                          <TableHead className="w-20 font-mono">เลขที่ P/O</TableHead>
                          <TableHead className="w-16 font-mono text-center">ลำดับ</TableHead>
                          <TableHead className="w-24">วันที่สั่ง</TableHead>
                          <TableHead className="w-28 font-mono">รหัสรุ่น</TableHead>
                          <TableHead>ชื่อรุ่นรถยนต์</TableHead>
                          <TableHead className="w-36 font-mono">เลขตัวถัง (Chassis)</TableHead>
                          <TableHead className="w-24 font-mono">เลขเครื่อง</TableHead>
                          <TableHead className="w-20 font-mono">สี</TableHead>
                          <TableHead className="w-28 text-right">ราคาทุน</TableHead>
                          <TableHead className="w-16 text-center">คลัง</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {loadingSubfile ? (
                          <TableRow>
                            <TableCell colSpan={11} className="py-12 text-center text-slate-400">
                              <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-purple-500" />
                              กำลังโหลดรายการรถยนต์จาก AS/400 (BIKOT3)...
                            </TableCell>
                          </TableRow>
                        ) : subfileCars.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={11} className="py-12 text-center text-slate-400">
                              ไม่พบรายการรถยนต์ที่ค้างรับสำหรับผู้จำหน่าย {vendorCode}
                            </TableCell>
                          </TableRow>
                        ) : (
                          subfileCars.map((car) => {
                            const isSelected =
                              selectedCar?.po_no === car.po_no &&
                              selectedCar?.seq_no === car.seq_no
                            return (
                              <TableRow
                                key={`car-${car.po_no}-${car.seq_no}`}
                                onClick={() => setSelectedCar(car)}
                                className={`cursor-pointer transition-colors ${
                                  isSelected
                                    ? "bg-purple-50/80 dark:bg-purple-950/40 font-medium"
                                    : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                                }`}
                              >
                                <TableCell className="text-center">
                                  <div
                                    className={`w-4 h-4 rounded-full border mx-auto flex items-center justify-center ${
                                      isSelected
                                        ? "border-purple-600 bg-purple-600 text-white"
                                        : "border-slate-300"
                                    }`}
                                  >
                                    {isSelected && (
                                      <div className="w-1.5 h-1.5 rounded-full bg-white" />
                                    )}
                                  </div>
                                </TableCell>
                                <TableCell className="font-mono font-bold text-slate-900 dark:text-white">
                                  #{car.po_no}
                                </TableCell>
                                <TableCell className="font-mono text-center">{car.seq_no}</TableCell>
                                <TableCell className="font-mono text-slate-600 dark:text-slate-400">
                                  {car.po_date_formatted}
                                </TableCell>
                                <TableCell className="font-mono font-bold text-purple-700 dark:text-purple-400">
                                  {car.model_code}
                                </TableCell>
                                <TableCell className="truncate max-w-[200px]">
                                  {car.model_name}
                                </TableCell>
                                <TableCell className="font-mono text-[11px] font-bold text-slate-900 dark:text-white">
                                  {car.chassis_no || "-"}
                                </TableCell>
                                <TableCell className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                                  {car.engine_no || "-"}
                                </TableCell>
                                <TableCell className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                                  {car.color_code || "-"}
                                </TableCell>
                                <TableCell className="text-right font-mono font-bold text-purple-600">
                                  {formatCurrency(car.unit_cost)}
                                </TableCell>
                                <TableCell className="text-center font-mono font-bold text-emerald-600">
                                  {car.warehouse_code || "GD1"}
                                </TableCell>
                              </TableRow>
                            )
                          })
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                <div className="pt-4 border-t flex items-center justify-between">
                  <Button
                    variant="outline"
                    onClick={handleBackStep}
                    className="text-xs gap-1.5"
                  >
                    <ArrowLeft className="h-4 w-4" /> ย้อนกลับ (F12)
                  </Button>
                  <Button
                    onClick={handleNextStep}
                    disabled={!selectedCar}
                    className="bg-purple-600 hover:bg-purple-700 text-white px-5 gap-1.5 text-xs font-semibold shadow-sm disabled:opacity-50"
                  >
                    ไปยังหน้าออกใบรับของ R.V. (Enter)
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* ─── SCREEN 5: SCRN03 (Final Review & Issue R.V. into GD1) ─────────── */}
            {currentStep === "SCRN03" && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 shadow-xs max-w-3xl mx-auto space-y-6">
                <div className="border-b pb-4">
                  <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400 font-mono text-xs font-bold mb-1">
                    <span>RECORD FORMAT: SCRN03</span>
                    <span>•</span>
                    <span>CONFIRM & ISSUE RECEIPT VOUCHER (CAR)</span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    ยืนยันการออกใบรับของ (Issue R.V.) นำรถยนต์เข้าคลัง GD1
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    ระบบจะบันทึกข้อมูลเข้าสู่ตาราง BIKOM4 และปรับยอดค้างรับใน BIKOT3
                  </p>
                </div>

                {/* Car Details Summary Card */}
                {selectedCar && (
                  <div className="bg-purple-50/50 dark:bg-purple-950/20 p-5 rounded-lg border border-purple-200 dark:border-purple-900 space-y-4 text-xs">
                    <div className="flex justify-between items-center border-b border-purple-200 dark:border-purple-800 pb-2">
                      <div className="font-bold text-purple-900 dark:text-purple-200 flex items-center gap-2">
                        <Tag className="h-4 w-4 text-purple-600" />
                        ข้อมูลรถยนต์คันที่เลือกตรวจรับ
                      </div>
                      <Badge className="bg-purple-600 text-white font-mono text-[10px]">
                        PO #{selectedCar.po_no} (ลำดับ {selectedCar.seq_no})
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div>
                        <span className="text-slate-400 block text-[10px]">รหัสรุ่นรถ:</span>
                        <strong className="font-mono text-purple-700 dark:text-purple-300">
                          {selectedCar.model_code}
                        </strong>
                      </div>
                      <div className="md:col-span-3">
                        <span className="text-slate-400 block text-[10px]">ชื่อรุ่นรถ:</span>
                        <strong className="text-slate-900 dark:text-white">
                          {selectedCar.model_name}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">เลขตัวถัง (Chassis No.):</span>
                        <strong className="font-mono text-sm text-slate-900 dark:text-white">
                          {selectedCar.chassis_no || "-"}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">เลขเครื่องยนต์:</span>
                        <strong className="font-mono text-sm text-slate-900 dark:text-white">
                          {selectedCar.engine_no || "-"}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">สีรถ:</span>
                        <strong className="font-mono text-slate-800 dark:text-slate-200">
                          {selectedCar.color_code || "-"}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">ราคาทุนรถยนต์:</span>
                        <strong className="font-mono text-sm text-purple-700 dark:text-purple-400">
                          {formatCurrency(selectedCar.unit_cost)} บาท
                        </strong>
                      </div>
                    </div>
                  </div>
                )}

                {/* Voucher Inputs */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* Delivery Note No */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200">
                      เลขที่ใบส่งของ / เอกสารส่งมอบ:
                    </label>
                    <Input
                      maxLength={15}
                      value={deliveryNoteNo}
                      onChange={(e) => setDeliveryNoteNo(e.target.value)}
                      onFocus={(e) => e.target.select()}
                      className="font-mono font-bold text-sm h-9"
                    />
                  </div>

                  {/* Delivery Date */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200">
                      วันที่ตามเอกสารส่งมอบ (DD/MM/YY):
                    </label>
                    <AS400DatePicker
                      value={deliveryDate}
                      onChange={setDeliveryDate}
                      className="w-full"
                    />
                  </div>

                  {/* Target Warehouse (Locked GD1) */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200">
                      คลังสินค้าที่รับเข้า (Warehouse):
                    </label>
                    <Input
                      disabled
                      value="GD1 — โกดังรับรถยนต์ใหม่ (GDI Warehouse)"
                      className="h-9 font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>

                  {/* Receipt Voucher Date */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200">
                      วันที่ออกใบรับสินค้า (R.V. Date):
                    </label>
                    <Input
                      disabled
                      value={receiptDate}
                      className="h-9 font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>

                  {/* Notes */}
                  <div className="space-y-1.5 md:col-span-2">
                    <label className="font-semibold text-slate-700 dark:text-slate-200">
                      บันทึกเพิ่มเติม / หมายเหตุ:
                    </label>
                    <Input
                      maxLength={50}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t flex items-center justify-between">
                  <Button
                    variant="outline"
                    onClick={handleBackStep}
                    className="text-xs gap-1.5"
                  >
                    <ArrowLeft className="h-4 w-4" /> ย้อนกลับ (F12)
                  </Button>
                  <Button
                    onClick={handleSaveReceiveCar}
                    disabled={submitting}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 gap-2 text-xs font-bold shadow-md"
                  >
                    {submitting ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" /> กำลังบันทึกเข้า AS/400...
                      </>
                    ) : (
                      <>
                        <Check className="h-4 w-4" /> บันทึกรับรถยนต์เข้าคลัง GD1 (Enter)
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}

          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════════════
            MODE B: HISTORICAL CAR ORDERS ARCHIVE (BIKOT3 LISTING)
        ══════════════════════════════════════════════════════════════════════════════ */}
        {activeTab === "ARCHIVE" && (
          <div className="space-y-4">
            
            {/* Filter Bar */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                
                {/* Search query */}
                <div className="lg:col-span-2">
                  <label className="text-slate-500 block mb-1 font-medium">ค้นหาเลขที่ PO, แชสซี, เครื่อง, รุ่น:</label>
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                    <Input
                      value={archiveSearch}
                      onChange={(e) => setArchiveSearch(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && fetchArchiveCars()}
                      className="pl-8 h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                {/* Status filter */}
                <div>
                  <label className="text-slate-500 block mb-1 font-medium">สถานะการรับ:</label>
                  <select
                    value={archiveStatus}
                    onChange={(e) => setArchiveStatus(e.target.value)}
                    className="w-full h-8 px-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  >
                    <option value="ALL">ทั้งหมด (All Orders)</option>
                    <option value="PENDING">ค้างรับเข้า GD1</option>
                    <option value="RECEIVED">รับเข้า GD1 แล้ว</option>
                  </select>
                </div>

                {/* Warehouse filter */}
                <div>
                  <label className="text-slate-500 block mb-1 font-medium">คลังสินค้า:</label>
                  <select
                    value={archiveWarehouse}
                    onChange={(e) => setArchiveWarehouse(e.target.value)}
                    className="w-full h-8 px-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
                  >
                    <option value="ALL">ทั้งหมด (All)</option>
                    <option value="GD1">GD1 — โกดังรถใหม่</option>
                  </select>
                </div>

                {/* Refresh button */}
                <div className="lg:col-span-2 flex items-end">
                  <Button
                    onClick={fetchArchiveCars}
                    disabled={loadingCars}
                    className="w-full h-8 bg-purple-600 hover:bg-purple-700 text-white gap-1.5 text-xs shadow-xs"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingCars ? "animate-spin" : ""}`} />
                    ค้นหา (Enter)
                  </Button>
                </div>
              </div>
            </div>

            {/* Archive Table */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
              <div className="p-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-mono">
                <span className="text-slate-500">
                  พบข้อมูลรถยนต์ AS/400 (BIKOT3) ทั้งหมด {cars.length} คัน (ดับเบิลคลิกแถวเพื่อพิมพ์เอกสาร)
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  มูลค่ารวม: {formatCurrency(cars.reduce((acc, c) => acc + (c.unit_cost || 0), 0))} บาท
                </span>
              </div>

              <div className="overflow-x-auto">
                <Table className="text-xs">
                  <TableHeader className="bg-slate-100 dark:bg-slate-800/60 font-semibold">
                    <TableRow>
                      <TableHead className="w-10 text-center">#</TableHead>
                      <TableHead className="w-24 text-center">สถานะการรับ</TableHead>
                      <TableHead className="w-20 font-mono">เลขที่ PO</TableHead>
                      <TableHead className="w-20 font-mono">วันที่สั่ง</TableHead>
                      <TableHead className="w-48">ผู้จำหน่าย / เจ้าหนี้</TableHead>
                      <TableHead className="w-28 font-mono">รหัสรุ่น</TableHead>
                      <TableHead>ชื่อรุ่นรถยนต์</TableHead>
                      <TableHead className="w-36 font-mono">เลขตัวถัง (Chassis)</TableHead>
                      <TableHead className="w-24 font-mono">เลขเครื่อง</TableHead>
                      <TableHead className="w-16 text-center">คลัง</TableHead>
                      <TableHead className="w-28 text-right font-bold">ราคาทุน</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingCars ? (
                      <TableRow>
                        <TableCell colSpan={11} className="py-12 text-center text-slate-400">
                          <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-purple-500" />
                          กำลังโหลดข้อมูลรถยนต์จาก AS/400 (BIKOT3)...
                        </TableCell>
                      </TableRow>
                    ) : paginatedArchiveCars.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="py-12 text-center text-slate-400">
                          ไม่พบรายการรถยนต์ตามเงื่อนไขที่เลือก
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedArchiveCars.map((car, idx) => {
                        const isSelected = archiveSelectedCar?.chassis_no === car.chassis_no
                        return (
                          <TableRow
                            key={`arc-c-${car.po_no}-${car.seq_no}`}
                            onClick={() => setArchiveSelectedCar(car)}
                            onDoubleClick={() => {
                              setArchiveSelectedCar(car)
                              setIsPrintModalOpen(true)
                            }}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? "bg-purple-50/70 dark:bg-purple-950/40 font-medium"
                                : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                            }`}
                          >
                            <TableCell className="text-center font-mono py-2.5">
                              {(archivePage - 1) * archivePageSize + idx + 1}
                            </TableCell>
                            <TableCell className="text-center py-2.5">
                              {car.is_received ? (
                                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px]">
                                  รับเข้า #{car.receipt_no}
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 text-[10px]">
                                  ค้างรับ GD1
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="font-mono font-bold py-2.5">#{car.po_no}</TableCell>
                            <TableCell className="font-mono text-slate-600 dark:text-slate-400 py-2.5">
                              {car.po_date_formatted}
                            </TableCell>
                            <TableCell className="py-2.5 truncate max-w-[180px]">
                              {car.vendor_name}
                            </TableCell>
                            <TableCell className="font-mono font-bold text-purple-700 dark:text-purple-400 py-2.5">
                              {car.model_code}
                            </TableCell>
                            <TableCell className="py-2.5 truncate max-w-[200px]">
                              {car.model_name}
                            </TableCell>
                            <TableCell className="font-mono text-[11px] font-bold py-2.5">
                              {car.chassis_no || "-"}
                            </TableCell>
                            <TableCell className="font-mono text-[11px] text-slate-600 dark:text-slate-400 py-2.5">
                              {car.engine_no || "-"}
                            </TableCell>
                            <TableCell className="text-center font-mono font-bold text-emerald-600 py-2.5">
                              {car.warehouse_code || "GD1"}
                            </TableCell>
                            <TableCell className="text-right font-mono font-bold py-2.5 text-purple-600">
                              {formatCurrency(car.unit_cost)}
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Archive Pagination */}
              <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-500 font-mono">
                  แสดงหน้า {archivePage} จาก {totalArchivePages}
                </span>
                <div className="flex gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={archivePage <= 1}
                    onClick={() => setArchivePage((p) => Math.max(1, p - 1))}
                    className="h-7 text-xs"
                  >
                    <ChevronLeft className="h-3.5 w-3.5 mr-1" /> ก่อนหน้า
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={archivePage >= totalArchivePages}
                    onClick={() => setArchivePage((p) => Math.min(totalArchivePages, p + 1))}
                    className="h-7 text-xs"
                  >
                    ถัดไป <ChevronRight className="h-3.5 w-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── AS/400 BOTTOM FUNCTION KEY BAR ───────────────────────────────────────── */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-6 py-2.5 flex items-center justify-between shadow-lg">
        <div className="flex items-center gap-1.5 flex-wrap">
          {activeTab === "WIZARD" ? (
            <>
              {currentStep !== "SCRN00" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleBackStep}
                  className="h-8 text-xs gap-1 font-mono"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> F12 ย้อนกลับ
                </Button>
              )}
              {currentStep === "SCRN01" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsCompanyModalOpen(true)}
                  className="h-8 text-xs gap-1 font-mono text-purple-600"
                >
                  <Search className="h-3.5 w-3.5" /> F2 ค้นหาบริษัท/สาขา
                </Button>
              )}
              {currentStep === "SCRN02" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={openVendorModal}
                  className="h-8 text-xs gap-1 font-mono text-purple-600"
                >
                  <Search className="h-3.5 w-3.5" /> F2 ค้นหาผู้จำหน่าย
                </Button>
              )}
              {currentStep === "SFL03" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchSubfileCars}
                  className="h-8 text-xs gap-1 font-mono"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> F5 รีเฟรช P/O
                </Button>
              )}
              {currentStep === "SCRN03" && (
                <Button
                  size="sm"
                  onClick={handleSaveReceiveCar}
                  disabled={submitting}
                  className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5 shadow-sm"
                >
                  <Check className="h-3.5 w-3.5" /> บันทึกรับรถยนต์เข้า GD1 (Enter)
                </Button>
              )}
              {currentStep !== "SCRN03" && (
                <Button
                  size="sm"
                  onClick={handleNextStep}
                  className="h-8 bg-purple-600 hover:bg-purple-700 text-white font-medium text-xs gap-1.5 shadow-sm"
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
                className="h-8 bg-purple-600 hover:bg-purple-700 text-white font-medium text-xs gap-1.5 shadow-sm"
              >
                <Plus className="h-3.5 w-3.5" /> F1 ตรวจรับรถยนต์ใหม่เข้า GD1
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!archiveSelectedCar}
                onClick={() => setIsPrintModalOpen(true)}
                className="h-8 text-xs gap-1.5 font-mono text-indigo-600"
              >
                <Printer className="h-3.5 w-3.5" /> F2 พิมพ์ใบรับ R.V.
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchArchiveCars}
                className="h-8 text-xs gap-1.5 font-mono"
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
            className="h-8 text-xs gap-1 font-mono text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            F3 สิ้นสุดการทำงาน / ออก (Exit)
          </Button>
        </div>
      </div>

      {/* ── MODAL: PRINT CAR RECEIPT VOUCHER ───────────────────────────────────────── */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white text-slate-900">
          <DialogHeader className="p-4 border-b bg-slate-50 flex justify-between items-center">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Printer className="h-4 w-4 text-indigo-600" />
              พิมพ์เอกสารใบรับรถยนต์เข้าคลัง GD1 (Car Receipt Voucher — R.V.)
            </DialogTitle>
          </DialogHeader>

          <div className="p-6 overflow-y-auto flex-1 font-sans space-y-4 text-xs">
            <div className="border border-slate-300 p-6 rounded-md shadow-xs space-y-4 bg-white">
              {/* Header */}
              <div className="text-center border-b pb-3 space-y-1">
                <h2 className="text-base font-bold text-slate-900">{companyDisplay}</h2>
                <p className="text-slate-600 text-xs">
                  ใบรับรถยนต์เข้าคลังสินค้า GD1 (RECEIPT VOUCHER - NEW CAR GDI)
                </p>
                <div className="flex justify-between items-center text-[11px] text-slate-500 pt-2 font-mono">
                  <span>
                    เลขที่เอกสารรับ: <strong>#{activeCarToPrint?.receipt_no || savedReceiptNo || "GD1-DRAFT"}</strong>
                  </span>
                  <span>
                    วันที่ตรวจรับ: <strong>{activeCarToPrint?.receipt_date_formatted || receiptDate}</strong>
                  </span>
                </div>
              </div>

              {/* Vendor & Order Info */}
              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded border border-slate-200">
                <div>
                  <span className="text-slate-500">ผู้จำหน่าย / โรงงานประกอบ:</span>{" "}
                  <strong>{activeCarToPrint?.vendor_name || vendorName}</strong> ({activeCarToPrint?.vendor_code || vendorCode})
                </div>
                <div>
                  <span className="text-slate-500">เลขที่ใบสั่งซื้อ (P/O):</span>{" "}
                  <strong className="font-mono">#{activeCarToPrint?.po_no}</strong> (ลำดับ {activeCarToPrint?.seq_no})
                </div>
                <div>
                  <span className="text-slate-500">คลังสินค้าตรวจรับ:</span>{" "}
                  <strong className="font-mono">GD1 — คลังรถยนต์ใหม่</strong>
                </div>
                <div>
                  <span className="text-slate-500">เลขที่ใบส่งมอบ / ใบกำกับ:</span>{" "}
                  <strong className="font-mono">{deliveryNoteNo || activeCarToPrint?.delivery_no || "-"}</strong>
                </div>
              </div>

              {/* Car Item Detail */}
              <Table className="text-xs border">
                <TableHeader className="bg-slate-100">
                  <TableRow>
                    <TableHead className="w-10 text-center">#</TableHead>
                    <TableHead className="w-28 font-mono">รหัสรุ่นรถ</TableHead>
                    <TableHead>ชื่อรุ่นรถยนต์</TableHead>
                    <TableHead className="w-36 font-mono">เลขตัวถัง (Chassis)</TableHead>
                    <TableHead className="w-24 font-mono">เลขเครื่อง</TableHead>
                    <TableHead className="w-16 font-mono text-center">สี</TableHead>
                    <TableHead className="w-16 text-right">จำนวน</TableHead>
                    <TableHead className="w-28 text-right">ราคาทุน (บาท)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="text-center font-mono py-2">1</TableCell>
                    <TableCell className="font-mono font-bold py-2">{activeCarToPrint?.model_code}</TableCell>
                    <TableCell className="py-2">{activeCarToPrint?.model_name}</TableCell>
                    <TableCell className="font-mono font-bold text-[11px] py-2">{activeCarToPrint?.chassis_no}</TableCell>
                    <TableCell className="font-mono text-[11px] py-2">{activeCarToPrint?.engine_no || "-"}</TableCell>
                    <TableCell className="font-mono text-center py-2">{activeCarToPrint?.color_code || "-"}</TableCell>
                    <TableCell className="text-right font-mono font-bold py-2">1 คัน</TableCell>
                    <TableCell className="text-right font-mono font-bold py-2 text-purple-700">
                      {formatCurrency(activeCarToPrint?.unit_cost || 0)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>

              {/* Total & Baht Text */}
              <div className="flex justify-between items-start pt-2">
                <div className="text-xs text-slate-500">
                  จำนวนเงินตัวอักษร: ({thaiBahtText(activeCarToPrint?.unit_cost || 0)})
                </div>
                <div className="text-right space-y-1 font-mono text-xs">
                  <div>
                    ยอดรวมทั้งสิ้น: <strong>{formatCurrency(activeCarToPrint?.unit_cost || 0)}</strong> บาท
                  </div>
                </div>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-8 pt-8 text-center text-xs">
                <div className="border-t pt-2">
                  <p>ลงชื่อ ..............................................................</p>
                  <p className="text-slate-500 mt-1">ผู้ตรวจรับรถยนต์เข้าคลัง GD1</p>
                </div>
                <div className="border-t pt-2">
                  <p>ลงชื่อ ..............................................................</p>
                  <p className="text-slate-500 mt-1">ผู้ส่งมอบรถยนต์ / พนักงานขับส่ง</p>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="p-3 border-t bg-slate-50 flex justify-between items-center">
            <span className="text-xs text-slate-500">พิมพ์ออกเครื่องพิมพ์โดยตรงหรือบันทึกเป็น PDF</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setIsPrintModalOpen(false)}>
                ปิดหน้าต่าง
              </Button>
              <Button
                size="sm"
                onClick={() => window.print()}
                className="bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 text-xs font-bold shadow-sm"
              >
                <Printer className="h-4 w-4" /> พิมพ์เอกสาร (Print)
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── MODAL: VENDOR SEARCH (CTLVNO) ─────────────────────────────────────────── */}
      <Dialog open={isVendorModalOpen} onOpenChange={setIsVendorModalOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col p-0">
          <DialogHeader className="p-4 border-b">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Search className="h-4 w-4 text-purple-600" />
              ค้นหารหัสผู้จำหน่าย / โรงงานประกอบ (Vendor Lookup)
            </DialogTitle>
          </DialogHeader>

          <div className="p-4 border-b bg-slate-50 dark:bg-slate-800/40 flex gap-2">
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <Input
                placeholder="พิมพ์รหัส หรือชื่อผู้จำหน่าย..."
                value={vendorSearch}
                onChange={(e) => setVendorSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearchVendors()}
                className="pl-8 h-8 text-xs font-mono"
              />
            </div>
            <Button
              size="sm"
              onClick={handleSearchVendors}
              disabled={loadingVendors}
              className="h-8 bg-purple-600 hover:bg-purple-700 text-white text-xs gap-1"
            >
              ค้นหา
            </Button>
          </div>

          <div className="overflow-y-auto flex-1 p-2">
            <Table className="text-xs">
              <TableHeader className="bg-slate-100 dark:bg-slate-800/60 font-semibold">
                <TableRow>
                  <TableHead className="w-24 font-mono">รหัสเจ้าหนี้</TableHead>
                  <TableHead>ชื่อผู้จำหน่าย / บริษัท</TableHead>
                  <TableHead className="w-20 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingVendors ? (
                  <TableRow>
                    <TableCell colSpan={3} className="py-8 text-center text-slate-400">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-purple-500" />
                      กำลังโหลดรายชื่อผู้จำหน่าย...
                    </TableCell>
                  </TableRow>
                ) : vendorList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="py-8 text-center text-slate-400">
                      ไม่พบรายชื่อผู้จำหน่าย
                    </TableCell>
                  </TableRow>
                ) : (
                  vendorList.map((v) => (
                    <TableRow
                      key={v.code}
                      onClick={() => {
                        setVendorCode(v.code)
                        setVendorName(v.name)
                        setIsVendorModalOpen(false)
                      }}
                      className="cursor-pointer hover:bg-purple-50/60 dark:hover:bg-purple-950/30"
                    >
                      <TableCell className="font-mono font-bold text-purple-700 dark:text-purple-400">
                        {v.code}
                      </TableCell>
                      <TableCell>{v.name}</TableCell>
                      <TableCell className="text-center">
                        <Button size="sm" variant="ghost" className="h-6 text-xs text-purple-600">
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <DialogFooter className="p-3 border-t">
            <Button variant="outline" size="sm" onClick={() => setIsVendorModalOpen(false)}>
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── MODALS: COMPANY / BRANCH / DEPT SEARCH ─────────────────────────────────── */}
      <Dialog open={isCompanyModalOpen} onOpenChange={setIsCompanyModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Building2 className="h-4 w-4 text-purple-600" />
              เลือกรหัสบริษัท (Company Code — CTLCMP)
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {companies.map((c) => (
              <button
                key={c.code}
                onClick={() => {
                  setCompanyCode(c.code)
                  setIsCompanyModalOpen(false)
                }}
                className={`w-full p-3 rounded-lg border text-left flex items-center justify-between text-xs transition-colors ${
                  companyCode === c.code
                    ? "border-purple-500 bg-purple-50/50 dark:bg-purple-950/20 font-bold text-purple-700 dark:text-purple-400"
                    : "border-slate-200 dark:border-slate-700 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm">{c.code}</span>
                  <span>{c.name}</span>
                </div>
                {companyCode === c.code && <Check className="h-4 w-4 text-purple-600" />}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isBranchModalOpen} onOpenChange={setIsBranchModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-purple-600" />
              เลือกรหัสสาขา (Branch Code — CTLBRN)
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {branches.map((b) => (
              <button
                key={b.code}
                onClick={() => {
                  setBranchCode(b.code)
                  setIsBranchModalOpen(false)
                }}
                className={`w-full p-3 rounded-lg border text-left flex items-center justify-between text-xs transition-colors ${
                  branchCode === b.code
                    ? "border-purple-500 bg-purple-50/50 dark:bg-purple-950/20 font-bold text-purple-700 dark:text-purple-400"
                    : "border-slate-200 dark:border-slate-700 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm">{b.code}</span>
                  <span>{b.name}</span>
                </div>
                {branchCode === b.code && <Check className="h-4 w-4 text-purple-600" />}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isDeptModalOpen} onOpenChange={setIsDeptModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Layers className="h-4 w-4 text-purple-600" />
              เลือกรหัสแผนก (Department Code — CTLDEP)
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {departments.map((d) => (
              <button
                key={d.code}
                onClick={() => {
                  setDeptCode(d.code)
                  setIsDeptModalOpen(false)
                }}
                className={`w-full p-3 rounded-lg border text-left flex items-center justify-between text-xs transition-colors ${
                  deptCode === d.code
                    ? "border-purple-500 bg-purple-50/50 dark:bg-purple-950/20 font-bold text-purple-700 dark:text-purple-400"
                    : "border-slate-200 dark:border-slate-700 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm">{d.code}</span>
                  <span>{d.name}</span>
                </div>
                {deptCode === d.code && <Check className="h-4 w-4 text-purple-600" />}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

    </div>
  )
}
